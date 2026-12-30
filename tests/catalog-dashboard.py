"""Run against local static files with synthetic school data and no outbound requests."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import mimetypes
labels=dict(features={'catalog':['Catalog','catalog'],'dewey':['Dewey','library_tools']},packages={'starter':{'modules':['assistant','research','catalog','resources']},'campus':{'modules':['assistant','research','catalog','resources','library_tools','visuals','arcade']}})
def serve(route):
    path=urlsplit(route.request.url).path
    if path=='/librarian':path='/staff/librarian.html'
    if path!='/school-platform':
        f=Path('public')/path.strip('/')
        if f.is_file():return route.fulfill(path=f,content_type=mimetypes.guess_type(f)[0])
        return route.abort()
    d=route.request.post_data_json
    action=d['action']
    r={'ok':True}
    if action=='schoolBrand':r.update(name='Alpha')
    elif action in ('librarianLogin','ownerLogin','schools','librarianWorkspace'):
        w=dict(**labels,owner=owner,schools=[s],access={'onboarding':True})
        if action=='librarianLogin' and width!=768:
            assert d.get('autoSchool') and 'school' not in d
        if action=='librarianLogin' and width==1366:
            r.update(token='fixture',choices=[dict(slug='alpha',name='Alpha'),dict(slug='beta',name='Beta')])
        elif action.endswith('Login'):r.update(token='fixture',workspace=w)
        else:r.update(w)
    elif action=='catalogCover':
        assert d['school']=='alpha' and d['id']==1
        if 'image' in d:
            assert d['version']==records[0]['updated_at']
            if d['image']:assert d['image'].startswith('UklGR') and len(d['image'])<=32000
            records[0]['cover_webp']=d['image']
        else:r.update(image=records[0].get('cover_webp'))
    elif action=='catalogPage':r.update(records=[x for x in records if x['id']>d['after']][:100])
    elif action=='catalogImport':
        assert d['school']=='alpha'
        assert 1<=len(d['records'])<=50
        for item in d['records']:records.append(dict(**item,id=len(records)+1,updated_at='2026-10-01T00:00:00Z'))
        r.update(inserted=len(d['records']))
    elif action=='catalogUpdate':
        assert d['school']=='alpha' and d['version']==records[0]['updated_at']
        records[0].update(d['record'])
    elif action=='catalogRemove':
        assert d['school']=='alpha' and d['id']==1
        records.clear()
    route.fulfill(json=r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width in [360,768,1366]:
        owner=False
        records=[]
        s=dict(name='Alpha',slug='alpha',account_kind='institution',enabled=True,license_until='2099-01-01',package='starter',modules=labels['packages']['starter']['modules'],role='admin',credits=20,feature_access=None,chat_feature_access=None,library_storage='shared')
        t=b.new_page(viewport={'width':width,'height':850})
        errors=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        t.on('dialog',lambda d:d.dismiss() if 'verify your email' in d.message else d.accept())
        t.set_default_timeout(4500)
        t.route('**/*',serve)
        t.goto('https://school.test/librarian')
        assert t.locator('#ownerCatalog').get_attribute('href')=='https://scholinexus.com/owner'
        assert t.locator('#login').is_visible()
        assert not t.locator('#schoolPicker').is_visible()
        if width==768:
            t.click('#manualSchool')
            t.locator('input[name=school]').fill('Alpha')
            t.locator('#schoolPicker button').click()
            assert t.url.endswith('/librarian?school=alpha')
        t.fill('#email','admin@example.org')
        t.fill('#password','synthetic')
        t.click('#login button')
        if width==1366:
            t.locator('#assignedSchools').get_by_text('Alpha',exact=True).click()
        click=lambda label:t.get_by_text(label,exact=True).first.click()
        try:
            t.get_by_text('Add book',exact=True).wait_for()
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
            for label in ['Patron access','Resources','Settings & reports','Catalog']:
                t.locator('.staffTabs').get_by_text(label,exact=True).click()
                if label=='Settings & reports':
                    click('Change my password')
                    assert t.locator('#workspace').is_visible()
                assert t.locator('.staffSection:visible').count()==1
                assert t.locator('.staffSection:visible').get_attribute('aria-label')==label
                assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
            click('Add book')
            t.get_by_label('Title',exact=True).first.fill('Plants')
            t.locator('.staffTabs').get_by_text('Resources',exact=True).click()
            t.locator('.staffTabs').get_by_text('Catalog',exact=True).click()
            assert t.locator('.recordEdit input').first.input_value()=='Plants'
            click('Save record')
            click('Manage book covers')
            assert t.locator('a[href$="/offline.html"]').first.is_visible()
            click('Book cover')
            f=t.get_by_label('Choose cover')
            f.set_input_files(dict(name='image.png',mimeType='image/png',buffer=t.screenshot()))
            click('Save cover')
            t.get_by_text('Book cover saved.',exact=True).wait_for()
            click('Book cover')
            t.wait_for_function('document.querySelector(".recordEdit img")?.naturalWidth > 0')
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
            click('Remove cover')
            t.get_by_text('Book cover removed.',exact=True).wait_for()
            assert records[0]['cover_webp']==None
            click('Edit')
            t.get_by_label('Title',exact=True).first.fill('Trees')
            click('Save record')
            t.get_by_text('Trees',exact=True).wait_for()
            with t.expect_download() as download:click('Download catalog CSV')
            csv=download.value.path().read_text()
            assert 'Trees' in csv
            click('Import or update from CSV')
            t.locator('input[type=file]').set_input_files(dict(name='alpha.csv',mimeType='text/csv',buffer=csv.replace('keep','update').replace('Trees','Forest').encode()))
            click('Review changes')
            t.get_by_text('Forest',exact=True).wait_for()
            click('Remove')
            t.get_by_text('No imported records yet.').wait_for()
            if width==1366:
                data='\ufeffBook Title,Author,Subject,ISBN,Call Number\r\n'+''.join(f'Guide {i},"Reyes, Ana",Botany,000000{i:04},QK {i}.A\r\n' for i in range(1000))
                t.locator('input[type=file]').set_input_files(dict(name='thousand.csv',mimeType='text/csv',buffer=data.encode()))
                click('Review changes')
                t.get_by_text('1000 of 1000 changes saved.',exact=True).wait_for(timeout=20000)
                assert len(records)==1000 and records[-1]['isbn']=='0000000999'
                assert records[-1]['call_number']=='QK 999.A' and records[0]['author']=='Reyes, Ana'
                click('Find a record to edit or add a cover')
                t.get_by_label('Title, author, ISBN or call number').fill('QK 999.A')
                click('Find record')
                t.get_by_text('Guide 999',exact=True).wait_for(timeout=10000)
                with t.expect_download() as output:click('Download catalog CSV')
                assert len(output.value.path().read_text().splitlines())==1001
                print('1000 CSV rows imported, last record found and exported')
            click('🔒 Library studio')
            assert t.locator('a[href^="mailto:"]').count()
            s.update(package='campus',modules=labels['packages']['campus']['modules'])
            click('Refresh access')
            t.get_by_text('Library studio',exact=True).wait_for()
            assert not errors,errors
        except Exception:
            print(errors,t.locator('body').inner_text()[:1400])
            raise
        print(width,'passed')
        t.close()
    b.close()
