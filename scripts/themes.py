"""Axe WCAG scan in lite, scenic-day and scenic-night themes on phone and desktop. Run node server.mjs first."""
import json
from playwright.sync_api import sync_playwright
import os
axe=open(os.path.join(os.path.dirname(__file__),'node_modules/axe-core/axe.min.js')).read()
MODES={'lite (default)':"c.remove('nx-scenic','nx-night','nx-day')",'scenic day':"c.remove('nx-night');c.add('nx-scenic','nx-day')",'scenic night':"c.remove('nx-day');c.add('nx-scenic','nx-night')"}
with sync_playwright() as p:
    b=p.chromium.launch()
    for vpn,vp,mob in [('desktop',{'width':1366,'height':768},False),('phone',{'width':375,'height':667},True)]:
        pg=b.new_context(viewport=vp,is_mobile=mob,has_touch=mob).new_page(); pg.goto('http://localhost:8787/',wait_until='load'); pg.wait_for_timeout(700)
        for q in ['What can you do?','Why is the sky blue?']:
            n=pg.locator('#log .row.bot').count(); pg.fill('#q',q); pg.click('#send'); pg.wait_for_function("n=>document.querySelectorAll('#log .row.bot').length>n",arg=n); pg.wait_for_timeout(300)
        pg.add_script_tag(content=axe)
        for name,js in MODES.items():
            pg.evaluate("(()=>{const c=document.documentElement.classList;"+js+"})()"); pg.wait_for_timeout(2500)
            v=pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']}).then(r=>r.violations.map(v=>({id:v.id,n:v.nodes.length,ex:v.nodes[0].html.slice(0,90)})))")
            print(vpn,'|',name,'|',json.dumps(v) if v else 'no violations')
    b.close()
