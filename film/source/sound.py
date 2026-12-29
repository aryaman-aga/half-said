"""All sound for the film: two Bulbul voices, a small synthesised score and pencil effects. Nothing downloaded."""
import numpy as np, subprocess, re, json
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve
from scipy.io import wavfile
R=48000; LEN=25.0; N=int(R*LEN); LEAD=.6; rng=np.random.default_rng(7)
def voice(f):
    r,a=wavfile.read(f'voice/{f}.wav'); a=a.astype(float)/32768; return resample_poly(a,R//1000,r//1000)
def band(x,lo,hi): return sosfilt(butter(2,[lo,hi],'band',fs=R,output='sos'),x)
def add(bus,x,t,g=1,pan=0):
    i=int(round(t*R)); x=x[:max(0,N-i)]; a=(pan+1)*np.pi/4; bus[0,i:i+len(x)]+=x*g*np.cos(a)*1.414; bus[1,i:i+len(x)]+=x*g*np.sin(a)*1.414
hz=lambda m:440*2**((m-69)/12)
def pluck(m,d=1.6):                      # a soft kalimba: a few partials, each dying at its own speed
    t=np.arange(int(R*d))/R; f=hz(m); x=sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-t*s) for k,a,s in((1,1,3.2),(2,.22,6),(3.01,.12,11),(5.4,.07,26)))
    x[:96]*=np.linspace(0,1,96); return x*np.minimum(1,(d-t)/.1)
def pad(ms,d):
    t=np.arange(int(R*d))/R; x=sum(np.sin(2*np.pi*hz(m)*(1+c)*t+rng.uniform(0,6))*.5 for m in ms for c in(-.0016,.0016)); return x*np.minimum(1,t/.9)*np.minimum(1,(d-t)/.9)
score=np.zeros((2,N)); fx=np.zeros((2,N)); talk=np.zeros((2,N))
# --- score: 100 beats a minute, D major pentatonic, on a grid that puts a downbeat on the finished name (20.8 s)
B=.6; T0=.4; bars=[(62,66,69),(59,62,66),(55,59,62),(57,61,64)]; tune=[0,2,1,2,0,2,1,2]
for n in range(0,34):
    t=T0+n*B; bar=n//4; ch=bars[bar%4]
    if 21<=n<25: continue                # a rest while the app asks and she answers
    add(score,pluck(ch[tune[n%8]]+12),t,.20 if n%4 else .28,(-.35,.3)[n%2])
    if n%4==0: add(score,pluck(ch[0]-12,2.4),t,.34)
    if n>=29: add(score,pluck(ch[tune[(n+3)%8]]+24,1.1),t+B/2,.09,.5)
for b in range(0,9): add(score,pad([m-0 for m in bars[b%4]],3.2),T0+b*4*B-.4,.022)
for i,m in enumerate((50,62,66,69,74,78)): add(score,pluck(m,3.8),20.8+i*.045,.26,(-.3,.3)[i%2])
add(score,pad((50,62,66,69),4.2),20.6,.045)
add(score,pluck(74,2.2),23.3,.16,.2); add(score,pluck(81,2.0),23.45,.1,-.2)
# --- effects
def scratch(d,strokes):                  # pencil: rough noise, one swell per stroke
    t=np.arange(int(R*d))/R; x=band(rng.standard_normal(len(t)),1700,6500); return x*np.abs(np.sin(np.pi*strokes*t/d))**.7*np.minimum(1,(d-t)/.05)*(.75+.25*rng.standard_normal(len(t)//240+1).repeat(240)[:len(t)])
def tap(f=190,d=.12): t=np.arange(int(R*d))/R; return np.sin(2*np.pi*f*t*(1+.5*np.exp(-t*90)))*np.exp(-t*42)+.12*band(rng.standard_normal(len(t)),900,3000)*np.exp(-t*160)
def air(d,lo=300,hi=1500): t=np.linspace(0,1,int(R*d)); return band(rng.standard_normal(len(t)),lo,hi)*np.sin(np.pi*t)**2
for land,d,s in((1.417,.34,6),(2.633,.13,2),(3.867,.14,2),(5.033,.36,7),(7.42,.22,4),(9.883,.3,6),(16.183,.36,7)):
    add(fx,scratch(d,s),LEAD+land-.02,.085,-.2 if land<7 or land>12 else .2); add(fx,tap(),LEAD+land-.004,.10)
for leave in(.82,1.72,2.84,4.45,6.75,9.05,15.4): add(fx,air(.42),LEAD+leave,.035)
add(fx,scratch(.16,1),LEAD+1.95,.07); add(fx,scratch(.4,2),LEAD+11.95,.05,.2)   # striking out, underlining
add(fx,air(.5,200,900),LEAD+7.2,.07,.3); add(fx,tap(110,.2),LEAD+7.44,.16,.2)   # the email lands
add(fx,air(.9,180,1100),19.75,.10); add(fx,tap(92,.3),20.8,.22)                 # the green rises, the name sets
for n in range(11): add(fx,tap(520+18*n,.05),21.1+n*.18,.035)
# --- voices
for f,t,g in(('mohit1',LEAD-.128,1),('question',LEAD+12.67,.9),('mohit2',LEAD+14.48,1)):
    x=voice(f); x=sosfilt(butter(2,70,'high',fs=R,output='sos'),x); x=x/np.sqrt(np.mean(x[np.abs(x)>.02]**2))*.13*g; add(talk,x,t)
room=rng.standard_normal((2,int(R*.9)))*np.exp(-np.arange(int(R*.9))/R*6.5); room/=np.sqrt((room**2).sum(1,keepdims=True))
wet=lambda b,g:b+g*np.stack([fftconvolve(b[c],room[c])[:N] for c in(0,1)])
env=np.sqrt(fftconvolve(talk.mean(0)**2,np.ones(R//5)/(R//5),'same').clip(0)); duck=1-.55*np.clip(env/.05,0,1); duck=fftconvolve(duck,np.ones(R//6)/(R//6),'same'); duck[:R//6]=duck[R//6]; duck[-R//6:]=1
score_=wet(score,.22)*duck; fx_=wet(fx,.10); mix=talk+score_*.5+fx_
fade=np.ones(N); fade[-int(.5*R):]=np.linspace(1,0,int(.5*R))**2; mix*=fade
rms=lambda x,a,b:20*np.log10(np.sqrt(np.mean(x[:,int(a*R):int(b*R)]**2))+1e-9)
print('while he speaks, dB: voice %.1f, music %.1f, effects %.1f'%(rms(talk,.6,9.9),rms(score_*.5,.6,9.9),rms(fx_,.6,9.9)))
wavfile.write('mix.wav',R,mix.T.astype(np.float32))
m=subprocess.run('ffmpeg -hide_banner -i mix.wav -af ebur128=peak=true -f null -',shell=True,capture_output=True,text=True).stderr
I=float(re.findall(r'I:\s+(-?[\d.]+) LUFS',m)[-1]); g=-14.8-I
subprocess.run(['ffmpeg','-v','error','-y','-i','mix.wav','-af',f'volume={g}dB,aresample=192000,alimiter=limit=0.82:attack=3:release=60:level=false,aresample=48000','-c:a','pcm_s24le','sound.wav'],check=True)
m=subprocess.run('ffmpeg -hide_banner -i sound.wav -af ebur128=peak=true -f null -',shell=True,capture_output=True,text=True).stderr
print('gain %.1f'%g,re.findall(r'(?:I|LRA|Peak):\s+-?[\d.]+ \w+',m)[-3:])
