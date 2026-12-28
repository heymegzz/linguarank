"""Sensitivity checks use all nine observations or drop the whole group."""
import itertools
from collections import defaultdict
from statistics import mean
from intents import languages

def checks(runs,compare,interval):
    groups=defaultdict(list)
    for run in runs:
        groups[run['intent_id'],run['model']].append(run)
    results={}
    for name,eligible in {
        'three_only':lambda r:len(r['brands'])==3,
        'mapped_only':lambda r:not r['flags'],
        'initial_only':lambda r:r['retries']==0,
    }.items():
        clusters=defaultdict(list)
        n=0
        for (intent,_),group in groups.items():
            if not all(map(eligible,group)):
                continue
            cell=[[r['brands'] for r in group if r['language']==l] for l in languages]
            if not all(len(x)==3 for x in cell):
                continue
            n+=1
            for x,y in itertools.combinations(cell,2):
                clusters[intent].append(compare(x,y)['excess'])
        values=list(map(mean,clusters.values()))
        results[name]=dict(groups=n,intents=len(values),estimate=mean(values) if values else None,ci95=interval(values))
    return results

def disappearance(runs):
    groups=defaultdict(list)
    for r in runs:
        groups[r['intent_id'],r['model'],r['language']].append(r['brands'])
    result={}
    for a,b in itertools.permutations(languages,2):
        counts=defaultdict(lambda:dict(absent=0,total=0))
        for (intent,model,lang),source in list(groups.items()):
            if a!=lang:
                continue
            for left,right in itertools.product(source,groups.get((intent,model,b),[])):
                for brand in left:
                    counts[brand]['total']+=1
                    counts[brand]['absent']+=int(brand not in right)
        for item in counts.values():
            item['rate']=item['absent']/item['total']
        result[a+' to '+b]=counts
    return result
