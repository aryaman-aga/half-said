"""Joins the takes into cut.json (what film2.js draws) and sound.wav."""
import json, subprocess, base64, re, numpy as np
from pathlib import Path
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from scipy.io import wavfile
R=48000; lines=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {lines} from './voices.mjs'; console.log(JSON.stringify(lines))"],env={'PATH':__import__('os').environ['PATH'],'TAMIL':''}))
import os; LG=os.environ.get('LG',''); D=json.load(open('langs.json'))[LG] if LG else None; OUT='-'+LG if LG else ''  # LG=hi makes the Hindi version
def wav(k):
    r,a=wavfile.read(f'v-{LG}/{k}.wav' if D and k in D['say'] else f'v/{k}.wav'); return a.astype(float)/32768,r
def level(a,r): n=r//60; e=np.sqrt(np.convolve(a*a,np.ones(n*3)/(n*3),'same'))[::n]; return [round(float(min(1,v/.22)),2) for v in e]
def pauses(a,r,k):                           # the k longest silences inside a recording, as (start, end)
    n=r//100; e=np.sqrt(np.add.reduceat(a*a,np.arange(0,len(a),n))/n); q=e<.012; out=[]; i=0
    while i<len(q):
        j=i
        while j<len(q) and q[j]: j+=1
        if j-i>4 and i>10 and j<len(q)-10: out.append((i/100,j/100))
        i=max(j,i+1)
    return sorted(sorted(out,key=lambda p:p[0]-p[1])[:k])
SPOKEN={'p1':[("Aarav Sharma.",None),("Class five, nahi, six.","Class five, no, six."),("Papa ka naam Rakesh Sharma hai.","Father's name is Rakesh Sharma."),("Aur yeh form Ravi sir ko email kar do,","And email this form to Ravi sir,"),("no wait, Priya ma'am ko kar do.","no wait, to Priya ma'am.")],
 'p2':[("Sunita Sharma.",None)],'p3':[("Pandrah March, do hazaar pandrah.","15 March 2015")],'p4':[("Nau aath zero zero, ek do teen chaar, paanch chhe.","98001 23456")],
 'm1':[("Discharge summary main kal bhej doongi.","I will send the discharge summary tomorrow."),("Nahi nahi, kal nahi, parson bhejoongi.","No, no, not tomorrow, the day after."),("Cancelled cheque is email ke saath hai.","The cancelled cheque is with this email."),("Regards, Meera Sharma.",None)],
 't1':[("ரவி சாருக்கு ஒரு ஈமெயில் எழுதுங்க.","Write an email to Ravi sir."),("எனக்கு காய்ச்சல், அதனால நாளைக்கு ஆபீஸ் வர முடியாது.","I have a fever, so I cannot come to the office tomorrow."),("Thanks, அருண்.","Thanks, Arun.")]}
P1=[0,2.98,5.10,6.93,9.47,11.68]
ASKS={4:"What is Mummy's name?",5:"What is the date of birth?",6:"What is Mummy or Papa's phone number?"}
if D:                                        # what is said in Hindi and Tamil stays as it is, the small line under it is translated
    n=iter(D['sub']); SPOKEN={k:[(t,None if '98001' in (q:=next(n)) and LG=='x' else q) for t,_ in v] for k,v in SPOKEN.items()}
    if LG=='hi': SPOKEN={k:v if k=='t1' or k=='p4' else [(q,None) for _,q in v] for k,v in SPOKEN.items()}
    if LG=='ta': SPOKEN['t1']=[(t,None) for t,_ in SPOKEN['t1']]
    ASKS=dict(zip((4,5,6),D['ask'] if LG!='hi' else [None]*3))
def pieces(text):                            # a caption is one line, so long sentences are cut where the voice breathes
    out=[]
    for q in re.split(r'(?<=[.?!]) ',text):
        if len(q)>58 and ', ' in q:
            c=[m.end() for m in re.finditer(', ',q)]; at=min(c,key=lambda i:abs(i-len(q)/2)); out+=[q[:at].strip(),q[at:].strip()]
        else: out.append(q)
    return out
STEPS={'a4':'1  Add the form','a8':'2  Say your answers','a12':'3  Check and print','a16':'4  Send the email','b1':'Answer a letter','c1':'Use your language'}
# Waits where nothing happens on screen, in seconds of each take. They are cut out.
TRIM={'a':[(50.3,51.8),(74.5,75.8)],'b':[(28.6,30.2)],'c':[]}
if D: STEPS=dict(zip(STEPS,D['steps'])); 
cut=dict(scenes=[],lines=[],chapters=[],pdf=None); talk=[]; sfx=[]; F=0
for S in __import__('os').environ.get('SC','abc'):
    d=json.load(open(f'scene-{S}/take.json')); E=d['events']; a=next(t for t,k,*_ in E if k=='start'); z=next(t for t,k,*_ in E if k=='end'); gone=lambda x:sum(max(0,min(x,q)-p) for p,q in TRIM[S]); at=lambda t:round(F+(t-a)-gone(t-a),3)
    pr=[]; 
    for t,k,*_ in E:
        if k=='down': pr.append([round(t-a,3),0])
        if k=='up': pr[-1][1]=round(t-a,3)
        if k=='down': sfx.append((at(t),'click'))
        if k=='key': sfx.append((at(t),'key'))
        if k=='pdf': cut['pdf']={'at':at(t)}
        if k=='pdfend': cut['pdf']['end']=at(t)
    data=dict(dir=f'scene-{S}',frames=[[round(t-a,3),i] for i,t in enumerate(d['frames'])],cur=[[round(t-a,3),round(r[0],1),round(r[1],1)] for t,k,*r in E if k=='cur'],cams=[[round(t-a,3),*r] for t,k,*r in E if k=='cam'],press=pr); cut.setdefault('takes',{})[S]=data
    edges=[0,*[v for pq in TRIM[S] for v in pq],z-a]
    for n in range(0,len(edges),2): cut['scenes'].append(dict(take=S,at=round(at(a+edges[n]+1e-6),3),**{'from':edges[n]},long=round(edges[n+1]-edges[n],3),fresh=n==0,last=n==len(edges)-2))
    plays=[t for t,k,*_ in d['log'] if k=='play']; u=0
    for t,k,*r in E:
        if k not in('say','user'): continue
        key=r[0]; x,rate=wav(key); L=len(x)/rate
        if k=='user': t=plays[u]; u+=1
        t0=at(t); talk.append((t0,x,rate,'n' if k=='say' else 'u')); lv=level(x,rate) if k=='user' else None
        if key in STEPS: cut['chapters'].append({'at':t0,'name':STEPS[key]})
        ps=SPOKEN.get(key) or [(p,None) for p in (D['say'][key] if D else pieces(lines[key][2]))]
        if key=='p1': b=P1
        else:
            g=pauses(x,rate,99 if D and k=='say' else len(ps)-1)
            if D and k=='say':                # in the other languages: the pause nearest to where the sentence should break, longer ones first
                n=np.cumsum([len(p[0]) for p in ps]); g=sorted(min(g,key=lambda p:abs((p[0]+p[1])/2-w*L)-2.5*min(.4,p[1]-p[0])) for w in n[:-1]/n[-1]) if g else []
            b=[0]+[(p+q)/2 for p,q in g]+[L]
            if len(b)!=len(ps)+1: n=np.cumsum([0]+[len(p[0]) for p in ps]); b=list(n/n[-1]*L)
        for i,(text,sub) in enumerate(ps): cut['lines'].append(dict(at=round(t0+b[i],3),end=round(t0+b[i+1]+(.25 if i==len(ps)-1 else 0),3),text=text,sub=sub,who='user' if k=='user' else 'say',level=lv,skip=round(b[i],3)))
    ask=None; bins=[]
    def done():
        if ask and bins:
            x=np.frombuffer(b''.join(q for _,q in bins),np.int16).astype(float)/32768; t0=at(bins[0][0])+.05; talk.append((t0,x,24000,'q')); cut['lines'].append(dict(at=t0,end=round(t0+len(x)/24000+.3,3),text=ask['text'],sub=ASKS.get(ask['n']),who='app',level=level(x,24000),skip=0))
    for t,k,*r in d['log']:
        if k=='in' and r[0].startswith('{'):
            m=json.loads(r[0])
            if m['type']=='ask': done(); ask=m; bins=[]
        if k=='in-bin': bins.append((t,base64.b64decode(r[0])))
    done()
    seen={}
    for t,k,*r in d['log']:
        if k=='in' and r[0].startswith('{"type":"desk"'):
            for pid,pa in json.loads(r[0])['papers'].items():
                for n,v in pa.get('blanks',{}).items():
                    v=v.get('value')
                    if v and seen.get((pid,n))!=v: seen[pid,n]=v; sfx.append((at(t),'ink'))
    F+=z-a-gone(z-a)
cut['end']=round(F,3); x,rate=wav('c3'); talk.append((F+.55,x,rate,'n')); LEN=F+5.8; cut['length']=round(LEN,3); cut['font']=D['font'] if D else ''; cut['endText']=D['end'] if D else None; json.dump(cut,open(f'cut{OUT}.json','w'),ensure_ascii=False)
if not D and Path('scene-a/filled.pdf').exists(): subprocess.run('sips -s format png -Z 2000 scene-a/filled.pdf --out pdf.png >/dev/null',shell=True)
# ---- sound
N=int(R*LEN); rng=np.random.default_rng(7); bus={k:np.zeros((2,N)) for k in('talk','music','fx')}
def add(b,x,t,g=1,pan=0):
    i=int(round(t*R)); x=x[:max(0,N-i)]; q=(pan+1)*np.pi/4; bus[b][0,i:i+len(x)]+=x*g*np.cos(q)*1.414; bus[b][1,i:i+len(x)]+=x*g*np.sin(q)*1.414
band=lambda x,lo,hi:sosfilt(butter(2,[lo,hi],'band',fs=R,output='sos'),x)
hz=lambda m:440*2**((m-69)/12)
def pluck(m,d=1.8):
    t=np.arange(int(R*d))/R; f=hz(m); x=sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-t*s) for k,a,s in((1,1,3),(2,.2,6),(3.01,.1,11))); x[:150]*=np.linspace(0,1,150); return x*np.minimum(1,(d-t)/.1)
def pad(ms,d):
    t=np.arange(int(R*d))/R; return sum(np.sin(2*np.pi*hz(m)*(1+c)*t+rng.uniform(0,6))*.5 for m in ms for c in(-.0016,.0016))*np.minimum(1,t/1.2)*np.minimum(1,(d-t)/1.2)
bars=[(62,66,69),(59,62,66),(55,59,62),(57,61,64),(62,66,69),(66,69,73),(55,59,62),(57,61,64)]; tune=[(0,2,None,1),(2,None,1,0),(0,1,2,None),(None,2,1,2)]; B=.75
for n in range(int((LEN-6)/B)):
    ch=bars[(n//4)%8]; q=tune[(n//4)%4][n%4]; t=.3+n*B
    if q is not None: add('music',pluck(ch[q]+12),t,.2,(-.3,.3)[n%2])
    if n%4==0: add('music',pluck(ch[0]-12,2.6),t,.3); add('music',pad(ch,B*4+1.2),max(0,t-.5),.024)
for i,m in enumerate((50,62,66,69,74,78)): add('music',pluck(m,3.8),F+.45+i*.05,.27,(-.3,.3)[i%2])
def click(): t=np.arange(int(R*.05))/R; return band(rng.standard_normal(len(t)),1400,5200)*np.exp(-t*190)+.35*np.sin(2*np.pi*240*t)*np.exp(-t*90)
def key(): t=np.arange(int(R*.035))/R; return band(rng.standard_normal(len(t)),900,3600)*np.exp(-t*170)*rng.uniform(.7,1.1)
def ink(): t=np.arange(int(R*.28))/R; return band(rng.standard_normal(len(t)),1700,6500)*np.abs(np.sin(np.pi*5*t/.28))**.7*np.minimum(1,(.28-t)/.05)
for t,k in sfx: add('fx',{'click':click,'key':key,'ink':ink}[k](),t,{'click':.30,'key':.14,'ink':.06}[k])
for t,x,rate,who in talk:
    x=resample_poly(x,R//1000,rate//1000); x=sosfilt(butter(2,75,'high',fs=R,output='sos'),x); x=x/np.sqrt(np.mean(x[np.abs(x)>.02]**2))*.13; add('talk',x,t)
env=np.sqrt(fftconvolve(bus['talk'].mean(0)**2,np.ones(R//4)/(R//4),'same').clip(0)); duck=fftconvolve(1-.6*np.clip(env/.05,0,1),np.ones(R//4)/(R//4),'same'); room=rng.standard_normal((2,R))*np.exp(-np.arange(R)/R*6); room/=np.sqrt((room**2).sum(1,keepdims=True))
mus=np.stack([bus['music'][c]+.25*fftconvolve(bus['music'][c],room[c])[:N] for c in(0,1)])*duck*.42; mix=bus['talk']+mus+bus['fx']; fade=np.ones(N); fade[-R:]=np.linspace(1,0,R)**2; mix*=fade
# nobody may talk over anybody
T=sorted((t,t+len(x)/r,w) for t,x,r,w in talk); print('overlaps',[(round(a[1]-b[0],2),round(b[0],1),a[2]+b[2]) for a,b in zip(T,T[1:]) if a[1]>b[0]+.03])
wavfile.write(f'mix{OUT}.wav',R,mix.T.astype(np.float32)); lufs=lambda f:subprocess.run(f'ffmpeg -hide_banner -i {f} -af ebur128=peak=true -f null -',shell=True,capture_output=True,text=True).stderr
g=-15-float(re.findall(r'I:\s+(-?[\d.]+) LUFS',lufs(f'mix{OUT}.wav'))[-1]); subprocess.run(['ffmpeg','-v','error','-y','-i',f'mix{OUT}.wav','-af',f'volume={g}dB,aresample=192000,alimiter=limit=0.82:attack=3:release=60:level=false,aresample=48000','-c:a','pcm_s24le',f'sound{OUT}.wav'],check=True)
print('length %.1f'%LEN,[(s['take'],s['at'],s['long']) for s in cut['scenes']],re.findall(r'(?:I|Peak):\s+-?[\d.]+ \w+',lufs(f'sound{OUT}.wav'))[-2:])
