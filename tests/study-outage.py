"""Offline Study Chat regression. All network requests are intercepted."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / 'public'
def serve(route):
    url = urlparse(route.request.url)
    if url.hostname != 'study.test':
        return route.abort()
    if url.path == '/api/study':
        calls.append(route.request.post_data_json)
        if calls[-1]['mode'] == 'terms':
            return route.fulfill(json={'reply':'photosynthesis'})
        return route.fulfill(status=503, json={'error':'private diagnostic'})
    path = root / url.path.lstrip('/')
    return route.fulfill(path=path) if path.is_file() else route.abort()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width in (390, 1366):
        calls, errors = [], []
        page = browser.new_page(viewport={'width':width,'height':840})
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', serve)
        page.set_default_timeout(5000)
        page.goto('http://study.test/study-studio.html')
        page.set_input_files('#file', [
            dict(name='plants.txt',mimeType='text/plain',buffer=b'Photosynthesis converts sunlight into stored energy.'),
            dict(name='other.txt',mimeType='text/plain',buffer=b'Unrelated confidential information in another file.')])
        page.check('#aiAnswers')
        page.fill('#q','photosynthesis')
        page.press('#q','Enter')
        page.get_by_text('AI unavailable. Showing',exact=False).first.wait_for()
        card = page.locator('.card').last.inner_text()
        assert 'Photosynthesis converts' in card and 'plants.txt' in card, card
        assert 'private diagnostic' not in card
        assert [x['mode'] for x in calls] == ['terms','answer']
        assert 'confidential' not in calls[-1]['passages']
        assert page.evaluate('document.documentElement.scrollWidth') <= width
        assert not errors, errors
        page.close()
        print(width, 'passed')
    browser.close()
