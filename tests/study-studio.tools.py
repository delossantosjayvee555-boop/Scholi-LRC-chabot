import os,mimetypes
from playwright.sync_api import sync_playwright
from pathlib import Path
P=str(Path(__file__).resolve().parents[1] / 'public')
def h(r):
    u=r.request.url
    if '/api/lookup' in u: return r.fulfill(json={"isbn":"9780140328721","source":"Open Library","fields":[["245","10",[["a","Matilda"]]]]})
    if not u.startswith('https://s.test'): return r.fulfill(json={"docs":[],"results":[]})
    f=P+u.split('s.test')[1].split('?')[0]
    r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0]) if os.path.isfile(f) else r.fulfill(status=404,body='')

from datetime import date,timedelta
with sync_playwright() as p:
    pg=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None, args=["--no-sandbox"]).new_page(viewport={'width':1200,'height':900});e=[];pg.on('pageerror',lambda x:e.append(str(x)));pg.route('**/*',h)
    pg.goto('https://s.test/study-studio.html');pg.set_input_files('#file',[str(Path(__file__).resolve().parent / 'fixtures' / 'study-studio.txt')]);pg.wait_for_timeout(500)
    pg.set_input_files("#file",dict(name="copy.txt",mimeType="text/plain",buffer=b"Photosynthesis is the process by which green plants make food using light energy."));pg.wait_for_selector("#sources li:nth-child(2)")
    for n in ['Outline','Similarity','Contradictions','Theories','Quality check']:
        pg.click('#tools button:has-text("%s")'%n);print(n,'=>',pg.locator('.card').last.inner_text().replace('\n',' | ')[:230])
    pg.click('#tools button:has-text("Study plan")');pg.fill('.card:last-child input[type=date]',str(date.today()+timedelta(days=5)));pg.click('.card:last-child button');print('plan',pg.locator('.card:last-child label').count())
    pg.click('#tools button:has-text("Framework")');ins=pg.locator('.card:last-child input');ins.nth(0).fill('Study time');ins.nth(3).fill('Grades');ins.nth(1).fill('Motivation');pg.click('.card:last-child button');print('svg',pg.locator('.card:last-child svg line').count())
    pg.check('#allowExt');pg.click('input[value=external]',force=True);pg.fill('#q','plants');pg.press('#q','Enter');pg.wait_for_timeout(600);print('ext',pg.locator('.card').last.inner_text()[:160].replace('\n',' '))

    pg.check('input[value=private]')
    for n in ['Similarity','Contradictions']:
        pg.click('#tools button:has-text("%s")'%n);pg.wait_for_timeout(700);print(n,'worker =>',pg.locator('.card').last.inner_text().replace('\n',' | ')[:150])
    pg.click('#tools button:has-text("Mind map")');print('map nodes',pg.locator('.card').last.locator('svg g').count());
    box=pg.locator('.card').last.locator('svg g').nth(1).bounding_box();pg.mouse.move(box['x']+10,box['y']+10);pg.mouse.down();pg.mouse.move(box['x']+80,box['y']+60,steps=4);pg.mouse.up();print('dragged',pg.locator('.card').last.locator('svg g').nth(1).bounding_box()['x']!=box['x'])
    pg.click('#tools button:has-text("Oral exam")');pg.fill('.card:last-child textarea','plants use light energy to make food');pg.click('.card:last-child button:has-text("Check")');print('oral',pg.locator('.card').last.inner_text()[:140].replace('\n',' '))
    pg.evaluate("document.querySelector('#personal').open=true");pg.fill('#pw','correct horse battery');pg.click('#psave');pg.wait_for_timeout(600);print(pg.inner_text('#status'));pg.click('#wipe');pg.fill('#pw','correct horse battery');pg.click('#pload');pg.wait_for_timeout(800);print(pg.inner_text('#status'),pg.locator('#sources li').count())
    pg.fill('#pw','wrong passphrase!!');pg.click('#pload');pg.wait_for_timeout(500);print(pg.inner_text('#status'))
    print('errors',e)
