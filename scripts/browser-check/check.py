"""Real-browser check: phone + desktop, chat round-trips, horizontal overflow, touch-target size, axe WCAG 2.x scan.
Run: cd scripts/browser-check && npm i axe-core && pip install playwright && playwright install chromium
     node server.mjs &   then   python3 check.py
"""
import json
from playwright.sync_api import sync_playwright
import os
axe=open(os.path.join(os.path.dirname(__file__),'node_modules/axe-core/axe.min.js')).read()
Q=['What can you do?','solve 3x+5=20','What is the weather today?','What causes weather?']
out={}
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,vp,mobile in [('phone',{'width':375,'height':667},True),('desktop',{'width':1366,'height':768},False)]:
        ctx=b.new_context(viewport=vp,is_mobile=mobile,has_touch=mobile)
        pg=ctx.new_page(); errs=[]
        pg.on('console',lambda m,e=errs: e.append(m.text[:120]) if m.type=='error' else None)
        pg.on('pageerror',lambda e,x=errs: x.append('PAGEERROR '+str(e)[:120]))
        pg.goto('http://localhost:8787/',wait_until='load',timeout=30000); pg.wait_for_timeout(800)
        r={'overflow_before':pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")}
        for q in Q:
            n=pg.locator('#log .row.bot').count()
            pg.fill('#q',q); pg.click('#send')
            try: pg.wait_for_function("n=>document.querySelectorAll('#log .row.bot').length>n",arg=n,timeout=15000)
            except Exception as e: r.setdefault('no_reply',[]).append(q)
            pg.wait_for_timeout(300)
        r['bot_rows']=pg.locator('#log .row.bot').count()
        last=pg.locator('#log .row.bot').last.inner_text()[:140].replace('\n',' | ')
        r['last_reply']=last
        r['overflow_after']=pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
        r['bubble_overflow']=pg.evaluate("[...document.querySelectorAll('#log .bub')].filter(e=>e.scrollWidth>e.clientWidth+1).length")
        small=pg.evaluate("[...document.querySelectorAll('button,a,input,select,textarea,[role=button]')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&(b.width<24||b.height<24)}).length")
        r['targets_under_24px']=small
        pg.add_script_tag(content=axe)
        a=pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','best-practice']}).then(r=>r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,help:v.help})))")
        r['axe']=a; r['console_errors']=errs[:5]
        # keyboard: can Tab reach the send button and is focus visible
        pg.keyboard.press('Tab');
        out[name]=r
        pg.screenshot(path=f'/tmp/scholi-{name}.png')
        ctx.close()
    b.close()
print(json.dumps(out,indent=1))
