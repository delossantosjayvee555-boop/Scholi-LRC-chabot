"""Run from the repository root. All requests use synthetic data."""
import mimetypes
from urllib.parse import urlsplit
from pathlib import Path
from playwright.sync_api import sync_playwright
school=dict(name='Alpha School',slug='alpha',account_kind='institution',modules=['assistant','catalog','resources','research'],license_until='2099-01-01',enabled=True,role='learner')
book=dict(cover_webp='UklGRjgAAABXRUJQVlA4ICwAAABQAwCdASoqADoAPnk8m0okoyKhoqgAkA8JaQAAE/GOHwhFgAD++teAAAAAAA==',title='The Book of Stars',author='Maria Rivera',subject='Astronomy',copies=3,available=2,call_number='520 R52',isbn='9781234567897')
def handler(route):
    req=route.request
    path=urlsplit(req.url).path
    if path=='/school':path='/staff/school.html'
    if path!='/school-platform':
        file=Path('public')/path.lstrip('/')
        if file.is_file():return route.fulfill(path=file,content_type=mimetypes.guess_type(file)[0])
        return route.abort()
    d=req.post_data_json
    if d['action']=='login':
        return route.fulfill(json=dict(ok=True,workspace=dict(schools=[school]),token='fixture'))
    assert req.headers.get('authorization')=='Bearer fixture'
    if d['action']=='logout':return route.fulfill(json=dict(ok=True))
    assert d['school']=='alpha'
    if d['action']=='catalog':
        if d['page']==1:return route.fulfill(json=dict(ok=True,books=[dict(book,title='Next title',cover_webp=None)]))
        return route.fulfill(json=dict(ok=True,books=[book],more=True))
    assert d['action']=='ask'
    assert d['sourceFocus']=='scholar'
    if d['text']=='Search school resources for astronomy':
        return route.fulfill(json=dict(ok=True,answer=dict(reply='Your library recommends these resources.',schoolResources=[dict(title='Stars',url='https://library.example.org/stars')],references=[dict(text='An example reference',url='javascript:alert(1)')])))
    return route.fulfill(json=dict(ok=True,answer=dict(passages=[dict(title='Astronomy',quote='Stars radiate light.')],questions=['How do stars radiate light?'],books=[book],reply='Matching titles')))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width in [360,1280]:
        t=b.new_page(viewport=dict(width=width,height=840))
        t.set_default_timeout(4000)
        t.route('**/*',handler)
        t.goto('https://chat.test/school?school=alpha')
        t.fill('#email','learner@example.org')
        t.fill('#password','demo')
        t.click('#access button')
        t.fill('#query','Astronomy')
        t.click('#search button:first-of-type')
        t.get_by_text('The Book of Stars').wait_for()
        t.wait_for_function('document.querySelector("#results img")?.naturalWidth === 42')
        t.get_by_text('Next page',exact=True).click()
        t.get_by_text('Next title',exact=True).wait_for()
        assert t.locator('.bookInitial').is_visible()
        t.get_by_text('Previous',exact=True).click()
        t.get_by_text('The Book of Stars').wait_for()
        t.check('#scholar')
        t.fill('#query','Is The Book of Stars available?')
        t.click('#ask')
        t.get_by_text('Matching titles').wait_for()
        t.wait_for_function('document.querySelector("#results img")?.naturalWidth === 42')
        t.get_by_text('2 of 3 available').wait_for()
        assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
        t.get_by_text('Read supporting excerpts').click()
        t.get_by_text('Stars radiate light.',exact=False).first.wait_for()
        t.get_by_text('How do stars radiate light?',exact=True).click()
        assert t.input_value('#query')=='How do stars radiate light?'
        assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
        t.fill('#query','Search school resources for astronomy')
        t.click('#ask')
        t.get_by_text('An example reference').wait_for()
        assert t.locator('#results a').count()==1
        assert t.locator('#results a').first.get_attribute('href')=='https://library.example.org/stars'
        assert t.locator('#results article').count()==0
        t.click('#exit')
        assert t.locator('#results').inner_text()==''
        t.fill('#slug','beta')
        t.fill('#password','demo')
        t.click('#access button')
        t.get_by_text('Your account is not enrolled',exact=False).wait_for()
        assert not t.locator('#desk').is_visible()
        t.close()
        print(width,'passed')
    b.close()
