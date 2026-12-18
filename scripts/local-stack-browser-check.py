import time, uuid, subprocess, json, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
email='proof-'+uuid.uuid4().hex[:10]+'@example.test'
pw='synthetic-local-password-123'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless=True,args=['--no-proxy-server'])
 c=b.new_context(viewport={'width':1280,'height':1600},service_workers='block')
 page=c.new_page(); events=[]; errors=[]
 page.on('response',lambda r: events.append((r.request.method,r.url.split('18086')[-1],r.status)) if '127.0.0.1:18086' in r.url else None)
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.goto('http://127.0.0.1:18087/sign-in',wait_until='domcontentloaded')
 page.evaluate("localStorage.setItem('onboarding_completed_v1','1')")
 page.reload(); page.get_by_placeholder('you@example.com').first.wait_for(timeout=30000)
 page.get_by_text('Sign Up',exact=True).last.click()
 page.get_by_placeholder('John').fill('Synthetic')
 page.get_by_placeholder('Doe').fill('Local')
 page.get_by_placeholder('you@example.com').last.fill(email)
 page.locator('input[type=password]').nth(1).fill(pw)
 page.locator('input[type=password]').nth(2).fill(pw)
 page.get_by_text('I confirm confidentiality terms').click()
 page.get_by_role('button',name='Sign Up').click()
 page.wait_for_timeout(7000)
 print('EMAIL',email,'URL',page.url,'BODY',page.locator('body').inner_text()[:700].replace('\n',' | '),flush=True)
 print('NETWORK',events,flush=True)
 print('PAGE ERRORS',errors,flush=True)
 assert any(m=='POST' and path=='/api/auth/register' and status==201 for m,path,status in events)
 assert any(m=='POST' and path=='/api/auth/login' and status==201 for m,path,status in events)
 assert page.evaluate("!!localStorage.getItem('outbib_access_token_v1')")
 page.reload(); page.wait_for_timeout(4000)
 print('RELOAD',page.url,page.locator('body').inner_text()[:300].replace('\n',' | '),flush=True)
 page.get_by_text('Profile',exact=True).last.click();page.wait_for_timeout(3000)
 print('PROFILE',page.url,page.locator('body').inner_text()[:800].replace('\n',' | '),flush=True)
 page.get_by_text('Log out',exact=True).wait_for(timeout=10000)
 old_refresh=page.evaluate("localStorage.getItem('outbib_refresh_token_v1')")
 assert old_refresh
 page.once('dialog',lambda dialog:dialog.accept())
 with page.expect_response(lambda r: r.request.method=='POST' and r.url=='http://127.0.0.1:18086/api/auth/logout',timeout=15000) as logout_response:
  page.get_by_text('Log out',exact=True).click()
 response=logout_response.value
 assert response.status in (200,201), response.status
 assert response.request.post_data_json['refreshToken']==old_refresh
 page.wait_for_timeout(1000)
 assert not page.evaluate("!!localStorage.getItem('outbib_access_token_v1') || !!localStorage.getItem('outbib_refresh_token_v1')")
 req=urllib.request.Request('http://127.0.0.1:18086/api/auth/refresh',data=json.dumps({'refreshToken':old_refresh}).encode(),headers={'Content-Type':'application/json'},method='POST')
 try:
  urllib.request.urlopen(req,timeout=10)
  raise AssertionError('Old refresh token unexpectedly accepted')
 except urllib.error.HTTPError as exc:
  assert exc.code==401, exc.code
 print('PASS browser logout request matched captured refresh token; old refresh rejected 401',flush=True)
 page.reload();page.get_by_placeholder('you@example.com').last.wait_for(timeout=15000)
 page.get_by_placeholder('you@example.com').last.fill(email)
 page.locator('input[type=password]').last.fill(pw)
 page.get_by_role('button',name='Sign In').last.click()
 page.wait_for_timeout(4000)
 assert page.evaluate("!!localStorage.getItem('outbib_access_token_v1')")
 assert len([1 for m,path,status in events if m=='POST' and path=='/api/auth/login' and status==201])==2
 print('PASS browser signup auto-login reload profile logout reload and explicit login; network:',events,flush=True)
 c.close();b.close()
