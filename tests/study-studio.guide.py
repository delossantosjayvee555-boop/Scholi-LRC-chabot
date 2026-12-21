from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
import sys,os
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
from pathlib import Path
from tempfile import TemporaryDirectory
tmp=TemporaryDirectory()
os.chdir(Path(__file__).resolve().parents[1]/'public')
s=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=s.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:'+str(s.server_port)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 from reportlab.pdfgen.canvas import Canvas
 files=[]
 for topic in ['Biology','Ecology']:
  path=tmp.name+'/'+topic+'.pdf'
  files.append(path)
  c=Canvas(path)
  for s in ['Sunlight powers photosynthesis in green plants. Photosynthesis stores energy.', 'Chlorophyll absorbs light in leaves.']:
   c.drawString(36,750,s);c.showPage()
  c.save()
 for width in [1250,375]:
  page=b.new_page(viewport={'width':width,'height':820})
  page.set_default_timeout(5000)
  page.on('pageerror',lambda e:print(e))
  page.goto(base+'/study-studio.html')
  page.set_input_files('#file',files)
  page.wait_for_selector('#sources li:nth-child(2)')
  page.locator('.guideOpen').first.click()
  assert page.eval_on_selector('#readerGuide','d=>d.scrollWidth<=d.clientWidth')
  page.click(".guidePicks summary")
  page.locator(".guidePicks button").first.click()
  page.wait_for_selector(".guideText .match")
  page.fill(".guideBody input[type=search]","")
  page.fill('.guideRow input','Science')
  page.click('.guideRow button')
  page.eval_on_selector('.guideText','e=>window.getSelection().selectAllChildren(e)')
  page.get_by_text('Highlight selection',exact=True).click()
  page.wait_for_selector('.guideText mark')
  page.click('.toggleText')
  assert not page.locator('.guideText').is_visible()
  page.click('.toggleText')
  assert page.locator('.guideText mark').is_visible()
  page.click('.guideLinks button')
  assert page.inner_text('#guideTitle')=='Ecology.pdf'
  page.click('.guideTop button')
  for q in ['photosynthesis','chlorophyll']:
   page.fill('#q',q)
   page.press('#q','Enter')
  page.locator('.removeResult').first.click()
  assert page.locator('#chat .card').count()==1
  page.fill('#q','draft')
  page.click('#clearText')
  assert not page.input_value('#q') and not page.inner_text('#chat')
  assert page.locator('#sources li').count()==2
  page.select_option('#groups select','Science')
  assert page.locator('.guideOpen:visible').count()==1
  page.locator('.guideOpen').first.click()
  page.get_by_text('★ Highlights (1)').click()
  page.click('.guideTop button')
  page.click('#wipe')
  assert not page.locator('#sources li').count()
  print(width,'passed')
