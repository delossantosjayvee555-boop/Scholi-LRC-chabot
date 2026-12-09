import os,mimetypes
from playwright.sync_api import sync_playwright
from pathlib import Path
P=str(Path(__file__).resolve().parents[1] / 'public')
def h(r):
    u=r.request.url
    if '/api/lookup' in u: return r.fulfill(json={"isbn":"9780140328721","source":"Open Library","fields":[["245","10",[["a","Matilda"]]]]})
    if not u.startswith('http://s.test'): return r.fulfill(json={"docs":[],"results":[]})
    f=P+u.split('s.test')[1].split('?')[0]
    r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0]) if os.path.isfile(f) else r.fulfill(status=404,body='')
J='/opt/npm-tools/node_modules/jszip/dist/jszip.min.js'
def h2(r):
    return h(r)
import json
def h3(r):
    u=r.request.url
    if 'europepmc' in u: return r.fulfill(json={"resultList":{"result":[{"title":"Plant light study","source":"MED","id":"1","doi":"10.1/x","pubYear":"2020","journalTitle":"J Bot","authorString":"Cruz AB, Reyes C."}]}})
    if 'crossref' in u: return r.fulfill(json={"message":{"items":[{"title":["Plant light study"],"URL":"https://doi.org/10.1/x","DOI":"10.1/X","author":[{"family":"Cruz","given":"Ana Bea"}],"issued":{"date-parts":[[2020]]}}]}})
    return h2(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None, args=["--no-sandbox"]);errs=[]
    for w in (1366,390):
        pg=b.new_page(viewport={'width':w,'height':850});pg.on('pageerror',lambda x:errs.append(str(x)));pg.route('**/*',h3)
        pg.goto('http://s.test/study-studio.html');pg.set_input_files('#file',[str(Path(__file__).resolve().parent / 'fixtures' / 'study-studio.txt')]);pg.wait_for_timeout(500)
        pg.fill('#q','plants light water');pg.press('#q','Enter');pg.wait_for_timeout(300)
        first=pg.locator('.card p').first.inner_text();print('hit:',first[:90])
        pg.check('#allowExt');pg.click('input[value=combined]',force=True);pg.fill('#q','plant light');pg.press('#q','Enter');pg.wait_for_timeout(900)
        pg.click('#tools button:has-text("Review"):not(:has-text("Audio"))');pg.click('.card button:has-text("Good")');
        pg.click('.card .cite >> nth=-1') if False else None
        pg.locator('.card button:has-text("Cite")').first.click();pg.click('#tools button:has-text("References")')
        print('apa:',pg.locator('.card').last.locator('p').first.inner_text());print('width',pg.evaluate('document.documentElement.scrollWidth'),w)
    print(errs)
