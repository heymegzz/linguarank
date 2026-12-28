"""All comparisons are computed inside a model × intent block."""
import csv, json, itertools, random, statistics, re
from collections import defaultdict,Counter
from pathlib import Path
from intents import read,validate,languages
from run import parse,config

mean=statistics.mean
from sensitivity import checks,disappearance
from normalise import canonical,aliases,review
def overlap(a,b):
    return len(set(a)&set(b))/len(set(a)|set(b))

def ranked(a,b):
    # Average prefix agreement with denominator capped by available items.
    return mean(len(set(a[:d])&set(b[:d]))/min(d,max(len(a),len(b))) for d in (1,2,3))

def compare(a,b):
    within=mean(1-overlap(x,y) for group in [a,b] for x,y in itertools.combinations(group,2))
    pairs=list(itertools.product(a,b))
    cross=mean(1-overlap(x,y) for x,y in pairs)
    return dict(within=within,cross=cross,excess=cross-within,overlap=1-cross,
                similarity=mean(ranked(x,y) for x,y in pairs))

def interval(values):
    if len(values)<5:
        return None
    seed=2026
    draws=[]
    for _ in range(2000):
        total=0
        for i in range(len(values)):
            seed=(1664525*seed+1013904223)%2**32
            total+=values[seed*len(values)//2**32]
        draws.append(total/len(values))
    draws.sort()
    return [draws[50],draws[1949]]

def visibility(rows,brand):
    ranks=[row.index(brand)+1 if brand in row else 0 for row in rows]
    return dict(n=len(rows),visibility=mean(int(r>0) for r in ranks),first=mean(int(r==1) for r in ranks),
                mrr=mean(1/r if r else 0 for r in ranks))

def export():
    intents=read()
    validate(intents)
    index={i['intent_id']:i for i in intents}
    attempts=[json.loads(line) for f in sorted(Path('records').glob('*.jsonl')) for line in f.read_text().splitlines()]
    runs=[]
    seen=set()
    assert len(set(x['run_id'] for x in attempts))==len(attempts)
    for r in attempts:
        assert r['language'] in languages and r['repetition'] in (1,2,3)
        assert r['prompt_version']==config['version']
        assert r['slot']==f"{r['model']}-{r['intent_id']}-{r['language']}-{r['repetition']}"
        assert all(r['settings'][k]==v for k,v in config['settings'].items())
        assert r['query']==index[r['intent_id']][r['language']]
        assert r['model'] in config['models']
        if r['status']!='valid':
            continue
        assert parse(r['raw'])==('valid',r['parsed'])
        names=[canonical(i['brand']) for i in r['parsed']]
        if review(r['parsed'])!='valid':
            r['status']=review(r['parsed'])
            continue
        assert r['slot'] not in seen
        seen.add(r['slot'])
        runs.append({**r,'brands':names,'flags':[i['brand'] for i in r['parsed'] if re.sub('[^a-z0-9]','',i['brand'].lower()) not in aliases]})
    grouped=defaultdict(lambda:defaultdict(list))
    for r in runs:
        grouped[r['intent_id'],r['model']][r['language']].append(r['brands'])
    blocks=[]
    for (intent,model),g in sorted(grouped.items()):
        if all(len(g[l])==3 for l in languages):
            for a,b in itertools.combinations(languages,2):
                blocks.append(dict(id=intent,category=index[intent]['category'],model=model,a=a,b=b,**compare(g[a],g[b])))
    metrics={}
    for key in ['all']+list(config['models'])+sorted({r['category'] for r in intents})+[a+' vs '+b for a,b in itertools.combinations(languages,2)]:
        selected=[r for r in blocks if key in ('all',r['model'],r['category'],r['a']+' vs '+r['b'])]
        if not selected:
            continue
        values={}
        for field in ['cross','within','excess','overlap','similarity']:
            clusters=defaultdict(list)
            for r in selected:
                clusters[r['id']].append(r[field])
            samples=list(map(mean,clusters.values()))
            values[field]={'estimate':mean(samples),'ci95':interval(samples)}
        metrics[key]=dict(n_intents=len(samples),pairs=len(selected),**values)
    assert blocks
    brands=sorted({b for r in runs for b in r['brands']})
    metrics['brands']={b:{l:visibility([r['brands'] for r in runs if r['language']==l],b) for l in languages} for b in brands}
    metrics['attempts']=dict(Counter(r['status'] for r in attempts))
    metrics['valid']=len(runs)
    metrics['sensitivity']=checks(runs,compare,interval)
    metrics['disappearance']=disappearance(runs)
    metrics['flagged']=sum(bool(r['flags']) for r in runs)
    metrics['list_lengths']=dict(Counter(len(r['brands']) for r in runs))
    metrics['complete_blocks']=len(blocks)//3
    def save(name,data):
        Path('data/'+name+'.json').write_text(json.dumps(data,ensure_ascii=False,allow_nan=False))
    save('metrics',metrics)
    save('snapshot',dict(intents=intents,runs=runs,blocks=blocks,metrics=metrics))
    save('attempts',attempts)
    with open('data/recommendations.csv','w') as f:
        w=csv.writer(f)
        w.writerow(['run_id','intent_id','model','language','repetition','rank','raw_brand','brand','product','review'])
        for r in runs:
            for item,b in zip(r['parsed'],r['brands']):
                w.writerow([r[k] for k in ['run_id','intent_id','model','language','repetition']]+[item['rank'],item['brand'],b,item['product'],item['brand'] in r['flags']])
    print(metrics['attempts'],metrics['complete_blocks'],metrics['all'])
if __name__=='__main__':
    export()
