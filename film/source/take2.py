import sys, json, time, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
W=Path(__file__).parent; n,v=sys.argv[1:3]; out=W/f'take{n}'; out.mkdir(exist_ok=True)
src=(W/'take.py').read_text(); HOOK=src.split("HOOK='''")[1].split("'''")[0]
MIC='''(()=>{let ctx,dest;navigator.mediaDevices.getUserMedia=async()=>{ctx=new AudioContext({sampleRate:48000});dest=ctx.createMediaStreamDestination();
 const z=ctx.createConstantSource();z.offset.value=0;z.connect(dest);z.start();return dest.stream};
window.__play=async b64=>{const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)).buffer;const a=await ctx.decodeAudioData(b);const s=ctx.createBufferSource();s.buffer=a;s.connect(dest);
 __log.push([performance.now(),'play',a.duration]);const end=new Promise(r=>s.onended=r);s.start();await end;__log.push([performance.now(),'played'])}})();'''
b64=lambda k:base64.b64encode((W/f'voice/{v}{k}.wav').read_bytes()).decode()
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--autoplay-policy=no-user-gesture-required'])
    c=b.new_context(viewport={'width':1440,'height':900},bypass_csp=True); g=c.new_page(); g.add_init_script(HOOK+MIC)
    g.on('pageerror',lambda e:print('ERR',e))
    g.goto('http://localhost:3011/form'); g.wait_for_timeout(500); g.click('#sample')
    g.wait_for_function("__log.some(x=>x[1]==='in'&&x[2].includes('\"state\":\"ready\"'))",timeout=25000); g.wait_for_timeout(700)
    g.click('#mic'); g.wait_for_function("__log.some(x=>x[1]==='in'&&x[2].includes('\"talking\"'))"); g.wait_for_timeout(500)
    g.evaluate('b=>__play(b)',b64(1))
    try:
        g.wait_for_function("__log.some(x=>x[1]==='in'&&x[2].includes('\"asked\"'))",timeout=7000)
        g.wait_for_timeout(1700); g.evaluate('b=>__play(b)',b64(2))
    except Exception as e: print('no question')
    g.wait_for_timeout(4500); g.screenshot(path=out/'end.png')
    json.dump(g.evaluate('__log'),open(out/'log.json','w'),ensure_ascii=False); b.close()
