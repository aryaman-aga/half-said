"""srt.py <folder>: caption files for YouTube, one a language. Everything said is there in that language."""
import json,sys
ts=lambda t:'%02d:%02d:%02d,%03d'%(t//3600,t//60%60,t%60,round(t%1*1000)%1000)
for lg,code in (('','en'),('hi','hi'),('ta','ta'),('te','te'),('bn','bn'),('mr','mr')):
    L=sorted(json.load(open(f"cut{'-'+lg if lg else ''}.json"))['lines'],key=lambda l:l['at']); c=json.load(open(f"cut{'-'+lg if lg else ''}.json")); D=json.load(open('langs.json')).get(lg); L.append(dict(at=c['end']+.55,end=c['length']-1,text=' '.join(D['say']['c3']) if D else 'Half-Said. Say it once, and it is written.',sub=None,who='say')); out=[]
    for i,l in enumerate(L):
        e=max(l['end'],l['at']+1); e=min(e,L[i+1]['at']-.001) if i+1<len(L) else e; t=l['sub'] or l['text']
        if t[0].isdigit() and lg=='' and l['who']=='user' and 'March' not in t: t='Phone number: '+t
        out.append(f"{i+1}\n{ts(l['at'])} --> {ts(e)}\n{t}\n")
    open(f'{sys.argv[1]}/half-said-{code}.srt','w').write('\n'.join(out)); print(code,len(out),'captions')
