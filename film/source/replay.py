"""Replays the logged real run through the real page, one film frame at a time."""
import sys, json, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
W=Path(__file__).parent; a,b=int(sys.argv[1]),int(sys.argv[2]); STEP=int(sys.argv[3]) if len(sys.argv)>3 else 1
OUT=W/'app'; OUT.mkdir(exist_ok=True); FPS=60; START=-0.6
L=json.load(open(W/'take5/log.json')); t0=next(t for t,d,*r in L if d=='mic' and r[0]>400)
msgs=[((t-t0)/1000,r[0]) for t,d,*r in L if d=='in']
i_ready=next(i for i,(t,m) in enumerate(msgs) if '"state":"ready"' in m); i_talk=next(i for i,(t,m) in enumerate(msgs) if '"type":"talking"' in m)
setup=[m for _,m in msgs[:i_ready+1]]; mid=[m for _,m in msgs[i_ready+1:i_talk+1]]
live=[[t,m] for t,m in msgs[i_talk+1:] if t<18.2]
MOCK='''(()=>{const S=%s;let sock;
window.WebSocket=class extends EventTarget{constructor(u){super();sock=this;this.readyState=0;this.binaryType='blob';setTimeout(()=>{this.readyState=1;this.go('open',new Event('open'))},30)}
 go(n,e){this['on'+n]?.(e);this.dispatchEvent(e)}
 send(d){if(typeof d!=='string')return;const m=JSON.parse(d);const give=x=>setTimeout(()=>x.forEach(__give),50);if(m.type==='form')give(S.setup);if(m.type==='talk')give(S.mid)}
 close(){}};
WebSocket.OPEN=1;WebSocket.CONNECTING=0;
window.__give=t=>{sock.go('message',new MessageEvent('message',{data:t}))};
navigator.mediaDevices.getUserMedia=async()=>new AudioContext().createMediaStreamDestination().stream;
let named=false;let q=S.live.slice();const seen=new Map();
window.__at=T=>{if(T>=13.6&&!named){named=true;const i=document.querySelector('.mail input[name=me]');i.value='Rakesh Sharma';i.dispatchEvent(new Event('input',{bubbles:true}))}while(q.length&&q[0][0]<=T)__give(q.shift()[1]);
 for(const an of document.getAnimations()){if(!seen.has(an)){seen.set(an,T);an.pause()}
  const el=(T-seen.get(an))*1000,end=an.effect.getComputedTiming().endTime;if(el>=end)an.finish();else an.currentTime=el}
 return q.length};
})();'''%json.dumps({'setup':setup,'mid':mid,'live':live}).replace('%','%%').replace('%%','%')
with sync_playwright() as p:
    br=p.chromium.launch(channel='chrome',args=['--autoplay-policy=no-user-gesture-required'])
    c=br.new_context(viewport={'width':1440,'height':900},device_scale_factor=3,bypass_csp=True); g=c.new_page(); g.add_init_script(MOCK)
    g.on('pageerror',lambda e:print('ERR',e))
    g.goto('http://localhost:3011/form'); g.wait_for_timeout(500); g.click('#sample')
    g.wait_for_function("document.querySelectorAll('#blanks > *').length>5",timeout=15000); g.wait_for_timeout(900)
    g.click('#mic'); g.wait_for_function("/Stop/.test(document.querySelector('#mic').textContent)"); g.wait_for_timeout(700); g.mouse.move(1300,700)
    g.evaluate('document.activeElement?.blur()')
    if a==0: json.dump(g.evaluate('''[...document.querySelectorAll('#blanks > *')].map(e=>{const r=e.getBoundingClientRect();return [e.className,e.textContent.slice(0,40),r.x,r.y,r.width,r.height]})'''),open(W/'boxes.json','w'))
    for f in range(0,b):
        T=START+f/FPS; g.evaluate('T=>__at(T)',T)
        if f>=a and (f-a)%STEP==0: g.screenshot(path=OUT/f'{f:05}.jpg',type='jpeg',quality=90,clip={'x':0,'y':0,'width':1128,'height':800})
    if b>1120:
        print(g.evaluate('''[...document.querySelectorAll('.mail input,.mail textarea')].map(e=>{const r=e.getBoundingClientRect();return [e.name,e.value,r.x,r.y,r.width,r.height]})'''))
    br.close()
