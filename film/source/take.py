import sys, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright
W=Path(__file__).parent; n=sys.argv[1]; out=W/f'take{n}'; out.mkdir(exist_ok=True)
HOOK='''(()=>{const L=window.__log=[];const W=window.WebSocket;
const rec=(dir,d)=>{const t=performance.now();
 if(typeof d==='string')L.push([t,dir,d]);
 else if(d&&(d.byteLength!==undefined)){const b=d.buffer?d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength):d.slice(0);
  if(dir==='out'){const a=new Int16Array(b.slice(0,b.byteLength&~1));let s=0;for(const v of a)s+=v*v;L.push([t,'mic',Math.sqrt(s/a.length)|0,a.length])}
  else L.push([t,'in-bin',btoa(String.fromCharCode(...new Uint8Array(b)))])}
 else L.push([t,dir,'?'+Object.prototype.toString.call(d)])};
window.WebSocket=class extends W{constructor(...a){super(...a);L.push([performance.now(),'open',a[0]]);this.addEventListener('message',e=>rec('in',e.data))}send(d){rec('out',d);super.send(d)}}})();'''
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',f'--use-file-for-fake-audio-capture={W}/voice/mic.wav%noloop'])
    c=b.new_context(viewport={'width':1440,'height':900},permissions=['microphone']); g=c.new_page(); g.add_init_script(HOOK)
    g.on('console',lambda m:print('console',m.text)) ; g.on('pageerror',lambda e:print('ERR',e))
    g.goto('http://localhost:3011/form'); g.wait_for_timeout(800); g.screenshot(path=out/'0.png')
    t=time.time(); g.click('#sample'); 
    for i in range(60):
        g.wait_for_timeout(500)
        if g.evaluate("document.querySelector('#form-thinking').children.length===0 && document.querySelector('[data-step=page]').hidden===false && __log.some(x=>x[1]==='in'&&/blanks|names|labels/.test(x[2]))"): break
    print('form read',round(time.time()-t,1)); g.wait_for_timeout(1500); g.screenshot(path=out/'1.png')
    g.click('#mic'); t=time.time()
    for i in range(12):
        g.wait_for_timeout(1500); g.screenshot(path=out/f's{i:02}.png')
    json.dump(g.evaluate('__log'),open(out/'log.json','w'),ensure_ascii=False)
    b.close()
