"""Exercise the anatomy dialog on the local school site with a synthetic account."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('BROWSER_PATH'))
    for width in [390,1280,320]:
        t=browser.new_page(viewport={'width':width,'height':840},has_touch=width<500,
                           reduced_motion='reduce' if width<500 else 'no-preference',ignore_https_errors=True)
        errors=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        t.set_default_timeout(10000)
        if os.getenv('SITE'):
            # Test the public viewer module without a school account or any student data.
            t.goto(os.environ['SITE']+'/privacy.html',wait_until='domcontentloaded')
            t.evaluate("async()=>{const m=await import('/anatomy/lab.mjs');void m.launch('breathing','diaphragm')}")
        else:
            t.route('**/api/chat/account',lambda r:r.fulfill(json={'email':'tester@example.org','ttl':3600}))
            t.goto('http://127.0.0.1:8123/#anatomy',wait_until='domcontentloaded')
        lab=t.locator('dialog[aria-labelledby="title"]')
        find=lab.locator
        def click(css):
            find(css).tap() if width<500 else find(css).click()
        expect(find('#tag')).to_have_text('Diaphragm')
        for css in ['header','.toolbar']:
            r=find(css).bounding_box()
            assert r['x']>=0 and r['width']+r['x']<=width+1,(css,r)
        assert find('nav').evaluate('(n)=>n.scrollWidth<=n.clientWidth')
        click('#orbit')
        if width<500:
            expect(find('#angle')).to_contain_text('45°')
        else:
            expect(find('#orbit')).to_have_text('Stop')
            click('#orbit')
        click('#manualButton')
        click('#hearManual')
        expect(find('.intro li.current')).to_have_count(1)
        click('#hearManual')
        expect(find('#directory details')).to_have_count(5)
        expect(find('#matches')).to_contain_text('39 matching')
        find('#lookup').fill('windpipe')
        expect(find('#directory button').filter(has_text='Trachea')).to_have_count(1)
        find('#lookup').fill('')
        find('#detail').select_option('low')
        click('#outline')
        find('#level').select_option(index=1)
        find('#answers button').filter(has_text='Diaphragm').click()
        click('#seeAnswer')
        expect(find('#manual')).to_be_hidden()
        expect(find('canvas')).to_have_attribute('data-detail','low')
        for name in ['skeleton','circulation','digestion','urinary','breathing']:
            click('nav button[data-id="'+name+'"]')
            expect(find('#play')).to_be_enabled()
            click('#play')
            click('#play')
            click('#manualButton')
            expect(find('#topic')).to_contain_text('Grades 3–4')
            click('#returnLab')
        click('#close')
        expect(lab).to_have_count(0)
        assert not errors,errors
        print(width,'passed')
        t.close()
    browser.close()
