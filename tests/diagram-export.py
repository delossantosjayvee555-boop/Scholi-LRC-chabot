from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess
source=next(p.read_text() for p in [Path('public/staff/app.js'),Path('public/app.js')] if p.exists())
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page()
    page.add_script_tag(content=source[:source.index('let token=')]+source[source.index('function diagramDownloads'):source.index('function exportResearch')])
    page.evaluate("""diagramDownloads(document.body,{title:'Water cycle',steps:['Evaporation','Condensation'],notice:'Verify facts.'})""")
    page.locator('summary').click()
    page.locator('select').select_option('9:16')
    for kind,model in [('Image','soul-2'),('Video','wan-2.7')]:
        with page.expect_download() as job:
            page.get_by_text('Export '+kind+' JSON').click()
        import json
        data=json.loads(Path(job.value.path()).read_text())
        assert data['model']==model and data['body']['aspect_ratio']=='9:16'
        assert 'Water cycle' in data['body']['prompt'] and set(data)=={'model','body','path'}
    for ext,codec in [('PNG','png'),('WebM','vp')]:
        with page.expect_download(timeout=15000) as d:
            page.get_by_text(ext).click()
        assert d.value.suggested_filename.endswith(ext.lower())
        info=subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames','-of','csv=p=0',str(d.value.path())]).decode().strip()
        print(info)
        assert info.startswith(codec) and ',1600,1200,' in info
        if ext=='WebM': assert int(info.split(',')[-1])>=15
    browser.close()
