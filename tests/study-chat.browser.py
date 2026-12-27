"""Local, intercepted browser checks for Study Chat."""
from pathlib import Path
from urllib.parse import urlsplit
import os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'public'
def serve(route):
    url=urlsplit(route.request.url)
    if url.hostname!='studio.test':return route.abort()
    if url.path=='/api/study':
        calls.append(route.request.post_data_json)
        if len(calls)>1:return route.fulfill(status=503,json={'error':'private diagnostic'})
        return route.fulfill(json={'reply':'Q: Which form of energy do plants use?\nANSWER: Light\nSOURCE: S1'})
    f=root/url.path.lstrip('/')
    return route.fulfill(path=f) if f.is_file() else route.abort()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'))
    for width in (390,1366):
        calls,errors=[],[]
        page=b.new_page(viewport={'width':width,'height':850})
        page.route('**/*',serve)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(5000)
        page.goto('https://studio.test/study-studio.html')
        page.set_input_files('#file',dict(name='private-name.txt',mimeType='text/plain',buffer=b'Photosynthesis is a process that converts sunlight into stored energy in the leaves of plants. Gravity is the force that attracts objects toward Earth. Evaporation occurs when liquid water becomes water vapor.'))
        page.wait_for_selector('#sources li')
        def ask(q):
            page.fill('#q',q)
            page.press('#q','Enter')
            return page.locator('.sc').last
        c=ask('Make 2 identification questions offline')
        c.locator('.sc-questions').wait_for()
        assert not calls
        c.locator('summary').click()
        assert c.locator('details li').count()>0
        with page.expect_download() as download:c.get_by_text('Download',exact=True).click()
        assert 'ANSWER KEY' in download.value.path().read_text()
        assert '—' in ask('Explain question 1').inner_text()
        page.check('#aiAnswers')
        assert 'No readable text' in ask('Create 2 questions from pages 90-92').inner_text()
        assert not calls
        c=ask('Make 1 question')
        c.locator('.sc-questions').wait_for()
        assert '1 written by AI' in c.inner_text(),c.inner_text()
        assert 'private-name' not in str(calls)
        c=ask('Make 2 questions without answers')
        c.locator('.sc-questions').wait_for()
        assert '0 written by AI' in c.inner_text() and not c.locator('details').count()
        assert 'private diagnostic' not in c.inner_text()
        assert len(calls)==2
        assert page.evaluate('document.documentElement.scrollWidth')<=width
        page.click('#clearText')
        assert not page.locator('.sc').count()
        assert not errors,errors
        print(width,'passed')
        page.close()
        # Exercise the large-collection worker with synthetic text.
        page=b.new_page()
        page.route('**/*',serve)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto('https://studio.test/study-studio.html')
        text='\n'.join(f'The organ{i} zeta is a structure that controls function{i} in creature{i}.' for i in range(550))
        page.set_input_files('#file',dict(name='book.txt',mimeType='text/plain',buffer=text.encode()))
        page.wait_for_selector('#sources li')
        c=ask('Make 500 questions offline')
        c.locator('.sc-questions').wait_for(timeout=12000)
        assert c.locator('.sc-questions > li').count()==500
        assert not errors,errors
        assert len(calls)==2
        page.close()
        print('500 local questions passed')
    from reportlab.pdfgen.canvas import Canvas
    from io import BytesIO
    buf=BytesIO()
    pdf=Canvas(buf)
    for n in range(1,3001):
        pdf.drawString(50,690,'Photosynthesis is the process that converts light into energy.' if n==3000 else 'Gravity is the force that attracts objects toward Earth.')
        pdf.showPage()
    pdf.save()
    page=b.new_page()
    calls,errors=[],[]
    page.route('**/*',serve)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('https://studio.test/study-studio.html')
    page.set_input_files('#file',dict(name='pages.pdf',mimeType='application/pdf',buffer=buf.getvalue()))
    page.wait_for_selector('#sources li',timeout=90000)
    assert '3000 of 3000' in page.inner_text('#sources'),page.inner_text('#sources')[:100]
    c=ask('Make 1 identification question from page 3000 offline')
    c.locator('.sc-questions').wait_for(timeout=6000)
    c.locator('summary').click()
    assert 'p. 3000' in c.inner_text() and 'Gravity' not in c.inner_text()
    assert not calls and not errors,errors
    print('3000-page PDF and page-specific generation passed')
