"""Run with Playwright and Chromium. Only public static assets can use the network."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlsplit
import json,mimetypes,os,subprocess
first=subprocess.check_output(['node','--input-type=module','-e',"""
import {ask} from './lib/pilot/ask.mjs';
const r=await ask(new Request('https://chat.scholinexus.com/api/ask',{method:'POST',headers:{'content-type':'application/json',accept:'application/x-ndjson'},body:JSON.stringify({messages:[{role:'user',content:'the father of economics'}]})}));
process.stdout.write(await r.text());
"""])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width,paid in [(360,True),(1280,True),(390,False)]:
  t=b.new_page(viewport=dict(width=width,height=850),service_workers='block',reduced_motion='reduce')
  t.context.grant_permissions(['clipboard-read','clipboard-write'])
  t.set_default_timeout(5500)
  calls=[]
  checks=[]
  def handler(route):
   u=urlsplit(route.request.url);path=u.path
   if u.hostname!='chat.scholinexus.com':return route.abort()
   if path=='/api/chat/account':return route.fulfill(json=dict(email='test@example.org',phase9=True,features=['chat','research_toolkit','visuals','citation_export'] if paid else ['chat'],ttl=3600,limit=30,used=1,plan='individual' if paid else 'free'))
   if path=='/api/references':
    checks.append(route.request.post_data_json)
    assert paid and checks[-1]['mode']=='after-answer' and 'messages' not in checks[-1]
    if len(checks)==1:return route.fulfill(json=dict(ok=True,references=[],citations=[]))
    return route.fulfill(json=dict(ok=True,references=[dict(id='A',text='Supported study (2020).',intext='(Smith, 2020)',runs=[dict(t='Supported study',i=True),dict(t=' (2020).')],kind='scholarly',url='https://example.edu/paper'),dict(id='B',text='Unrelated study.',url='https://example.edu/other')],citations=[[dict(source='A',quote='Smith explained how specialization could increase productivity.'),dict(source='B',quote='Clouds form when air cools.')]]))
   if path=='/api/ask':
    calls.append(route.request.post_data_json)
    if calls[-1]['messages'][-1]['content']=='the father of economics':
     return route.fulfill(content_type='application/x-ndjson',body=first)
    if calls[-1]['messages'][-1]['content']=='What did he write?':
     return route.fulfill(json=dict(reply='Smith explained how specialization could increase productivity.',general=True))
    answer=dict(reply='Water evaporates.\nClouds form.',scholar=paid,answerStatus='Test',passages=[dict(quote='Water evaporates from the surface.',label='Test study',url='https://example.org')],suggestions=['How do clouds form?'])
    return route.fulfill(content_type='application/x-ndjson',body=json.dumps(dict(answer=answer))+'\n')
   if path=='/':path='/index.html'
   if path.endswith(('.js','.css','.mjs','.html')):
    for root in ['public'] + ([os.environ['SCHOLI_TEST_ASSETS']] if 'SCHOLI_TEST_ASSETS' in os.environ else []):
     f=Path(root,path.lstrip('/'))
     if f.is_file():return route.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0])
    if not path.startswith('/api/'):return route.continue_()
   return route.abort()
  t.route('**/*',handler)
  t.on('pageerror',lambda e:print(str(e)[:100]))
  t.goto('https://chat.scholinexus.com/',wait_until='domcontentloaded')
  t.wait_for_function('!!window.scholiAccess')
  assert t.is_disabled('#scholarFocus')!=paid
  t.fill('#q','the father of economics')
  t.click('#send')
  t.locator('.bub').filter(has_text='Adam Smith is commonly').first.wait_for()
  t.locator('.scholi-next-questions button').first.wait_for()
  assert len(calls)==1 and not calls[0].get('sourceFocus')
  assert t.locator('.scholi-next-questions button').count()==3
  t.get_by_text('Further reading',exact=True).first.wait_for()
  if paid:t.get_by_text('No verified source found',exact=True).first.wait_for()
  else:assert not checks
  t.fill('#q','What did he write?')
  t.click('#send')
  t.get_by_text('Smith explained how specialization could increase productivity.',exact=True).first.wait_for()
  assert calls[-1]['messages'][0]['content']=='the father of economics'
  assert 'Adam Smith' in calls[-1]['messages'][1]['content']
  assert 'Project Gutenberg' not in str(calls[-1]['messages'])
  if paid:
   t.get_by_text('Supported study (2020).',exact=False).first.wait_for()
   assert not t.get_by_text('Unrelated study.',exact=False).count()
   assert t.locator('.apa-entry em').inner_text()=='Supported study'
   t.get_by_role('button',name='Copy reference',exact=True).click()
   t.get_by_text('Copied',exact=True).first.wait_for()
   assert t.evaluate('navigator.clipboard.readText()')=='Supported study (2020).'
   t.get_by_role('button',name='Copy citation',exact=True).click()
   t.wait_for_function("async()=>await navigator.clipboard.readText()==='(Smith, 2020)'")
   assert 'the father of economics' in checks[-1]['question']
   assert t.get_by_text('Supporting sources',exact=True).count()==1
   assert t.get_by_text('Supplementary RRL',exact=True).count()==1
   assert t.get_by_text('References (APA 7)',exact=True).count()==1
   assert not t.locator('.home-evidence blockquote').first.is_visible()
  else:assert not checks
  calls.clear()
  if paid:t.check('#scholarFocus')
  t.fill('#q','What affects water evaporation?')
  t.click('#send')
  t.get_by_text('Clouds form.',exact=False).first.wait_for()
  assert not t.is_checked('#scholarFocus')
  assert (calls[0].get('sourceFocus')=='scholar')==paid
  assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
  if paid:
   t.get_by_text('How do clouds form?',exact=True).first.click()
   assert t.input_value('#q')=='How do clouds form?' and len(calls)==1
   t.get_by_text('Create a visual',exact=False).last.click()
   t.get_by_text('Prepare downloads').last.click()
   t.get_by_text('OpenHiggsfield project export').click()
   with t.expect_download() as job:t.get_by_text('Export Image JSON').click()
   assert json.loads(job.value.path().read_text())['model']=='soul-2'
  else:assert not t.get_by_text('Create a visual',exact=False).count()
  print(width,paid,'passed');t.close()
 b.close()
