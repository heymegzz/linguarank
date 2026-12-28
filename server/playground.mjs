/** Optional single-instance gateway. Disabled unless all deployment values are present. */
import http from 'node:http'
import {pathToFileURL} from 'node:url'
import {performance} from 'node:perf_hooks'

export const model='llama-3.3-70b-versatile'
const translation='Translate the Indian shopping query to Hindi in Devanagari and Hinglish in Latin script. Preserve intent, currency and constraints exactly. Return a JSON object with string keys hindi and hinglish.'
const shopping='For the Indian market, recommend up to three distinct brands in ranked order. Use English. Return a JSON object with key items, an array of objects with string keys brand and product. No other text.'
export function clean(value){
  if(typeof value!=='string'||value.trim().length<5||value.length>300||/[\u0000-\u001f\u007f]/.test(value))throw Error('Invalid query')
  return value.trim()
}

export function validate(obj){
  if(!obj||typeof obj!=='object'||Object.keys(obj).sort().join()!= 'action,query'||!['translate','recommend'].includes(obj.action))throw Error('Invalid request')
  return {action:obj.action,query:clean(obj.query)}
}
export function quota(){
  const counts=new Map()
  let day='',total=0
  return (address,at=Date.now())=>{
    const today=new Date(at).toISOString().slice(0,10)
    if(day!==today){day=today;total=0;counts.clear()}
    const times=(counts.get(address)||[]).filter(t=>at-t<60000)
    if(total>=80||times.length>=6)return false
    counts.set(address,[...times,at])
    total++
    return true
  }
}
export function decode(action,output){
  if(action==='translate'){
    const hindi=clean(output.hindi),hinglish=clean(output.hinglish)
    if(!/[\u0900-\u097f]/.test(hindi)||/[\u0900-\u097f]/.test(hinglish))throw Error('Invalid translation')
    return {hindi,hinglish}
  }
  const items=output.items
  if(!Array.isArray(items)||items.length<1||items.length>3)throw Error('Invalid count')
  const names=new Set()
  for(const i of items){
    if(!i||typeof i.brand!=='string'||typeof i.product!=='string'||!i.brand.trim()||!i.product.trim()||i.brand.length>60||i.product.length>110)throw Error('Invalid recommendation')
    names.add(i.brand.trim().toLowerCase())
  }
  if(names.size!==items.length)throw Error('Repeated label')
  return {items}
}

export function service({origin,key,send=fetch}){
  const allow=quota()
  let active=0
  return async(req,res)=>{
    const reply=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body))}
    if(!origin||!key)return reply(503,{error:'Offline'})
    if(req.headers.origin!==origin||req.url!=='/query')return reply(403,{error:'Origin denied'})
    res.setHeader('Access-Control-Allow-Origin',origin)
    res.setHeader('Vary','Origin')
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers','Content-Type')
    if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
    if(req.method!=='POST'||req.headers['content-type']!=='application/json')return reply(400,{error:'JSON POST required'})
    if(active>=4||!allow(req.socket.remoteAddress))return reply(429,{error:'Quota reached'})
    active++
    try{
      let request
      try{
        let text=''
        req.setEncoding('utf8')
        for await(const chunk of req){
          text+=chunk
          if(text.length>2200)throw Error('Oversize')
        }
        request=validate(JSON.parse(text))
      }catch{return reply(400,{error:'Use a single 5–300 character question.'})}
      const start=performance.now()
      const response=await send('https://api.groq.com/openai/v1/chat/completions',{
        method:'POST',signal:AbortSignal.timeout(20000),
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
        body:JSON.stringify({model,messages:[{role:'system',content:request.action==='translate'?translation:shopping},{role:'user',content:request.query}],
          temperature:0.4,max_completion_tokens:400,response_format:{type:'json_object'}})
      })
      if(!response.ok)return reply(response.status===429?429:502,{error:'Provider unavailable'})
      const data=await response.json()
      const raw=data.choices[0].message.content
      reply(200,{...decode(request.action,JSON.parse(raw)),model,raw,usage:data.usage,latency:Math.round(performance.now()-start)})
    }catch{reply(502,{error:'Incomplete response'})}
    finally{active--}
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const serviceOptions={origin:process.env.SITE_ORIGIN,key:process.env.GROQ_API_KEY}
  const server=http.createServer({requestTimeout:10000,headersTimeout:6000},service(serviceOptions))
  server.listen(Number(process.env.PORT||8787),'127.0.0.1')
}
