"""shoot.py still T,T,.. out.png | shoot.py movie first last out.mp4"""
import sys, subprocess, io
from playwright.sync_api import sync_playwright
mode=sys.argv[1]
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome'); g=b.new_page(viewport={'width':1920,'height':1080}); g.on('pageerror',lambda e:print('ERR',e)); g.on('console',lambda m:print(m.text) if m.type=='error' else None)
    g.goto('http://127.0.0.1:8124/film2.html?lang='+__import__('os').environ.get('LG','')); g.evaluate('ready')
    if mode=='still':
        import cv2, numpy as np
        ims=[]
        for F in map(float,sys.argv[2].split(',')):
            g.evaluate('F=>render(F)',F); im=cv2.imdecode(np.frombuffer(g.screenshot(type='png'),np.uint8),1); cv2.putText(im,f'{F:.2f}',(1760,60),0,1.4,(0,140,255),3); ims.append(im)
        n=int(sys.argv[4]) if len(sys.argv)>4 else 3
        w=1920//n if n>1 else 1920; ims=[cv2.resize(i,(w,w*9//16),interpolation=cv2.INTER_AREA) for i in ims]
        while len(ims)%n: ims.append(ims[0]*0)
        cv2.imwrite(sys.argv[3],np.vstack([np.hstack(ims[i:i+n]) for i in range(0,len(ims),n)]))
    else:
        a,z=int(sys.argv[2]),int(sys.argv[3])
        ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','image2pipe','-c:v','mjpeg','-r','60','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd,format=yuv420p','-c:v','libx264','-preset','medium','-crf','15','-g','60','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-threads','2',sys.argv[4]],stdin=subprocess.PIPE)
        for f in range(a,z): g.evaluate('F=>render(F)',f/60); ff.stdin.write(g.screenshot(type='jpeg',quality=97))
        ff.stdin.close(); ff.wait()
    b.close()
