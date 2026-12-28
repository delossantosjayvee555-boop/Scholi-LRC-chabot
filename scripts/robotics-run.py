from playwright.sync_api import sync_playwright,expect
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('BROWSER_PATH'),args=['--enable-unsafe-swiftshader'])
 for width in [390,1280]:
  t=b.new_page(viewport={'width':width,'height':840},has_touch=width==390,reduced_motion='reduce' if width==390 else 'no-preference')
  errors=[]
  t.on('pageerror',lambda e:errors.append(str(e)))
  t.goto(os.getenv('SITE','http://127.0.0.1:8123')+'/robotics-lab.html#build')
  t.set_default_timeout(12000)
  t.select_option('#template','Robot pet')
  run=t.locator('#runRobot')
  msg=t.locator('#runMessage')
  saved=lambda:t.evaluate("localStorage['rlab-design']")
  before=saved()
  run.click()
  expect(msg).to_contain_text('Walk demo')
  if width==390:
   run.tap()
   expect(msg).to_contain_text('1 / 3')
   for _ in range(3):run.tap()
  else:
   run.click()
   expect(run).to_contain_text('Resume')
   run.click()
  expect(msg).to_contain_text('all 3 stars',timeout=16000)
  assert before==saved()
  run.click()
  t.click('#stopRobot')
  expect(msg).to_be_empty()
  if width==390:
   for name,mode in [('Land rover','Roll'),('Flying drone','Fly'),('Robot boat','Glide'),('Factory arm','Reach')]:
    t.select_option('#template',name)
    run.tap()
    expect(msg).to_contain_text(mode+' demo')
    t.tap('#stopRobot')
  t.select_option('#template','Free invention')
  expect(run).to_be_disabled()
  t.click('#palette button:first-child')
  run.click()
  expect(msg).to_contain_text('Hop demo')
  assert not errors,errors
  print(width,'passed')
  t.close()
 b.close()
