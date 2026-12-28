export const languages=['english','hinglish','hindi'] as const
export type Language=typeof languages[number]
export type Intent=Record<Language,string>&{intent_id:string,category:string,shopping_priority:string,constraints:string,budget:string}
export type Run={intent_id:string,model:string,language:Language,repetition:number,brands:string[],parsed:{brand:string,product:string,rank:number}[],raw:string,latency_ms:number,run_id:string,query:string,flags:string[],timestamp:string}
export type Metric='within'|'cross'|'excess'|'overlap'|'similarity'
export type Block=Record<Metric,number>&{model:string,id:string,category:string,a:Language,b:Language}
export type Filter={model?:string,category?:string,intent?:string,brand?:string,pair?:string}
export const unique=<T,>(items:T[])=>Array.from(new Set(items))
export const mean=(numbers:number[])=>numbers.reduce((a,b)=>a+b,0)/numbers.length
export function subset(runs:Run[],f:Filter){
  const base=runs.filter(r=>(!f.model||r.model===f.model)&&(!f.intent||r.intent_id===f.intent)&&(!f.pair||f.pair.split('-').includes(r.language)))
  if(!f.brand)return base
  const ids=new Set(base.filter(r=>r.brands.includes(f.brand!)).map(r=>r.intent_id+r.model))
  return base.filter(r=>ids.has(r.intent_id+r.model))
}
export function visibility(runs:Run[],brand:string){
  const ranks=runs.map(r=>r.brands.indexOf(brand)+1)
  return {mentions:ranks.filter(Boolean).length,visibility:mean(ranks.map(Number).map(x=>+!!x)),first:mean(ranks.map(x=>+(x===1))),mrr:mean(ranks.map(x=>x?1/x:0))}
}
export function summary(blocks:Block[],key:Metric){
  const groups=new Map<string,number[]>()
  for(const b of blocks){
    if(!groups.has(b.id))groups.set(b.id,[])
    groups.get(b.id)!.push(b[key])
  }
  const v=Array.from(groups.values(),mean)
  if(v.length<5)return {value:mean(v),ci:null}
  let seed=2026
  const samples=Array.from({length:2000},()=>{
    let sum=0
    for(let i=0;i<v.length;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      sum+=v[Math.floor(seed/4294967296*v.length)]
    }
    return sum/v.length
  }).sort((a,b)=>a-b)
  return {value:mean(v),ci:[samples[50],samples[1949]]}
}
export function loss(runs:Run[],brand:string,a:string,b:string){
  const source=runs.filter(r=>r.language===a&&r.brands.includes(brand))
  let total=0,absent=0
  for(const r of source){
    for(const other of runs){
      if(other.model===r.model&&other.intent_id===r.intent_id&&other.language===b){
        total++
        if(!other.brands.includes(brand))absent++
      }
    }
  }
  return {total,absent,rate:absent/total}
}
