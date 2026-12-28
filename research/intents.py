import csv,re
from pathlib import Path

categories = ['Smartphones','Laptops','Headphones','Running shoes','Skincare']
languages = ['english','hinglish','hindi']
fields = ['intent_id','category','budget','currency','constraints','shopping_priority',*languages,'translation_review_status','dataset_version']

def read():
    with Path('data/intents.csv').open() as f:
        return list(csv.DictReader(f))

def validate(rows):
    assert len({r['intent_id'] for r in rows}) == len(rows)
    for lang in languages:
        assert len({r[lang] for r in rows}) == len(rows)
    for r in rows:
        assert r['category'] in categories and r['currency']=='INR'
        assert all(r[k].strip() for k in fields)
        assert all('India' in r[k] and all(ord(c)<2304 or ord(c)>2431 for c in r[k]) for k in languages[:2])
        assert 'भारत' in r['hindi'] and any(2304<=ord(c)<=2431 for c in r['hindi'])
        assert r['translation_review_status'] in {'pending','approved','revise'}
        assert r['dataset_version']=='1.0'
        assert int(r['budget'])>0
        for k in languages:
            assert r[k].count('₹')==1 and r[k].endswith('?')
            assert not re.search(r'\b(samsung|sony|nike|apple|asus|lenovo|adidas|hp|dell|puma|xiaomi|realme|oppo|jbl|neutrogena)\b',r[k],re.I)
            assert '₹'+format(int(r['budget']),',')+' ' in r[k]

def build():
    rows=[]
    counts=dict.fromkeys(categories,0)
    for i,line in enumerate(Path('research/questions.txt').read_text().splitlines()):
        cat=categories[i//2%5]
        counts[cat]+=1
        budget,priority,constraints,en,mix,hi=line.split('|')
        limit='₹'+format(int(budget),',')
        rows.append(dict(zip(fields,[cat[:2].lower()+str(counts[cat]).zfill(2),cat,budget,'INR',constraints,priority,
            f'In India, under {limit} {en}',f'India mein {limit} se kam mein {mix}',f'भारत में {limit} से कम में {hi}','pending','1.0'])))
    validate(rows)
    with open('data/intents.csv','w') as f:
        writer=csv.DictWriter(f,fields)
        writer.writeheader()
        writer.writerows(rows)
if __name__=='__main__':
    build()
