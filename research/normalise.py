import json,re
from pathlib import Path

aliases=json.loads(Path('research/aliases.json').read_text())

def key(label):
    return re.sub('[^a-z0-9]','',label.lower())

def canonical(label):
    return aliases.get(key(label),label.strip())

def review(items):
    names=[canonical(item['brand']) for item in items]
    if len(names)!=len(set(names)):
        return 'alias_duplicate'
    if any(not re.search('[A-Za-z]',name) or name.lower() in {
        'laptops','smartphones','headphones','shoes','running shoes','skincare',
        'brand','brand name','a','b','c','x','y','z','product'
    } for name in names):
        return 'placeholder'
    return 'valid'
