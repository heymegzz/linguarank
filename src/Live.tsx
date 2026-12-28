import {useState} from 'react'
import {languages,type Language,unique} from './stats'

type Label={brand:string,product:string}
type ResponseData={items:Label[],raw:string,model:string,latency:number,hindi:string,hinglish:string}
type Outcome=ResponseData|'Pending'|'Failed'
const endpoint=import.meta.env.VITE_PLAYGROUND_ORIGIN
async function request(action:string,query:string):Promise<ResponseData>{
  const response=await fetch(endpoint+'/query',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,query}),signal:AbortSignal.timeout(25000)
  })
  if(!response.ok)throw Error(response.status===429?'Daily or minute limit reached.':'Provider unavailable.')
  return response.json()
}
export default function Live(){
  const [text,setText]=useState({english:'',hindi:'',hinglish:''})
  const [working,setWorking]=useState(false)
  const [error,setError]=useState('')
  const [results,setResults]=useState<Partial<Record<Language,Outcome>>>({})
  const ready=languages.every(l=>text[l].trim().length>=5)
  function edit(l:Language,value:string){
    setText(l==='english'?{english:value,hindi:'',hinglish:''}:{...text,[l]:value})
    setResults({})
    setError('')
  }
  async function translate(){
    setWorking(true)
    setError('')
    setResults({})
    try{
      const {hindi,hinglish}=await request('translate',text.english)
      setText({...text,hindi,hinglish})
    }catch(e){setError(String(e))}
    finally{setWorking(false)}
  }
  async function run(){
    setWorking(true)
    setResults({english:'Pending',hinglish:'Pending',hindi:'Pending'})
    setError('')
    await Promise.all(languages.map(async l=>{
      try{
        const response=await request('recommend',text[l])
        setResults(prev=>({...prev,[l]:response}))
      }catch(e){
        setResults(prev=>({...prev,[l]:'Failed'}))
        setError(String(e))
      }
    }))
    setWorking(false)
  }
  const sets=languages.map(l=>{
    const result=results[l]
    return typeof result==='object'?result.items.map(i=>i.brand):[]
  })
  const shared=sets[0].filter(x=>sets.every(list=>list.includes(x)))
  return <section className="live">
    <h2>Try your own question</h2>
    <p>{endpoint?'Groq · Llama 3.3 70B Versatile receives your text for translation and ranking. Omit personal details. This session is excluded from the research.':'Live generation is offline. You can draft a question here and explore recorded answers above. Drafts stay in this tab.'}</p>
    <label>English<textarea maxLength={300} disabled={working} placeholder="Which phone under ₹25,000 is best for photography in India?" value={text.english} onChange={e=>edit('english',e.target.value)}/></label>
    {endpoint&&<button className="btn" disabled={working||text.english.trim().length<5} onClick={translate}>Translate for review</button>}
    {(endpoint||text.english)&&languages.slice(1).map(l=><label key={l}>{l==='hindi'?'Hindi':'Hinglish'}<textarea maxLength={300} disabled={working} value={text[l]} onChange={e=>edit(l,e.target.value)}/></label>)}
    <button className="primary" disabled={!endpoint||working||!ready} onClick={run}>{working?'Waiting for the model…':'Run live'}</button>
    {error&&<p role="alert">{error}</p>}
    <div aria-live="polite">{languages.map(l=>{
      const r=results[l]
      if(!r)return null
      return <div key={l}><h3>{l}</h3>{typeof r==='string'?r:<><ol>{r.items.map(i=><li key={i.brand}>{i.brand} · {i.product}</li>)}</ol><details><summary>{r.model} · {r.latency} ms · Raw answer</summary><pre>{r.raw}</pre></details></>}</div>
    })}</div>
    {sets.every(s=>s.length>0)&&<p>Shared labels · {shared.join(', ')||'None'} · Jaccard overlap {(100*shared.length/unique(sets.flat()).length).toFixed(1)}%</p>}
  </section>
}
