"""Chromium integration checks using local assets and mocked public research indexes."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import os
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / 'public'
origin = 'https://study.test/'
requests = []

def route(r):
    url = r.request.url
    if not url.startswith(origin) or '/api/' in url:
        requests.append((url, r.request.post_data))
        return r.fulfill(json={'message': {'items': []}, 'results': [], 'docs': []})
    file = root / url.split('?')[0][len(origin):]
    if not file.is_file():
        return r.fulfill(status=404, body='')
    r.fulfill(path=str(file), content_type='text/javascript' if file.suffix in ['.mjs','.js'] else None)

buf = BytesIO()
with ZipFile(buf,'w',ZIP_DEFLATED) as doc:
    doc.writestr('word/document.xml','''<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
    <w:p><w:r><w:t>Sunlight increases plant growth in the privatecanary garden.</w:t></w:r></w:p>
    <w:p><w:r><w:t>The results showed faster growth in </w:t></w:r><w:r><w:t>summer.</w:t></w:r></w:p>
    </w:body></w:document>''')
    doc.writestr('word/_rels/document.xml.rels','<Relationship Target="https://unused.invalid"/>')
source = dict(name='privatecanary.docx',mimeType='application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer=buf.getvalue())
other = dict(name='second.txt',mimeType='text/plain',buffer=b'Plant growth requires light and water throughout the summer.')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    context=browser.new_context()
    context.route('**/*',route)
    errors=[]
    def open_page(name):
        page=context.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(8000)
        page.goto(origin+name+'.html')
        return page
    def ask(page,text):
        page.fill('#q',text)
        page.press('#q','Enter')
    p=open_page('documents')
    p.set_input_files('#doc-file',source)
    expect(p.locator('#doc-status')).to_contain_text('Loaded')
    p.fill('#doc-query','findings')
    p.click('#doc-search')
    expect(p.locator('#doc-result')).to_contain_text('faster growth in summer')
    p.click('#clear-doc')
    expect(p.locator('#doc-result')).to_be_empty()
    p=open_page('study-studio')
    p.set_input_files('#file',[source,other])
    expect(p.locator('#sources li')).to_have_count(2)
    ask(p,'plant growth')
    expect(p.locator('#chat')).to_contain_text('privatecanary')
    assert not p.locator('#chat button:has-text("Explain with AI")').count()
    isolated=open_page('study-studio')
    ask(isolated,'growth')
    expect(isolated.locator('#chat')).to_contain_text('Add a source')
    isolated.close()
    def tool(name):
        p.locator('#tools button').filter(has_text='⚖️' if name=='Compare' else name).first.click()
        return p.locator('#chat article').last
    expect(tool('Compare')).to_contain_text('2 sources')
    expect(tool('Smart Study Notes')).to_contain_text('Findings')
    expect(tool('Mind map')).to_contain_text('→ increases →')
    expect(tool('Flashcards')).to_contain_text('second.txt')
    quiz=tool('Quiz')
    quiz.locator('button').first.click()
    expect(quiz.locator('[role=status]').first).to_contain_text('source')
    tutor=tool('Personal Tutor')
    tutor.locator('input').fill('incorrect')
    tutor.get_by_text('Check term').click()
    tutor.get_by_text('Next term').click()
    expect(tutor).to_contain_text('Guided practice')
    assert not requests,requests
    p.fill('#q','privatecanary')
    p.check('input[value=external]')
    expect(p.locator('#q')).to_have_value('')
    expect(p.locator('#sources')).to_be_hidden()
    ask(p,'plant growth')
    expect(p.locator('#chat')).to_contain_text('External search is off')
    assert not requests
    p.check('#allowExt')
    ask(p,'plant growth')
    expect(p.locator('#chat')).to_contain_text('No results')
    assert 'privatecanary' not in p.inner_text('#chat')
    assert requests and 'privatecanary' not in str(requests)
    p.check('input[value=combined]')
    ask(p,'plant growth')
    expect(p.locator('#chat')).to_contain_text('External scholarly records')
    expect(p.locator('#chat')).to_contain_text('privatecanary')
    p.locator('#chat button:has-text("Explain with AI")').first.click()
    p.get_by_text('Cancel',exact=True).click()
    assert 'privatecanary' not in str(requests)
    p.check('input[value=private]')
    tool('Review')
    p.click('#personal summary')
    p.fill('#pw','sample passphrase')
    p.click('#psave')
    expect(p.locator('#status')).to_contain_text('Saved, encrypted')
    p.click('#wipe')
    expect(p.locator('#allowExt')).not_to_be_checked()
    expect(p.locator('#sources')).to_be_empty()
    p.fill('#pw','sample passphrase')
    p.click('#pload')
    expect(p.locator('#status')).to_contain_text('Workspace loaded')
    expect(p.locator('#sources')).to_be_empty()
    p.set_input_files('#file',other)
    expect(p.locator('#sources li')).to_have_count(1)
    assert 'privatecanary' not in tool('Review').inner_text()
    p.click('#sources button')
    expect(p.locator('#chat')).to_be_empty()
    ask(p,'growth')
    expect(p.locator('#chat')).to_contain_text('Add a source')
    assert not errors,errors
    browser.close()
    print('Local DOCX, practice, mode boundaries and session isolation passed')
