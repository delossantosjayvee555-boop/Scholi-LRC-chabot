"""Browser integration with signed-in fixture and generated classroom SVG. No model calls."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import os,mimetypes,base64,subprocess
svg=subprocess.check_output(['node','--input-type=module','-e',"""import {renderGeneratedDiagram} from './lib/images/generated-diagram.mjs';
process.stdout.write(renderGeneratedDiagram(JSON.stringify({title:'Water cycle',layout:'cycle',items:[{label:'Evaporation',detail:'Water turns into vapor.'},{label:'Condensation',detail:'Vapor forms droplets.'}]})))"""])
assert b'<svg' in svg
image=base64.b64encode(svg).decode()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in [360,1280]:
  p=b.new_page(viewport=dict(width=width,height=820),permissions=['clipboard-write','clipboard-read'],service_workers='block')
  p.set_default_timeout(7500)
  sent=[]
  def route(r):
   path=urlsplit(r.request.url).path
   if path=='/api/chat/account':return r.fulfill(json=dict(email='test@example.org',phase9=True,features=['chat','visuals'],ttl=3600,limit=30,used=1,plan='individual'))
   if path=='/api/images':
    sent.append(r.request.post_data_json)
    return r.fulfill(json=dict(ok=True,image_data=image,mime='image/svg+xml'))
   if path=='/':path='/index.html'
   for root in ['public',os.environ.get('SCHOLI_TEST_ASSETS','public')]:
    f=Path(root,path.lstrip('/'))
    if f.is_file():return r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0])
   return r.abort()
  p.route('**/*',route)
  p.goto('https://chat.scholinexus.com/',wait_until='domcontentloaded')
  p.wait_for_function('!!window.scholiAccess')
  p.fill('#q','Generate an image of the water cycle')
  p.click('#send')
  p.locator('#log .scholi-visual').get_by_text('Expand',exact=True).first.click()
  assert len(sent)==1 and 'water cycle' in sent[0]['prompt']
  dialog=p.locator('dialog.sv-viewer')
  dialog.locator('.sv-stage img').wait_for()
  initial=dialog.locator('img').bounding_box()['width']
  dialog.get_by_role('button',name='Zoom in').click()
  assert dialog.locator('img').bounding_box()['width']>initial
  assert dialog.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
  dialog.get_by_text('Fit',exact=True).click()
  for fmt,sig in [('PNG',b'\x89PNG'),('JPEG',b'\xff\xd8')]:
   with p.expect_download() as down:dialog.get_by_text(fmt,exact=True).click()
   assert Path(down.value.path()).read_bytes().startswith(sig)
  dialog.get_by_text('Copy image',exact=True).click()
  dialog.get_by_text('Image copied.',exact=False).wait_for()
  assert p.evaluate("async()=> (await navigator.clipboard.read())[0].types.includes('image/png')")
  p.keyboard.press('Escape')
  dialog.wait_for(state='detached')
  assert not p.evaluate("ScholiVisuals.requested('How can I generate an image?', '')")
  assert p.evaluate("ScholiVisuals.requested('Generate an image of it','The water cycle')")=='The water cycle'
  p.evaluate("""() => {
   const box=document.createElement('div');box.id='chart-test';document.body.append(box);
   ScholiVisualTools.presentation(box,{kind:'chart',title:'Values',rows:[{label:'A',value:-4},{label:'B',value:6}]});
  }""")
  p.locator('#chart-test').get_by_text('Expand').click()
  dialog.locator('img').wait_for()
  dialog.get_by_text('Close',exact=True).click()
  dialog.wait_for(state='detached')
  p.check('#no-ai')
  p.fill('#q','Generate an image of cells')
  p.click('#send')
  p.get_by_text('AI drawing is off.',exact=False).wait_for()
  assert len(sent)==1
  print(width,'zoom, fit, exports, clipboard and no-AI passed',flush=True)
  p.close()
 b.close()
