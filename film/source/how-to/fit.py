# Trims each spoken line and, if it is too long for its moment, speeds it up a little (never over 1.2).
import json,subprocess,sys,numpy as np
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
SLOT=dict(a1=4.94,a2=1.72,a3=5.32,a4=3.5,a5=5.05,a6=2.68,a7=5.9,a8=4.78,a9=3.57,a10=2.69,a11=5.4,a12=10.1,a13=4.44,a14=2.99,a15=4.94,a16=5.28,a17=8.96,b1=5.77,b2=7.2,b3=4.2,b4=2.51,b5=6.42,b6=3.77,c1=7.37,c2=4.54,c3=4.4)
def one(a):
    lg,k=a; x=np.frombuffer(Path(f'v-{lg}/{k}.raw').read_bytes(),np.int16).astype(float); n=240; e=np.sqrt(np.add.reduceat(x*x,np.arange(0,len(x)//n*n,n))/n); on=np.where(e>250)[0]; x=x[max(0,on[0]-4)*n:(on[-1]+10)*n]
    L=len(x)/24000; s=max(1,L/(SLOT[k]-.1)); Path(f'v-{lg}/{k}.cut').write_bytes(x.astype(np.int16).tobytes())
    subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar','24000','-ac','1','-i',f'v-{lg}/{k}.cut','-af',f'atempo={min(s,1.2):.4f}','-c:a','pcm_s16le',f'v-{lg}/{k}.wav'],check=True); return lg,k,round(L,2),round(s,2)
if __name__=='__main__':
    with ThreadPoolExecutor(8) as p: R=list(p.map(one,[(l,k) for l in json.load(open('langs.json')) for k in SLOT if Path(f'v-{l}/{k}.raw').exists()]))
    for l in json.load(open('langs.json')): print(l,'sped up:',[(k,L,s) for g,k,L,s in R if g==l and s>1.0])
