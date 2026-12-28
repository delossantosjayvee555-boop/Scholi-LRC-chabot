"""Serve public on localhost:8123 and run with Python Playwright."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('BROWSER_PATH'), args=['--enable-unsafe-swiftshader'])
    for width in (390, 1280):
        page = browser.new_page(viewport={'width':width,'height':840}, has_touch=width==390,
                                reduced_motion='reduce' if width==390 else 'no-preference')
        page.set_default_timeout(15000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto('http://127.0.0.1:8123/robotics-lab.html#build')
        expect(page.locator('#checks')).to_contain_text('pass')
        def press(selector):
            page.tap(selector) if width==390 else page.click(selector)
        def parts():
            return page.evaluate("JSON.parse(localStorage['rlab-design']).parts")
        press('#frontBot')
        press('#spinBot')
        if width==390:
            expect(page.locator('#bearing')).to_have_text('45°')
            for _ in range(7):
                press('#rightTurn')
        else:
            expect(page.locator('#spinBot')).to_have_text('Pause spin')
            expect(page.locator('#spinBot')).to_have_text('Showcase 360°',timeout=16000)
        expect(page.locator('#bearing')).to_have_text('0°')
        names = page.locator('#template option').all_text_contents()[1:-1]
        assert len(names)==13
        for name in names if width==1280 else ['Robot pet']:
            page.select_option('#template',name)
            target = parts()
            press('#guide')
            assert not parts()
            if name=='Robot pet':
                press('#place')
                press('#undo')
                assert not parts()
                press('#redo')
                assert len(parts())==1
            for _ in target:
                if not page.is_visible('#place'):
                    break
                page.evaluate("document.querySelector('#place').click()")
            assert target==parts(), name
            expect(page.locator('#buildHint')).to_contain_text('complete')
            press('#finish')
            assert page.evaluate('document.documentElement.scrollWidth')<=width
            print(width,name,'passed')
        page.select_option('#template','Free invention')
        assert not parts()
        press('#palette button:first-child')
        assert len(parts())==1
        assert not errors,errors
        page.close()
    browser.close()
