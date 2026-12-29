"""Uses the real app the way a person would, live, and saves every frame, move and sound with its time. act.py <a|b|c>"""
import sys, json, time, base64, math, random, threading, queue, shutil, re, wave
from pathlib import Path
from playwright.sync_api import sync_playwright
W=Path(__file__).parent; S=sys.argv[1]; OUT=W/f'scene-{S}'; shutil.rmtree(OUT,ignore_errors=True); (OUT/'f').mkdir(parents=True); U='http://localhost:3011/'; random.seed(4); import os; FAST=bool(os.environ.get('FAST'))
HOOK=(W/'../take.py').read_text().split("HOOK='''")[1].split("'''")[0]; MIC=(W/'../take2.py').read_text().split("MIC='''")[1].split("'''")[0]
E=[]; now=time.time; ev=lambda *a:E.append([now(),*a])
def dur(k):
    w=wave.open(str(W/f'v/{k}.wav')); return w.getnframes()/w.getframerate()
frames=[]; Q=queue.Queue()
def saver():
    while (x:=Q.get()) is not None: (OUT/'f'/f'{x[0]:05}.jpg').write_bytes(base64.b64decode(x[1]))
th=threading.Thread(target=saver,daemon=True); th.start()
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--autoplay-policy=no-user-gesture-required'])
    c=b.new_context(viewport={'width':1440,'height':720},device_scale_factor=2,bypass_csp=True,accept_downloads=True); c.add_init_script(HOOK+MIC); g=c.new_page()
    c.route(re.compile('google.com/(mail|calendar)|mail.google|calendar.google'),lambda r:r.fulfill(body='',content_type='text/html')); c.on('page',lambda q:q.close() if q!=g else None)
    g.on('pageerror',lambda e:print('ERR',e)); g.on('download',lambda d:d.save_as(OUT/'filled.pdf'))
    s=c.new_cdp_session(g)
    def fr(e): i=len(frames); frames.append(e['metadata']['timestamp']); Q.put((i,e['data'])); s.send('Page.screencastFrameAck',{'sessionId':e['sessionId']})
    s.on('Page.screencastFrame',fr)
    pos=[930.,470.]
    wait=lambda t:g.wait_for_timeout(max(0,t)*1000)
    def until(t): wait(t-now())
    def say(k,hold=True,gap=.28):
        ev('say',k); end=now()+(dur(k)+gap if not FAST else .9)
        if hold: until(end)
        return end
    def cam(x,y,z): ev('cam',x,y,z)
    def move(x,y,slow=1.,steady=False):
        """One reach of a hand: fast away, slow in, on a slight arc, with a small settle at the end."""
        x0,y0=pos; d=math.hypot(x-x0,y-y0)
        if d<2: return
        T=(.30+.17*math.log2(1+d/60))*slow; bow=0 if steady else random.uniform(-.07,.07)*d; t0=now()
        while (q:=(now()-t0)/T)<1:
            e=q*q*q*(10+q*(6*q-15)); n=bow*math.sin(math.pi*e); a=x0+(x-x0)*e-(y-y0)/d*n; o=y0+(y-y0)*e+(x-x0)/d*n
            g.mouse.move(a,o); ev('cur',a,o); g.wait_for_timeout(6)
        g.mouse.move(x,y); pos[:]=[x,y]; ev('cur',x,y)
    def box(sel):
        q=(g.locator(sel).first if isinstance(sel,str) else sel).bounding_box(); return q
    def at(sel,fx=.5,fy=.55): q=box(sel); return q['x']+q['width']*fx,q['y']+q['height']*fy
    def press(): wait(.10); ev('down'); g.mouse.down(); wait(.09); g.mouse.up(); ev('up')
    def click(sel,fx=.5,fy=.55,slow=1.): move(*at(sel,fx,fy),slow); press()
    def keys(t,pace=.085):
        for ch in t: ev('key'); g.keyboard.type(ch); wait(pace*random.uniform(.6,1.5))
    def wheel(dy):
        for i in range(24): g.mouse.wheel(0,dy*(math.sin(math.pi*(i+.5)/24))*math.pi/48); wait(.016)
        wait(.15)
    def mic(k):
        ev('user',k); g.evaluate('b=>{__play(b)}',base64.b64encode((W/f'v/{k}.wav').read_bytes()).decode()); return now()+dur(k)
    asks=lambda:g.evaluate("__log.filter(x=>x[1]==='in'&&/\"type\":\"asked\"/.test(x[2])).length")
    asktext=lambda:g.evaluate("(__log.filter(x=>x[1]==='in'&&/\"type\":\"ask\"/.test(x[2])).at(-1)||[])[2]||''")
    def talk():
        click('#mic'); g.wait_for_function("__log.some(x=>x[1]==='in'&&x[2].includes('\"talking\"'))"); wait(.45)
    def start(url):
        g.goto(url); g.wait_for_timeout(700); g.mouse.move(*pos); ev('cur',*pos); s.send('Page.startScreencast',{'format':'jpeg','quality':92,'maxWidth':2880,'maxHeight':1440,'everyNthFrame':1}); wait(.3); ev('start')

    fail=None
    try:
        if S=='a':
            start(U); cam(720,360,1); wait(.4); say('a1',gap=.35); say('a2')
            cam(420,430,1.3); t=say('a3',False); wait(1.7); move(*at('text=Fill a form >> nth=0')); until(t-.45); press(); g.wait_for_selector('#photo-problem',state='attached'); ev('nav')
            cam(720,250,1.5); wait(.7); t=say('a4',False); wait(.9); move(*at('label.button:has(#photo)')); until(t-.35)
            with g.expect_file_chooser() as fc: press()
            fc.value.set_files(W/'form-photo.jpg'); g.wait_for_selector('.corner'); cam(575,340,1.36); wait(.55)
            t=say('a5',False); r=box('#stage')
            for (x,y),dot in zip([(262,236),(1530,318),(1462,2150),(150,2052)],g.query_selector_all('.corner')):
                q=dot.bounding_box(); move(q['x']+q['width']/2,q['y']+q['height']/2,.85); wait(.07); ev('down'); g.mouse.down(); move(r['x']+x/1800*r['width'],r['y']+y/2400*r['height'],1.0,True); wait(.08); g.mouse.up(); ev('up')
            until(t); t=say('a6',False); wait(.35); move(*at('#flatten')); until(t-.45); press(); cam(720,360,1); wait(.5)
            t=say('a7',False); wait(1); move(620,300); g.wait_for_function("!document.querySelector('#form-thinking').children.length",timeout=40000); ev('read'); until(t)
            cam(560,430,1.22); say('a8'); t=say('a9',False); move(*at('#mic')); until(t-.1); talk(); cam(440,212,1.75)
            n=0; t=mic('p1'); wait(.5); move(790,470,1.6); until(t-9.68+6.95); cam(861,290,1.6); until(t)
            seen=[json.loads(x)['papers'].get('form',{}).get('blanks',{}).get('1',{}).get('value','') for x in g.evaluate("__log.filter(x=>x[1]==='in'&&x[2].startsWith('{\"type\":\"desk\"')).map(x=>x[2])")]
            full=[i for i,v in enumerate(seen) if v=='Aarav Sharma']; assert full and '' not in seen[full[0]:],'name vanished'
            for key,k in (('4','p2'),('5','p3'),('6','p4')):
                n+=1; g.wait_for_function('n=>__log.filter(x=>x[1]==="in"&&/"type":"asked"/.test(x[2])).length>=n',arg=n,timeout=15000); q=asktext(); print('asked',q[:120])
                cam(440,212 if n<3 else 360,1.75 if n<3 else 1.62); assert f'"n":{key},' in q,q; wait(1.95); t=mic(k); until(t)
            wait(.25); t=say('a10',False); move(*at('#mic')); cam(480,480,1.5); until(t-.5); press(); cam(720,360,1); wait(1.6); move(830,560)
            say('a11'); cam(430,400,1.42); t=say('a12',False); wait(1.6)
            for i in range(6):
                if g.inner_text('#form-ok')!='Check answers': break
                click('#form-ok',slow=.9); g.wait_for_selector('#editor',state='visible'); wait(.55); move(*at('#editor-done'),.9); wait(.12); press(); wait(.35)
            until(t); print('left',g.inner_text('#form-ok'))
            t=say('a13',False); aad=g.locator('#blanks > [aria-label^=Aadhaar]'); 
            if box(aad)['y']>470 or box(aad)['y']<120: move(420,360); wheel(box(aad)['y']-330)
            click(aad,.7); g.wait_for_selector('#editor',state='visible'); wait(.3); keys('123456789012'); wait(.2); click('#editor-done'); until(t)
            t=say('a14',False); move(*at('#form-ok')); until(t-.55); press(); wait(.9)
            if g.inner_text('#form-ok')=='Make it anyway' and g.is_visible('#form-ok'): ev('anyway'); press(); wait(.8)
            ev('pdf'); say('a15',gap=1.3); ev('pdfend'); cam(720,360,1); wait(.4)
            if g.is_visible('#details-no'): click('#details-no'); wait(.3)
            cam(870,308,1.55); t=say('a16',False); wait(.8); click('.mail input[name=address]'); keys('priya@anandpur.example',.06); click('.mail input[name=me]'); keys('Rakesh Sharma',.07); until(t+.2)
            t=say('a17',False); move(*at('.mail .foot button, .mail .foot a')); wait(1.4); press(); until(t+.5); ev('end')
        if S=='b':
            start(U); cam(720,360,1); t=say('b1',False); wait(1.2); cam(420,430,1.3); click('text=Letters >> nth=0'); g.wait_for_selector('#pick-got'); ev('nav'); cam(720,300,1); wait(.8); until(t-1.0); click('#pick-got'); wait(.3)
            cam(720,260,1.4); t=say('b2',False); wait(.6); move(*at('#letter-sample')); until(t-.4); press(); cam(400,330,1.4); g.wait_for_function("!document.querySelector('#letter-thinking').children.length",timeout=40000); ev('read'); wait(.4)
            cam(380,290,1.6); t=say('b3',False); wait(.7); move(560,215); wait(.9); move(400,275); until(t+.3); cam(720,360,1); t=say('b4',False); move(*at('#mic')); until(t-.1); talk(); cam(970,300,1.5)
            t=mic('m1'); wait(.8); move(690,560,1.6); until(t); g.wait_for_function("document.querySelector('.mail textarea')?.value.includes('Meera')",timeout=20000); wait(1.2); say('b5')
            d=box('.card.event')
            if d['y']+d['height']>640: move(1000,500); wheel(d['y']+d['height']-630)
            cam(970,420,1.5); t=say('b6',False); move(*at('.card.event .foot button, .card.event .foot a')); until(t+.7); ev('end')
        if S=='c':
            start(U+'email'); cam(720,360,1); t=say('c1',False); wait(1.0); cam(1130,190,1.75); click('#language'); wait(.25); g.select_option('#language','ta-IN'); wait(.5); until(t); cam(720,360,1); move(*at('#mic')); wait(.1); talk(); cam(500,315,1.42)
            t=mic('t1'); wait(.8); move(1180,560,1.6); until(t); g.wait_for_function("document.querySelector('.mail textarea')?.value.length>40",timeout=20000); wait(2.2); say('c2',gap=1.2); ev('end')
    except Exception as e: fail=e; print('FAILED',repr(e)[:300])
    wait(.4); s.send('Page.stopScreencast'); g.screenshot(path=OUT/'end.png'); L=g.evaluate('({o:performance.timeOrigin,l:__log})'); print(g.inner_text('#cards')[:400]); print([x.get('value') if isinstance(x,dict) else x for x in g.eval_on_selector_all('.mail input,.mail textarea','e=>e.map(x=>x.value)')])
    ev('end') if fail else None; json.dump({'events':E,'frames':frames,'log':[[(L['o']+t)/1000,*r] for t,*r in L['l']]},open(OUT/'take.json','w'),ensure_ascii=False); b.close()
Q.put(None); th.join(); a=next(t for t,k,*_ in E if k=='start'); print(S,'length',round(E[-1][0]-a,1),'frames',len(frames)); print([(round(t-a,1),*r) for t,*r in E if r[0] in('say','user','read','pdf','nav','anyway','end')])
