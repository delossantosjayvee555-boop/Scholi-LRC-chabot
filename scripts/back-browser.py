"""Run with the public directory served locally on 8123."""
from playwright.sync_api import sync_playwright, expect
import os

base = 'http://127.0.0.1:8123'
with sync_playwright() as pw:
    browser = getattr(pw, os.getenv('BROWSER','chromium')).launch(executable_path=os.getenv('BROWSER_PATH'))
    for width in [390,1280]:
        page = browser.new_page(viewport={'width':width,'height':840},reduced_motion='reduce',has_touch=width==390)
        page.set_default_timeout(9000)
        back = page.locator('#scholi-back')
        def press(locator):
            locator.tap() if width==390 else locator.click()
        def go(path):
            page.goto(base+path,wait_until='domcontentloaded')
        page.route('**/api/chat/account',lambda route:route.fulfill(json={'email':'tester@example.org','ttl':3600}))
        go('/')
        press(page.locator('#tab-teach'))
        press(page.locator('#pan-teach a[href="/teacher-toolkit.html"]'))
        press(page.locator('a[href="/robotics-lab.html#teacher"]'))
        press(page.locator('nav a[href="#missions"]'))
        press(back)
        expect(page).to_have_url(base+'/robotics-lab.html#teacher')
        press(back)
        expect(page).to_have_url(base+'/teacher-toolkit.html')
        press(back)
        expect(page.locator('#tab-teach')).to_have_attribute('aria-selected','true')
        press(back)
        expect(page.locator('#tab-lib')).to_have_attribute('aria-selected','true')
        print(width,'nested route passed')
        press(page.locator('#pan-lib [data-q="hours"]'))
        expect(page.locator(".chathead #scholi-back")).to_be_visible()
        press(back)
        expect(page.locator("#pan-lib")).to_be_visible()
        for path,attr in [('teacher','data-tab'),('toolkit','data-tab'),('discover','data-tab'),('academic','data-tab'),('research-toolkit','data-tab'),('writing','data-tool'),('reading-list','data-a')]:
            go('/'+path+'.html')
            flag='aria-selected' if attr=='data-tab' else 'aria-pressed'
            choices=page.locator(f'button[{attr}][{flag}]')
            expect(choices.first).to_be_visible()
            press(choices.nth(1))
            press(choices.nth(2))
            press(back)
            expect(choices.nth(1)).to_have_attribute(flag,'true')
            press(back)
            expect(choices.nth(0)).to_have_attribute(flag,'true')
            print(width,path,'passed')
        page.close()
        page=browser.new_page(has_touch=width==390)
        go('/privacy.html')
        press(page.locator('#scholi-back'))
        expect(page).to_have_url(base+'/')
        page.close()
    browser.close()
