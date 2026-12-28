"""Run against the built site with Playwright and Chromium."""
import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('BROWSER_PATH'),args=['--enable-unsafe-swiftshader'])
    for width in [390,1280]:
        t=b.new_page(viewport={'width':width,'height':840},ignore_https_errors=True)
        t.set_default_timeout(12000)
        errors=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        t.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text else None)
        t.goto(os.getenv('SITE','http://localhost:8123')+'/robotics-lab.html')
        t.click('.fieldGuide>summary')
        for grade,title in [('1','Light up'),('3','square'),('6','walls')]:
            t.select_option('#grade',grade)
            expect(t.locator('#projectTitle')).to_contain_text(title)
        assert t.evaluate('document.documentElement.scrollWidth')<=width
        assert t.locator('.routeMap a').count()==7
        t.click('.routeMap a[href="#build"]')
        t.select_option('#template','Land rover')
        expect(t.locator('#checks')).to_contain_text('pass')
        assert not errors,errors
        print(width,'manual passed')
        t.close()
    b.close()
