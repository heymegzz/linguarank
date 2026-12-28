import Live from './Live'
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowRight,ArrowUpRight,ChevronDown,Shuffle,FlaskConical,Menu,X,Download,Smartphone,Laptop,Headphones,Footprints,Droplets,Info,RotateCcw,Check,Link2,ChartNoAxesColumn,Layers,ChevronRight,Database} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/noto-sans-devanagari/index.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource/ibm-plex-mono/400.css'
import './style.css'
import site from './site.json'
import {languages,unique,subset,summary,visibility,loss,mean,type Intent,type Run,type Language,type Block,type Filter} from './stats'

const pct=(x:number)=>Number.isFinite(x)?(x*100).toFixed(1)+'%':'—'
const points=(x:number)=>Number.isFinite(x)?(x>0?'+':'')+(x*100).toFixed(1)+' pp':'—'
const cap=(s:string)=>s[0].toUpperCase()+s.slice(1)
const pages=['Overview','Explorer','Playground','Methodology','Dataset']
const langNames={english:'English',hinglish:'Hinglish',hindi:'Hindi'}
const hues=['#3454d1','#098563','#b56b0e','#895487','#576774','#aa473b','#507127','#287789','#634b32']
type Data={runs:Run[],blocks:Block[],intents:Intent[],metrics:{attempts:Record<string,number>,complete_blocks:number,flagged:number,sensitivity:Record<string,{groups:number,intents:number,estimate:number|null,ci95:number[]|null}>}}
let data:Data
let models:string[],categories:string[],allBrands:string[],best:Run[]
function getRows(id:string,model:string,runs=data.runs){
  return runs.filter(r=>r.intent_id===id&&r.model===model)
}
function example(rows:Run[]){
  const byRun=new Map<string,Run[]>()
  for(const r of rows){
    const key=r.intent_id+'-'+r.model+'-'+r.repetition
    if(!byRun.has(key))byRun.set(key,[])
    byRun.get(key)!.push(r)
  }
  const choices=Array.from(byRun.values())
  function quality(group:Run[]){
    const names=group.flatMap(x=>x.brands)
    const n=unique(names).length
    const movements=group.slice(1).reduce((total,x,i)=>total+x.brands.filter((b,k)=>group[i].brands.includes(b)&&group[i].brands[k]!==b).length,0)
    return names.length*10+movements*2-Math.abs(4-n)*3-group.reduce((sum,x)=>sum+x.flags.length*10,0)
  }
  return choices.sort((a,b)=>quality(b)-quality(a))[0]||[]
}
function Select({label,value,options,onChange,children}:{label:string,value:string,options:(string|[string,string])[],onChange:(s:string)=>void,children?:React.ReactNode}){
  return <label className="select">{children}<select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>{options.map(o=>{const [v,l]=typeof o==='string'?[o,o]:o;return <option key={v} value={v}>{l}</option>})}</select><ChevronDown size={15}/></label>
}
function Tip({text}:{text:string}){
  return <span tabIndex={0} aria-label={text} className="hint"><Info size={14}/><span role="tooltip">{text}</span></span>
}
function Prompt({r}:{r:Run}){
  return <details><summary>{r.model} · {cap(r.language)} · Run {r.repetition} · {r.latency_ms} ms</summary>
    <p>{r.query}</p><pre>{r.raw}</pre><small>{r.timestamp} · {r.run_id}</small>
    {!!r.flags.length&&<p>Unresolved labels: {r.flags.join(', ')}</p>}</details>
}
function Flow({rows,langs=languages}:{rows:Run[],langs?:readonly Language[]}){
  const [hover,setHover]=useState('')
  const names=unique(langs.flatMap(l=>rows.find(r=>r.language===l)?.brands||[]))
  const color=(brand:string)=>hues[names.indexOf(brand)]
  return <div className="flow" style={{'--cols':langs.length} as React.CSSProperties}>
    {langs.map((lang,i)=>{
      const r=rows.find(x=>x.language===lang)
      const next=rows.find(x=>x.language===langs[i+1])
      return <div className="lane" key={lang}>
        <div className="language"><b>{['EN','Aa','हि'][languages.indexOf(lang)]}</b>{langNames[lang]}</div>
        <div className="query" lang={lang==='hindi'?'hi':'en'}>{r?.query||'No eligible result'}</div>
        <div className="ranks">{[0,1,2].map(k=>{
          const brand=r?.brands[k]
          const target=brand&&next?next.brands.indexOf(brand):-1
          const tint=brand?color(brand):"transparent"
          return <React.Fragment key={k}><div className="node" style={{opacity:hover&&hover!==brand?.toLowerCase()?0.36:1}}>
            {brand?<button style={{'--color':tint} as React.CSSProperties} onClick={()=>location.hash='brand?brand='+encodeURIComponent(brand)}
             onFocus={()=>setHover(brand.toLowerCase())} onBlur={()=>setHover('')} onMouseEnter={()=>setHover(brand.toLowerCase())} onMouseLeave={()=>setHover('')}
             aria-label={brand+' · '+r?.parsed[k].product+' · View brand'}>
              <span>{k+1}</span><strong>{brand}</strong><small>{r?.parsed[k].product}</small>
            </button>:<span className="missing">—</span>}</div>
            {brand&&target>=0&&<svg aria-hidden="true" className="connector" viewBox="0 0 100 10" preserveAspectRatio="none" style={{top:k*58,color:tint,opacity:hover&&hover!==brand.toLowerCase()?0.1:1}}>
              <path d={`M0 5 C43 5 57 ${5+(target-k)*10} 100 ${5+(target-k)*10}`} fill="none" stroke="currentColor" strokeWidth={hover?3.4:2.4} vectorEffect="non-scaling-stroke"/>
            </svg>}
          </React.Fragment>
        })}</div>
      </div>
    })}
  </div>
}
const title=(i:Intent)=>i.category+' · '+i.shopping_priority+' under ₹'+Number(i.budget).toLocaleString('en-IN')
function Replay({rows=data.runs,simple=false,play=false}:{rows?:Run[],simple?:boolean,play?:boolean}){
  const [id,setId]=useState(''),[model,setModel]=useState(''),[rep,setRep]=useState(0)
  const ids=unique(rows.map(r=>r.intent_id))
  const intents=data.intents.filter(i=>ids.includes(i.intent_id))
  const active=ids.includes(id)?id:rows===data.runs?best[0].intent_id:ids[0]
  const available=unique(rows.filter(r=>r.intent_id===active).map(r=>r.model)).sort()
  const m=available.includes(model)?model:active===best[0].intent_id&&available.includes(best[0].model)?best[0].model:available[0]
  const group=getRows(active,m,rows)
  const number=rep||example(group)[0]?.repetition
  const chosen=group.filter(r=>r.repetition===number)
  const langs=languages.filter(l=>rows.some(r=>r.language===l))
  const shared=chosen[0]?.brands.filter(b=>chosen.every(r=>r.brands.includes(b)))||[]
  const item=intents.find(i=>i.intent_id===active)!
  const Icon=[Smartphone,Laptop,Headphones,Footprints,Droplets][categories.indexOf(item.category)]||Layers
  return <section className="panel">
    <div className="tools">
      <Select label="Purchase scenario" options={intents.map(i=>[i.intent_id,i.shopping_priority+' · ₹'+Number(i.budget).toLocaleString('en-IN')+' · '+i.category])} value={active} onChange={x=>{setId(x);setRep(0)}}><Icon size={18}/></Select>
      <div className="inline"><Select label="Recorded model" options={available} value={m} onChange={x=>{setModel(x);setRep(0)}}><Layers size={16}/></Select>
      {!simple&&<button className="icon" title="Next scenario" aria-label="Next scenario" onClick={()=>{setId(intents[(intents.indexOf(item)+1)%intents.length].intent_id);setRep(0)}}><Shuffle size={16}/></button>}</div>
    </div>
    <Flow rows={chosen} langs={langs}/>
    <div className="panelFoot"><span><span className="dot"/>Recorded responses</span>
    <div className="inline">Run {[1,2,3].map(n=><button key={n} aria-label={'Run '+n} aria-pressed={number===n} onClick={()=>setRep(n)}>{n}</button>)}</div>
    <span>{chosen.length===langs.length?shared.length+' shared across '+langs.length+' languages':'Partial observation'}</span></div>
    {(play||simple)&&<div className="inside"><p>Brand overlap · {pct(shared.length/unique(chosen.flatMap(r=>r.brands)).length)} · Shared brands {shared.join(', ')||'—'}</p>{chosen.map(r=><Prompt key={r.run_id} r={r}/>)}</div>}
  </section>
}

function Comparison({blocks}:{blocks:Block[]}){
  const within=summary(blocks,'within'),cross=summary(blocks,'cross'),extra=summary(blocks,'excess')
  if(!blocks.length)return <p>There are no complete nine-response groups for this selection.</p>
  return <section className="study">
    <div className="tag">Repeatability study</div>
    <h2>Is it language or <em>randomness?</em></h2>
    <p>Asking twice can change the list. We compare that baseline with what happens when the language changes too.</p>
    <div className="bars">{[within,cross].map(({value,ci},i)=><div key={i}>
      <div className="between"><strong>{i?'Across languages':'Same language'}</strong><Tip text={i?'All nine ways to pair runs across two languages.':'Three repeat pairs for each language, averaged across the two languages.'}/><b>{pct(value)}</b></div>
      <div className="track"><div style={{width:pct(value),background:i?hues[0]:hues[1]}}/>{ci&&<i style={{left:pct(ci[0]),width:pct(ci[1]-ci[0])}}/>}</div>
      <small>{ci?'95% interval '+ci.map(pct).join(' – '):'Fewer than five intents'}</small>
    </div>)}<div className="difference"><span>Excess disagreement</span><b>{points(extra.value)}</b><small>{extra.ci?'95% interval '+extra.ci.map(points).join(' to '):'Interval unavailable'}</small></div></div>
    <p>{extra.ci&&extra.ci[0]*extra.ci[1]<=0?'The interval includes zero. These observations are consistent with ordinary variation across runs.':`Across languages, disagreement was ${Math.abs(extra.value*100).toFixed(1)} percentage points ${extra.value<0?'lower':'higher'} than the repeat baseline.`} Estimates cover {unique(blocks.map(b=>b.id)).length} intents and {blocks.length} matched comparisons.</p>
  </section>
}
function Repeats(){
  const [lang,setLang]=useState<Language>('english')
  const [model,setModel]=useState(best[0].model)
  const [id,setId]=useState(best[0].intent_id)
  const runs=getRows(id,model).filter(r=>r.language===lang).sort((a,b)=>a.repetition-b.repetition)
  const common=runs[0]?.brands.filter(b=>runs.every(r=>r.brands.includes(b)))||[]
  return <section className="repeats">
    <h3>Repeat the same question</h3>
    <div className="filters">
      <Select label="Repeated query" value={id} options={data.intents.map(i=>[i.intent_id,title(i)])} onChange={setId}/>
      <Select label="Repeated model" value={model} options={models} onChange={setModel}/>
      <Select label="Repeated language" value={lang} options={languages.map(l=>[l,cap(l)])} onChange={s=>setLang(s as Language)}/>
    </div>
    <p>“{runs[0]?.query}”</p>
    {runs.map(r=><div className="row" key={r.run_id}><small>Run {r.repetition}</small>{r.brands.map((b,k)=><a key={b} className={common.includes(b)?'common':''} href={'#brand?'+new URLSearchParams({brand:b,model,intent:id})}>{k+1}. {b}</a>)}</div>)}
    <p>In every run · {common.join(', ')||'No shared brands'}</p>
  </section>
}
function Home(){
  const counts=[['Shopping intents',data.intents.length],['AI models',models.length],['Language variants',3],['Eligible responses',data.runs.length.toLocaleString('en-US')]]
  return <>
    <div className="hero"><div className="tag"><i/> Multilingual AI benchmark</div>
      <h1>Same intent. <em>Different brands?</em></h1>
      <p>An independent study of how English, Hindi and Hinglish influence brand recommendations across AI models in India.</p>
      <div className="actions"><a className="primary" href="#explorer">Explore the findings <ArrowRight size={17}/></a><a className="btn" href="#playground"><FlaskConical size={16}/>Run an experiment</a></div>
    </div>
    <Replay/>
    <div className="counts">{counts.map(([label,n])=><div key={label}><b>{n}</b>{label}</div>)}</div>
    <Comparison blocks={data.blocks}/>
    <Repeats/>
    <Comparisons blocks={data.blocks}/>
    <section className="study"><div className="tag">Study design</div><h2>One question, nine answers per model.</h2><p>Each model sees three versions of the same shopping question, three times each. We match budgets and constraints, randomise request order and keep every attempt. The opening example was selected to illustrate rank changes. It represents one draw.</p><a className="link" href="#methodology">Read the methodology <ArrowRight size={16}/></a></section>
  </>
}
function Comparisons({blocks}:{blocks:Block[]}){
  return <div className="duo">{[unique(blocks.map(b=>b.a+'-'+b.b)),unique(blocks.map(b=>b.model))].map((keys,i)=>
    <section key={i}><h3>{i?'Model consistency':'Language comparison'}</h3><small>{i?'Within-language disagreement':'Cross-language disagreement'} · 95% interval</small>
    {keys.map(k=>{
      const sample=blocks.filter(b=>i?b.model===k:b.a+'-'+b.b===k)
      const s=summary(sample,i?'within':'cross')
      return <div className="row" key={k}><span>{i?k:k.split('-').map(cap).join(' ↔ ')}</span><b>{pct(s.value)}</b><small>{s.ci?.map(pct).join(' – ')||'Small sample'}</small></div>
    })}</section>)}</div>
}
function Export({rows}:{rows:Run[]}){
  function download(){
    const lines=[['intent_id','model','language','repetition','rank','brand','product','run_id'],...rows.flatMap(r=>r.brands.map((b,i)=>[r.intent_id,r.model,r.language,r.repetition,i+1,b,r.parsed[i].product,r.run_id]))]
    const csv=lines.map(row=>row.map(c=>'"'+String(c).replaceAll('"','""')+'"').join(',')).join('\r\n')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
    a.download='linguarank-filtered.csv'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  return <button className="btn" onClick={download}><Download size={15}/>CSV</button>
}
function Explorer({params,brandPage}:{params:URLSearchParams,brandPage:boolean}){
  const [limit,setLimit]=useState(12)
  const [copy,setCopy]=useState('')
  const [reverse,setReverse]=useState(false)
  function change(k:string,v:string){
    if(v)params.set(k,v)
    else params.delete(k)
    if(k==='category')params.delete('intent')
    setLimit(12)
    location.hash=(brandPage?'brand':'explorer')+'?'+params
  }
  const f:Filter=Object.fromEntries(params)
  const intents=data.intents.filter(i=>!f.category||i.category===f.category)
  const rows=subset(data.runs.filter(r=>intents.some(i=>i.intent_id===r.intent_id)),f)
  const langs=languages.filter(l=>!f.pair||f.pair.split('-').includes(l))
  const ids=new Set(rows.map(r=>r.intent_id+r.model))
  const blocks=data.blocks.filter(b=>ids.has(b.id+b.model)&&langs.includes(b.a)&&langs.includes(b.b))
  const labels=rows.flatMap(r=>r.brands)
  const freq=new Map<string,number>()
  for(const b of labels)freq.set(b,(freq.get(b)||0)+1)
  const brands=Array.from(freq.keys()).sort((a,b)=>freq.get(b)!-freq.get(a)!)
  const brand=f.brand||brands[0]
  const endpoints=f.pair?langs:[languages[0],languages[2]]
  const a=reverse?endpoints[1]:endpoints[0],b=reverse?endpoints[0]:endpoints[1]
  const opts=(arr:string[],all:string):[string,string][]=>[['',all],...arr.map((x):[string,string]=>[x,x])]
  const included=rows.filter(r=>r.brands.includes(brand))
  const reference=subset(data.runs.filter(r=>intents.some(i=>i.intent_id===r.intent_id)),{...f,brand:''})
  const intervalRows=unique(rows.map(r=>r.intent_id)).map(id=>{
    const values=rows.filter(r=>r.intent_id===id)
    return {id,excess:visibility(values.filter(r=>r.language===b),brand).visibility-visibility(values.filter(r=>r.language===a),brand).visibility}
  })
  const delta=summary(intervalRows as Block[],'excess')
  async function share(){
    try{await navigator.clipboard.writeText(location.href);setCopy('Copied')}catch{setCopy('Copy the address bar')}
    setTimeout(()=>setCopy(''),2500)
  }
  return <><div className="between"><h1>{brandPage?'Brand explorer':'Research explorer'}</h1><div className="inline"><button className="btn" onClick={share}>{copy?<Check size={16}/>:<Link2 size={16}/>}{copy||'Share'}</button>{!!rows.length&&<Export rows={rows}/>}</div></div>
    <div className="filters">
      <Select label="Model" options={opts(models,'All models')} value={f.model||''} onChange={x=>change('model',x)}/>
      <Select label="Category" options={opts(categories,'All categories')} value={f.category||''} onChange={x=>change('category',x)}/>
      <Select label="Language pair" options={[[ '', 'All languages'],['english-hinglish','English ↔ Hinglish'],['english-hindi','English ↔ Hindi'],['hinglish-hindi','Hinglish ↔ Hindi']]} value={f.pair||''} onChange={x=>change('pair',x)}/>
      <Select label="Brand" options={opts(allBrands,'All brands')} value={f.brand||''} onChange={x=>change('brand',x)}/>
      <Select label="Intent" options={[['','All intents'],...intents.map((i):[string,string]=>[i.intent_id,title(i)])]} value={f.intent||''} onChange={x=>change('intent',x)}/>
      <button className="icon" aria-label="Reset filters" onClick={()=>location.hash='explorer'}><RotateCcw size={16}/></button>
    </div>
    {!!f.brand&&<p>Showing every response in intent and model groups where {f.brand} appeared at least once in the selected languages. This selection favours higher visibility.</p>}
    {!rows.length?<p>No recorded responses match these filters. <a href="#explorer">Clear filters</a></p>:<>
    <p className="selection">{rows.length} eligible responses · {unique(rows.map(r=>r.intent_id)).length} intents · {ids.size*langs.length*3-rows.length} missing slots in represented groups · {blocks.length} complete pair comparisons</p>
    {brandPage&&<section><h2>{brand}</h2>
      <p>Across the full selection before applying the brand condition, {brand} appeared in {visibility(reference,brand).mentions} of {reference.length} responses ({pct(visibility(reference,brand).visibility)}). {unique(reference.map(r=>r.intent_id)).length<10?'Small sample. Treat differences as illustrative.':''}</p><p role="status">{included.length} mentions. Rates below use all {rows.length} eligible responses in this selection. Small samples can exaggerate differences.</p>
      <div className="scroll"><table><thead><tr><th>Segment</th><th>Mentions</th><th>Visibility</th><th>Rank 1</th><th>MRR<Tip text="Mean reciprocal rank. The first brand earns one, the second earns half, the third one third and an absent brand earns zero."/></th></tr></thead><tbody>
      {[...langs,...unique(rows.map(r=>r.model)),...unique(intents.filter(i=>rows.some(r=>r.intent_id===i.intent_id)).map(i=>i.category))].map(s=>{
        const group=rows.filter(r=>r.language===s||r.model===s||data.intents.find(i=>i.intent_id===r.intent_id)?.category===s)
        const v=visibility(group,brand)
        return <tr key={s}><td>{cap(s)}</td><td>{v.mentions}/{group.length}{group.length<30&&<small> · Small sample</small>}</td><td>{pct(v.visibility)}</td><td>{pct(v.first)}</td><td>{v.mrr.toFixed(3)}</td></tr>
      })}</tbody></table></div>
      <p>{cap(b)} minus {cap(a)} visibility · {points(delta.value)} · {delta.ci?'95% interval '+delta.ci.map(points).join(' to '):'Too few intents for an interval'}</p>
      <h3>Other brands in matched responses</h3><p>{brands.filter(x=>x!==brand).slice(0,8).map(x=>x+' ('+freq.get(x)+')').join(' · ')||'None'}</p>
      {included.slice(0,4).map(r=><Prompt key={r.run_id} r={r}/>)}
    </section>}
    {!!blocks.length&&<><div className="counts">{(['overlap','similarity','within','cross'] as const).map((k,i)=><div key={k}><b>{pct(summary(blocks,k).value)}</b>{['Set overlap','Rank agreement','Within instability','Cross instability'][i]}<Tip text={['Shared labels divided by all unique labels.','Mean agreement at depths one, two and three.','How often the brand sets differ on repeat, measured by Jaccard distance.','Mean Jaccard distance between language versions.'][i]}/></div>)}</div>
    <Comparison blocks={blocks}/><Comparisons blocks={blocks}/></>}
    <section><h2>Brand visibility <Tip text="Share of eligible responses mentioning a brand at any rank. Select a row for details."/></h2>
    <div className="scroll"><table><thead><tr><th>Brand</th>{langs.map(l=><th key={l}>{cap(l)}</th>)}<th>First place</th><th>MRR<Tip text="Mean reciprocal rank. The first brand earns one, the second earns half, the third one third and an absent brand earns zero."/></th></tr></thead><tbody>
    {brands.slice(0,limit).map(name=>{
      const all=visibility(rows,name)
      return <tr key={name}><td><a href={'#brand?'+new URLSearchParams({...f,brand:name})}>{name}</a></td>{langs.map(l=>{
        const slice=rows.filter(r=>r.language===l)
        const v=visibility(slice,name)
        return <td key={l} title={v.mentions+' of '+slice.length} style={{background:'rgba(52,84,209,'+(v.visibility*.7+.02)+')',color:v.visibility>.75?'white':''}}>{pct(v.visibility)}</td>
      })}<td>{pct(all.first)}</td><td>{all.mrr.toFixed(3)}</td></tr>
    })}</tbody></table></div>
    {brands.length>limit&&<button className="btn" onClick={()=>setLimit(limit+25)}>Show more brands</button>}</section>
    <section><div className="between"><h2>Brand disappearance</h2><button className="btn" onClick={()=>setReverse(!reverse)}>{cap(a)} → {cap(b)} <Shuffle size={14}/></button></div>
    <p>Of the matched comparisons where a brand appears in {cap(a)}, how often is it missing in {cap(b)}? Each source run has up to three matches.</p>
    <div className="scroll"><table><thead><tr><th>Brand</th><th>Absent / comparisons</th><th>Loss</th></tr></thead><tbody>{brands.slice(0,limit).map(x=>{
      const l=loss(rows,x,a,b)
      return <tr key={x}><td>{x}</td><td>{l.absent} / {l.total}</td><td>{pct(l.rate)}</td></tr>
    })}</tbody></table></div></section>
    <h2>Ranking movement</h2><Replay rows={rows} simple/>
    <section><h2>Raw responses</h2>{rows.slice(0,limit).map(r=><Prompt key={r.run_id} r={r}/>)}{rows.length>limit&&<button className="btn" onClick={()=>setLimit(limit+25)}>Show more responses</button>}</section></>}
  </>
}

function Guide(){
  return <article><div className="tag">Methodology · India</div><h1>What changes when we switch languages?</h1>
    <p>Imagine asking for a camera phone in English, then asking the same question in Hindi. If a brand vanishes, would repeating the English question have produced just as much change?</p>
    <h2>Design</h2>
    <p>We compare the hypothesis of equal average disagreement with the possibility of a gap in either direction. This is an exploratory benchmark. A positive gap means lists differed more across query variants.</p>
    <p>Each of five categories contains ten distinct shopping situations. Each version keeps the country, rupee ceiling, intended use and priority fixed. English and conversational Hinglish use Latin script. Hindi uses Devanagari. Automated checks cover script, budget, country and unique wording. Human equivalence review is pending.</p>
    <p>{models.join(', ')} each received 450 initial requests before retries. Each intent has three independently seeded samples per language. A shuffled queue per shard reduces order effects. The English instruction and constrained Latin output are fixed across queries. We used Q4_K_M weights with llama.cpp, temperature 0.7, top-p 0.9, top-k 40, a 100-token cap and prompt caching off.</p>
    <h3>Generation template</h3><pre>{config.prompt}{'{localised query}'}</pre>
    <p>The grammar allows one to three ranked lines. Format failures, refusals and repeated raw brands trigger up to nine retries for unresolved slots. Only the first passing response per slot is considered. The retry ceiling rose from four to ten total attempts for the final two missing slots. The audit also excluded numeric placeholders and aliases duplicated within one answer. Audit rules also exclude placeholder labels and repeated canonical brands. Retrying selects for more compliant answers. Aliases merge spelling variants. Review flags identify unresolved strings. Prices, availability, brand authenticity and product claims are unverified.</p>
    <p>Our two-family pilot yielded 180 parseable slots. We saw list numbering and product names in the brand fields, so we added labelled fields before starting the main collection. A subsequent audit excluded numeric and generic placeholders and repeated normalised labels. The retry log covers every recorded attempt.</p>
    <h2>How we score recommendations</h2>
    <p>For a brand in N eligible responses, assign rank r = 1, 2 or 3, and ∞ when absent. Short lists count as submitted. Empty lists are excluded.</p>
    <ul><li>Visibility = Σ 1[r ≤ 3] / N. First-position share = Σ 1[r = 1] / N.</li><li>Mean reciprocal rank = Σ (1/r) / N. Second, absent and first gives (0.5 + 0 + 1) / 3 = 0.5.</li>
    <li>Jaccard overlap J = |A ∩ B| / |A ∪ B|. Two three-brand lists sharing two names score 2/4. Instability is 1 − J.</li>
    <li>Rank agreement averages the count of shared brands in each prefix of depth 1, 2 and 3 divided by the longer observed prefix length at that depth. A shared winner contributes at every depth.</li>
    <li>Disappearance A → B = matched pairs with the brand in A only / matched pairs with the brand in A. The comparison is directional.</li></ul>
    <h2>Controlling for randomness</h2>
    <p>Within an intent and model, compare three pairs of repeated runs per language. For a language pair, average those two baselines and subtract from the mean distance of all nine cross-language combinations. The unit is a percentage point (pp). Matching each language to all repetitions avoids privileging an arbitrary run number.</p>
    <p>Instability charts require all nine responses per intent and model. Counts and brand tables include each eligible run. First average matched comparisons within intent, then weight each represented intent equally. Percentile intervals resample whole intents with replacement 2,000 times. Both implementations use the same seeded sampler. We suppress intervals below five intents. These intervals describe sensitivity to the chosen intents. They do not capture every source of uncertainty.</p>
    <Comparison blocks={data.blocks}/>
    <h2>What a rank change looks like</h2>
    <p>In Qwen3 1.7B’s second low-light phone run, the model ranked Samsung third in English and Hinglish and first in Hindi. The three brand sets still match. Prefix agreement captures the change in winner.</p>
    <p>We flagged numeric placeholders and repeated canonical names after the initial output check. We reopened the affected slots and raised the four-attempt limit to ten for the last two. All attempts remain downloadable. One-name answers count as short lists.</p>
    <h2>How sensitive are the results?</h2>
    <p>We repeated the calculation with stricter inclusion rules. Each check keeps entire nine-response groups. A changed mix of categories or models can shift the estimate too.</p>
    {Object.entries(data.metrics.sensitivity).map(([k,s])=><div className="row" key={k}><span>{{three_only:'Three names every time',mapped_only:'All labels mapped',initial_only:'No retries'}[k]} · {s.groups} groups across {s.intents} intents</span><b>{s.estimate==null?'—':points(s.estimate)}</b><small>{s.ci95?.map(points).join(' to ')||'Interval unavailable'}</small></div>)}
    <p>{data.metrics.flagged} responses include at least one label outside the alias dictionary. These include potential misspellings and invented brand names. We count literal labels and publish each review flag.</p>
    <h2>Where the study can fail</h2><p>Model randomness, uneven list lengths, grammar constraints, translation choices, brand normalisation and selective retries can affect the estimates. Script, language and code-switching change together. These hand-picked scenarios cover a small slice of regional buying patterns. Training cutoffs, quantisation, model revisions and API settings limit comparisons with deployed assistants. Visibility measures generated text, not market share, sales or advice.</p>
    <p>A follow-up could ask bilingual reviewers to check equivalence, vary script independently and compare multiple paraphrases against a live product catalogue.</p>
    <h2>Recorded findings</h2><p>Across {data.intents.length} purchase intents, the average excess disagreement was {points(summary(data.blocks,'excess').value)}. Each comparison uses matched model and intent groups. <a href="#explorer">Explore the estimates by model and category.</a></p>
    <h2>References</h2><p>Source visibility inspired the use of response-level measurements. Website auditing motivated retaining inspectable evidence for each decision. Parallel multilingual evaluation informed intent matching.</p>
    {[['GEO: Generative Engine Optimization','https://arxiv.org/abs/2311.09735'],['Marketing-Bench','https://arxiv.org/abs/2611.32012'],['MuBench · Multilingual consistency','https://arxiv.org/abs/2506.19468'],['Prompt, model revisions and decoding settings','./data/config.json']].map(([t,url])=><a className="row" key={t} href={url}>{t}<ArrowUpRight size={16}/></a>)}
  </article>
}
function Dataset(){
  const total=Object.values(data.metrics.attempts).reduce((a,b)=>a+b,0)
  return <article><div className="tag">Reproducibility</div><h1>Dataset & code</h1><p>{data.intents.length} intents · {data.runs.length} eligible responses from {total} attempts · {data.metrics.complete_blocks} complete groups out of {models.length*data.intents.length}. Missing after review: {pct(1-data.runs.length/(data.intents.length*9*models.length))}.</p>
  <p>{Object.entries(data.metrics.attempts).map(([k,n])=>cap(k)+' '+n).join(' · ')}</p>
  {[['Purchase intents','intents.csv'],['Normalised recommendations','recommendations.csv'],['Model settings & prompt','config.json'],['Aggregate metrics','metrics.json'],['Raw attempts','attempts.json'],['Data dictionary','dictionary.md'],['Dashboard snapshot','snapshot.json']].map(([title,path])=><a className="row" key={path} download href={'./data/'+path}><Download size={17}/>{title}<small>{path}</small></a>)}
  <h2>Reproduce the results</h2><p>Run the analysis from the repository root with Python 3.12 using the recorded attempts. The manual Measure workflow collects fresh samples on hosted runners.</p><pre>pip install -r requirements.txt{'\n'}python research/analysis.py</pre>
  <a className="link" href={site.github+'#reproduce'}>Reproduction guide <ArrowUpRight size={15}/></a></article>
}
import config from '../research/config.json'
function App(){
  const [route,setRoute]=useState(location.hash)
  const [open,setOpen]=useState(false)
  useEffect(()=>{
    const update=()=>{setRoute(location.hash);setOpen(false);window.scrollTo(0,0)}
    window.addEventListener('hashchange',update)
    return ()=>window.removeEventListener('hashchange',update)
  },[])
  const [page,query]=route.slice(1).split('?')
  const params=new URLSearchParams(query)
  const current=page||'overview'
  return <><header><div className="shell"><a className="logo" href="#overview"><img src="./logo.svg" alt="" width="32"/>{site.name}</a>
    <nav aria-label="Primary" className={open?'open':''}>{pages.map(p=><a key={p} onClick={()=>setOpen(false)} aria-current={(current==='brand'?'explorer':current)===p.toLowerCase()?'page':undefined} href={'#'+p.toLowerCase()}>{p}</a>)}</nav>
    <a className="github" href={site.github}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.22c-3.34.73-4.04-1.41-4.04-1.41-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.73.08-.73 1.21.09 1.84 1.24 1.84 1.24 1.07 1.84 2.8 1.31 3.48 1 .11-.78.42-1.31.76-1.61-2.66-.3-5.47-1.34-5.47-5.97 0-1.32.47-2.4 1.24-3.25-.13-.3-.54-1.53.11-3.2 0 0 1.01-.32 3.3 1.24a11.4 11.4 0 0 1 6 0c2.28-1.56 3.29-1.24 3.29-1.24.66 1.67.25 2.9.12 3.2.77.85 1.23 1.93 1.23 3.25 0 4.64-2.81 5.66-5.49 5.96.43.37.81 1.1.81 2.23v3.3c0 .32.22.69.83.57A12 12 0 0 0 12 .5"/></svg> GitHub <ArrowUpRight size={15}/></a>
    <button className="menu" aria-label="Navigation" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
  </div></header>
  <main className={current==='overview'?'home':''}>
    {current==='overview'?<Home/>:current==='playground'?<><div className="tag">Recorded playground</div><h1>Run an experiment</h1><p>Replay a recorded shopping scenario. Choose the model and switch runs to see how rankings vary. Each replay shows one sample per language.</p><Replay play/><Live/><Comparison blocks={data.blocks}/></>:current==='methodology'?<Guide/>:current==='dataset'?<Dataset/>:current==='about'?<article><h1>Built by {site.author}</h1><p>An independent research project exploring multilingual AI evaluation, consumer choices and generative search.</p><a className="link" href={site.portfolio}>Portfolio ↗</a> · <a href={site.github.split('/').slice(0,-1).join('/')}>GitHub ↗</a></article>:['explorer','brand'].includes(current)?<Explorer key={current} brandPage={current==='brand'} params={params}/>:<a href="#overview">Return to overview</a>}
  </main>
  <footer><a href="#about">Built by {site.author}</a><a href="#brand">Brand explorer</a><a href={site.portfolio}>Portfolio ↗</a><a href={site.github}>GitHub ↗</a></footer></>
}
const root=createRoot(document.getElementById('root')!)
fetch('./data/snapshot.json').then(res=>{if(!res.ok)throw Error();return res.json()}).then(d=>{
  data=d
  models=unique(data.runs.map(r=>r.model)).sort()
  categories=unique(data.intents.map(i=>i.category))
  allBrands=unique(data.runs.flatMap(r=>r.brands)).sort()
  best=example(data.runs.filter(r=>r.intent_id===data.intents[0].intent_id))
  if(!best.length)best=example(data.runs)
  root.render(<App/>)
}).catch(()=>root.render(<main>Results unavailable. <button className="btn" onClick={()=>location.reload()}>Retry</button></main>))
