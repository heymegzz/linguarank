from collections import Counter
import json,sys
import httpx,pytest
sys.path.insert(0,'research')
from intents import read, validate,languages
from run import schedule,parse,reserve,generate
from normalise import canonical,review
from analysis import overlap,ranked,compare,interval,visibility

def test_dataset():
    rows=read()
    validate(rows)
    assert len(rows)==50 and set(Counter(r['category'] for r in rows).values())=={10}
    rows[0]['hindi']=rows[0]['english']
    with pytest.raises(AssertionError):
        validate(rows)

def test_consistent_budget():
    rows=read()
    rows[0]['budget']='1'
    with pytest.raises(AssertionError):
        validate(rows)

def test_parser():
    line='Brand: Sony | Product: Alpha'
    assert parse(line)[0]=='valid'
    assert parse(line+'\n'+line)[0]=='duplicate'
    assert parse('Brand: none | Product: unavailable')[0]=='refusal'
    assert parse('')[0]=='missing'
    assert parse('Samsung')[0]=='malformed'
    assert review([{'brand':'2'}])=='placeholder'
    assert canonical('Asics')==canonical('ASICS')
    assert review([{'brand':'ASICS'},{'brand':'Asics Gel-Contend'}])=='alias_duplicate'

def test_measures():
    a,b=['a','b'],['b','c']
    assert overlap(a,b)==pytest.approx(1/3)
    assert ranked(a,b)==pytest.approx(1/3)
    assert ranked(['a'],['a'])==1
    assert ranked(a,a[::-1])<ranked(a,a)
    assert visibility([a,b],'a')['mrr']==0.5
    assert compare([a]*3,[b]*3)['excess']==pytest.approx(2/3)
    assert compare([a,b,a],[a,b,a])['within']>0

def test_bootstrap():
    assert interval([1,2]) is None
    assert interval([1]*7)==[1,1]
    assert interval(range(10))==interval(range(10))

def test_resume():
    tasks=schedule(read()[:1],'a',[])
    assert len(tasks)==9 and len(set(t['slot'] for t in tasks))==9
    assert len(schedule(read()[:1],'a',[dict(**tasks[0],status='valid')]))==8
    assert len(schedule(read()[:1],'a',[dict(**tasks[0],status='malformed')]))==9

def test_daily_limit(tmp_path):
    reserve(tmp_path/'q',1)
    with pytest.raises(RuntimeError):
        reserve(tmp_path/'q',1)

def test_retry_and_validation(tmp_path,monkeypatch):
    waits=[]
    monkeypatch.setattr('run.time.sleep',waits.append)
    answers=iter([httpx.Response(429,headers={'Retry-After':'4'}),httpx.Response(200,json={'content':'Brand: Sony | Product: Alpha'})])
    with httpx.Client(base_url='http://localhost',transport=httpx.MockTransport(lambda _:next(answers))) as client:
        generate(client,schedule(read()[:1],'Qwen3 1.7B',[])[0],tmp_path/'file.jsonl')
    assert waits==[4]
    assert [json.loads(line)['status'] for line in (tmp_path/'file.jsonl').read_text().splitlines()]==['error','valid']

def test_bad_input(tmp_path):
    task=schedule(read()[:1],'unlisted',[])[0]
    with pytest.raises(ValueError):
        generate(None,task,tmp_path/'invalid.jsonl')
    assert not list(tmp_path.iterdir())

def test_no_missing_or_duplicate_slots():
    from pathlib import Path
    seen=set()
    for p in Path('records').glob('*.jsonl'):
        for line in p.read_text().splitlines():
            row=json.loads(line)
            if row['status']=='valid' and review(row['parsed'])=='valid':
                assert row['slot'] not in seen
                seen.add(row['slot'])
    assert len(seen)==1350

def test_empty_and_incomplete_groups():
    from sensitivity import checks
    assert all(v['estimate'] is None for v in checks([],compare,interval).values())

