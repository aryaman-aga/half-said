"""strip.py <language or clean>: draws the caption strip, puts it under the finished picture and adds the ending in that language."""
import sys,subprocess,json,math,os
from playwright.sync_api import sync_playwright
who=sys.argv[1]; LG='' if who=='clean' else who; OUT='-'+LG if LG else ''; c=json.load(open(f'cut{OUT}.json')); E=math.ceil(c['end']*60); N=round(c['length']*60); os.makedirs('lang',exist_ok=True)
TAG='-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv'.split(); X=['-c:v','libx264','-preset','fast','-g','60','-threads','3']
SC='scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd,format=yuv420p'
J=['ffmpeg','-v','error','-y','-f','image2pipe','-c:v','mjpeg','-r','60','-i','-']
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome'); g=b.new_page(viewport={'width':1920,'height':1080}); g.on('pageerror',lambda e:print('ERR',e)); g.goto(f'http://127.0.0.1:8124/film2.html?lang={LG}'); g.evaluate('ready')
    f=subprocess.Popen(J+['-i',sys.argv[2],'-filter_complex',f'[0:v]{SC}[s];[1:v]trim=end_frame={E},crop=1920:960:0:0,setpts=PTS-STARTPTS[t];[t][s]vstack=shortest=1[v]','-map','[v]',*X,'-crf','17',*TAG,f'lang/{who}-1.mp4'],stdin=subprocess.PIPE); shot=None; n=0
    for i in range(E):
        if g.evaluate('([F,c])=>strip(F,c)',[i/60,who=='clean']) or shot is None: shot=g.screenshot(type='jpeg',quality=97,clip=dict(x=0,y=960,width=1920,height=120)); n+=1
        f.stdin.write(shot)
    f.stdin.close(); f.wait()
    f=subprocess.Popen(J+['-vf',SC,*X,'-crf','17',*TAG,f'lang/{who}-2.mp4'],stdin=subprocess.PIPE)
    for i in range(E,N): g.evaluate('F=>render(F)',i/60); f.stdin.write(g.screenshot(type='jpeg',quality=97))
    f.stdin.close(); f.wait(); b.close()
open(f'lang/{who}.txt','w').write(f"file '{who}-1.mp4'\nfile '{who}-2.mp4'\n")
subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',f'lang/{who}.txt','-i',f'sound{OUT}.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',f'lang/{who}.mp4'],check=True)
print(who,'drawn',n,'of',E,'| frames',N)
