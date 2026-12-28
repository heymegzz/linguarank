"""Run one family per hosted job. Append each attempt before moving on."""
import argparse, concurrent.futures, datetime, hashlib, itertools, json, os, random, threading, time, uuid
from pathlib import Path
import httpx
from normalise import review
from intents import read, validate, languages

config=json.loads(Path('research/config.json').read_text())
lock=threading.Lock()

def prompt(model, query):
    question=config['prompt']+query
    if model.startswith('Qwen'):
        return f'<|im_start|>user\n{question}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'
    if model.startswith('Gemma'):
        return f'<bos><start_of_turn>user\n{question}<end_of_turn>\n<start_of_turn>model\n'
    return f'<|begin_of_text|><|start_header_id|>user<|end_header_id|>\n\n{question}<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n'

def parse(raw):
    items=[]
    if not raw.strip():
        return 'missing',items
    for line in raw.strip().splitlines():
        pair=list(map(str.strip,line.split('|')))
        if len(pair)!=2 or not all(pair):
            return 'malformed',items
        if not pair[0].startswith('Brand: ') or not pair[1].startswith('Product: '):
            return 'malformed',items
        brand=pair[0][7:].strip()
        product=pair[1][9:].strip()
        if not brand or not product:
            return 'missing',items
        if brand.lower() in ['none','sorry','unknown','n/a','no brand','cannot']:
            return 'refusal',items
        if brand.lower() in [x['brand'].lower() for x in items]:
            return 'duplicate',items
        items.append(dict(brand=brand,product=product,rank=len(items)+1))
    return ('valid' if len(items)<=3 else 'overflow'),items

def reserve(path,limit):
    with lock:
        today=str(datetime.datetime.now(datetime.UTC).date())
        counts=json.loads(path.read_text()) if path.exists() else {}
        if counts.get(today,0)>=limit:
            raise RuntimeError('Daily request cap reached')
        counts[today]=counts.get(today,0)+1
        tmp=path.with_suffix('.tmp')
        tmp.write_text(json.dumps(counts))
        tmp.replace(path)

def generate(client,task,out):
    if task['model'] not in config['models'] or not 5<=len(task['query'])<=350 or task['language'] not in languages:
        raise ValueError('Unrecognised model, language or invalid input length')
    start_at=task.pop('prior_attempts',0)
    for attempt in range(start_at,10):
        reserve(out.with_suffix('.quota'),int(os.getenv('DAILY_LIMIT','900')))
        seed=random.randrange(2**31)
        record=dict(**task,run_id=uuid.uuid4().hex,timestamp=datetime.datetime.now(datetime.UTC).isoformat(),
                    provider='llama.cpp',prompt_version=config['version'],settings=dict(config['settings'],seed=seed),
                    raw='',parsed=[],status='error',error=None,retries=attempt,usage=None)
        start=time.monotonic()
        delay=2**attempt
        try:
            result=client.post('/completion',json=dict(prompt=prompt(task['model'],task['query']),grammar=config['grammar'],**record['settings']))
            if result.status_code==429:
                delay=max(delay,float(result.headers.get('Retry-After','10')))
            result.raise_for_status()
            d=result.json()
            record['raw']=d['content']
            record['usage']={'input':d.get('tokens_evaluated'),'output':d.get('tokens_predicted')}
            record['status'],record['parsed']=parse(record['raw'])
            if d.get('stop_type')=='limit':
                record['status']='truncated'
            if record['status']=='valid':
                record['status']=review(record['parsed'])
        except (httpx.HTTPError,ValueError,KeyError) as exc:
            record['error']=str(exc)[:240]
            if isinstance(exc,httpx.HTTPStatusError):
                record['error']+=exc.response.text[:300]
        record['latency_ms']=round(1000*(time.monotonic()-start))
        with lock, out.open('a') as f:
            print(json.dumps(record,ensure_ascii=False),file=f)
        if record['status']=='valid':
            return
        print(task['intent_id'],record['status'],record['error'],flush=True)
        if record['status']=='error':
            time.sleep(delay)
    print('Incomplete cell',task['slot'],flush=True)

def schedule(rows,model,history):
    done={r['slot'] for r in history if r['status']=='valid'}
    tasks=[]
    for row,lang,rep in itertools.product(rows,languages,range(1,4)):
        slot=f"{model}-{row['intent_id']}-{lang}-{rep}"
        prior=sum(r['slot']==slot for r in history)
        if slot not in done and prior<10:
            tasks.append(dict(prior_attempts=prior,slot=slot,model=model,intent_id=row['intent_id'],language=lang,repetition=rep,query=row[lang]))
    random.Random(712).shuffle(tasks)
    return tasks

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('model',choices=config['models'])
    parser.add_argument('--size',type=int,choices=[10,50],default=10)
    parser.add_argument('--workers',type=int,choices=range(1,5),default=3)
    parser.add_argument('--part',type=int,choices=range(5),default=0)
    args=parser.parse_args()
    rows=read()[:args.size]
    validate(rows)
    assert len(rows)==args.size
    name=args.model.split()[0]
    if args.size==50:
        rows=rows[10*args.part:10*args.part+10]
        name+='-'+str(args.part)
    path=Path('records')/(name+'.jsonl')
    path.parent.mkdir(exist_ok=True)
    history=[json.loads(line) for line in path.read_text().splitlines()] if path.exists() else []
    for row in history:
        assert row['query']==next(r for r in rows if r['intent_id']==row['intent_id'])[row['language']]
        assert row['prompt_version']==config['version']
    for old in history:
        if old['status']=='valid':
            old['status']=review(old['parsed'])
    tasks=schedule(rows,args.model,history)
    with httpx.Client(base_url='http://127.0.0.1:8080',timeout=90) as client, concurrent.futures.ThreadPoolExecutor(args.workers) as pool:
        for i in range(0,len(tasks),9):
            list(pool.map(lambda task:generate(client,task,path),tasks[i:i+9]))
            print(i+9,'/',len(tasks),flush=True)
            if i==0 and len(tasks)>=9 and sum(json.loads(line)['status']=='valid' for line in path.read_text().splitlines())<2:
                raise RuntimeError('Pilot failed')
