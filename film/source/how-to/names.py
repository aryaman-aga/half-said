import json,sys
d=json.load(open(sys.argv[1])); a=next(t for t,k,*_ in d['events'] if k=='start'); prev=None
for t,k,*r in d['log']:
    if k!='in' or not isinstance(r[0],str) or not r[0].startswith('{'): continue
    m=json.loads(r[0])
    if m.get('type') in('said','ask','asked','heard','partial','problem','note','stopped','refused','lost'): print(round(t-a,2),'   ',r[0][:170])
    if m.get('type')!='desk': continue
    f={k:v['value'] for k,v in m['papers'].get('form',{}).get('blanks',{}).items() if v.get('value')} if 'papers' in m else list(m)
    if f!=prev: print(round(t-a,2),f); prev=f
