from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,permissions=['camera']); page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:8765/');page.wait_for_function("document.querySelector('#offline-status').textContent.includes('verified')",timeout=60000)
 print('Offline assets verified');c.set_offline(True);page.reload();page.wait_for_function("document.querySelector('#offline-status').textContent.includes('verified')",timeout=30000)
 page.click('#start-workout');page.click('#begin-exercise');page.click('#plus');page.click('#plus');page.click('#finish-exercise');page.click('#rest-skip');assert 'squat' in page.locator('#current-name').inner_text().lower();print('Offline reload and routine progression passed');assert not errors,errors
 b.close()
