"""Run after npm run build with Playwright, Pillow and ReportLab."""
from pathlib import Path
from io import BytesIO
import os
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

public = Path(__file__).resolve().parents[1] / 'public'
def route(r):
    path = r.request.url.split('?')[0]
    if not path.startswith('https://studio.test/'):
        return r.abort()
    f = public / path.split('studio.test/')[1]
    if not f.is_file():
        return r.fulfill(status=404, body='')
    r.fulfill(path=str(f), content_type='text/javascript' if f.suffix in ['.js','.mjs'] else None)

def mixed():
    buf = BytesIO()
    pdf = Canvas(buf)
    pdf.drawString(60,700,'Plants use light energy to produce food during photosynthesis.')
    pdf.showPage()
    image = Image.new('RGB',(1100,220),'white')
    ImageDraw.Draw(image).text((40,60),'The library opens every Monday.',font=ImageFont.truetype('DejaVuSans.ttf',54),fill='black')
    pdf.drawImage(ImageReader(image),40,500,width=520,height=104)
    pdf.save()
    return dict(name='Study guide.pdf',mimeType='application/pdf',buffer=buf.getvalue())

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    page = b.new_page(viewport={'width':1366,'height':900})
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',route)
    page.goto('https://studio.test/study-studio.html')
    page.set_input_files('#file',mixed())
    page.wait_for_function("document.querySelector('#status').textContent.includes('added') || document.querySelector('#status').textContent.includes('—')")
    print(page.inner_text('#status'),page.inner_text('#sources'))
    assert '2 of 2 pages read' in page.inner_text('#sources')
    page.click('#sources summary')
    page.select_option('#sources select','1')
    assert 'Monday' in page.inner_text('.extracted')
    assert page.locator('#tools button').count()==23
    page.fill('#toolSearch','quiz')
    assert page.locator('#tools button:visible').count()==1
    page.click('#tools button:visible')
    page.fill('#toolSearch','export')
    page.click('#tools button:visible')
    with page.expect_download() as download:
        page.get_by_role('button',name='JSON',exact=True).click()
    assert download.value.suggested_filename=='study-studio.json'
    page.click('#wipe')
    assert not page.locator('#sources li').count()
    page.uncheck('#ocr')
    page.set_input_files('#file',mixed())
    page.wait_for_selector('#sources li')
    assert 'No text on pages 2' in page.inner_text('#sources')
    page.set_input_files('#file',dict(name='bad.pdf',mimeType='application/pdf',buffer=b'invalid'))
    page.wait_for_function("document.querySelector('#status').textContent.includes('Could not open')")
    assert page.locator('#sources li').count()==1
    page.goto('https://studio.test/documents.html')
    page.check('#doc-ocr')
    page.set_input_files('#doc-file',mixed())
    page.wait_for_function("document.querySelector('#doc-status').textContent.includes('2 of 2 pages read')")
    page.fill('#doc-query','Monday')
    page.click('#doc-search')
    assert 'Page 2 (OCR)' in page.inner_text('#doc-result')
    assert not errors,errors
    print('Studio PDF checks passed')
