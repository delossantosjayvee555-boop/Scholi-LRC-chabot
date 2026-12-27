"""Browser regressions. All requests served locally with synthetic data."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from io import BytesIO
from PIL import Image
import os, mimetypes
root=Path(__file__).resolve().parents[1]/'public'
image=BytesIO()
Image.new('RGB',(128,128),'green').save(image,'PNG')
def serve(route):
    u=urlsplit(route.request.url)
    if u.hostname!='school.test': return route.abort()
    if u.path.startswith('/api/'):
        calls.append(u.path)
        if u.path=='/api/chat/account':return route.fulfill(json={'email':'fixture@example.org','ttl':3600})
        if u.path=='/api/vision':
            return route.fulfill(json={'ok':True,'reply':'Sample private text','catalogQuery':'Sample title'})
        if u.path=='/api/academic':
            assert route.request.post_data_json=={'action':'search','query':'plant growth','limit':4}
            return route.fulfill(json={'results':[{'title':'Plant study','url':'https://doi.org/10.1234/plant','apa7':'Example (2025)'},{'title':'Unsafe record','url':'javascript:alert(1)'}]})
        if u.path=='/api/library/discover':
            assert not u.query
            return route.fulfill(json={'items':[dict(title='OpenStax',detail='Books',type='research',url='https://openstax.org/')]})
        return route.fulfill(status=503,json={})
    file=root/u.path.lstrip('/')
    if file.is_file():return route.fulfill(path=file,content_type=mimetypes.guess_type(file)[0])
    return route.abort()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width in (390,1366):
        calls=[]
        pg=browser.new_page(viewport={'width':width,'height':860},service_workers='block')
        pg.route('**/*',serve)
        pg.set_default_timeout(6000)
        pg.goto('https://school.test/discover.html')
        pg.get_by_text('Research sites and librarian picks',exact=True).click()
        pg.fill('#resource-query','openstax')
        pg.press('#resource-query','Enter')
        pg.wait_for_selector('#resource-list a')
        assert pg.locator('#resource-list a').inner_text()=='OpenStax'
        pg.select_option('#resource-type','shelf')
        pg.click('#resource-directory button')
        assert 'No matches' in pg.inner_text('#resource-status')
        assert calls.count('/api/library/discover')==1
        pg.goto('https://school.test/index.html')
        pg.wait_for_selector('html:not(.chat-locked)')
        pg.locator('input[accept="image/jpeg,image/png,image/webp"]').set_input_files(dict(name='sample.png',mimeType='image/png',buffer=image.getvalue()))
        pg.get_by_text('Discard photo',exact=True).click()
        assert not pg.locator('img[alt="The photo you chose"]').count()
        assert '/api/vision' not in calls
        pg.locator('input[accept="image/jpeg,image/png,image/webp"]').set_input_files(dict(name='sample.png',mimeType='image/png',buffer=image.getvalue()))
        pg.get_by_text('Identify this book',exact=False).click()
        pg.get_by_text('Find related research',exact=True).click()
        assert '/api/academic' not in calls
        field=pg.get_by_placeholder('Enter public topic keywords')
        field.fill('student@example.org')
        field.press('Enter')
        assert '/api/academic' not in calls
        field.fill('plant growth')
        field.press('Enter')
        pg.get_by_text('Plant study',exact=True).wait_for()
        assert not pg.get_by_text('Unsafe record').count()
        assert calls.count('/api/academic')==1
        print(width,'passed')
        pg.close()
    browser.close()
