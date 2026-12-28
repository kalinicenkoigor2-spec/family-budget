"""Browser UI tests using only synthetic ledger and payroll data."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'payroll-qa'
OUT.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage'],**({'executable_path':os.environ['CHROMIUM']} if os.environ.get('CHROMIUM') else {}))
 for width in (320,360,412,430):
  p=b.new_page(viewport={'width':width,'height':915},has_touch=True,is_mobile=True,device_scale_factor=1,timezone_id='Europe/Moscow')
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto((ROOT/'app/src/main/assets/index.html').as_uri())
  p.evaluate("()=>{const s=Budget.demo();window.receiveFile('json',JSON.stringify(s));}")
  p.locator('#confirm-yes').click()
  p.locator('#nav [data-act=tab][data-id=settings]').click()
  p.locator('[data-act=payroll]').click()
  p.locator('#modal [data-act=payroll-config]').first.click()
  f=p.locator('#modal form')
  f.locator('[name=salary]').fill('100000')
  f.locator('[name=enabled]').check()
  f.locator('[name=includeBase]').check()
  f.locator('[name=online]').uncheck()
  f.locator('[name^=pause]').evaluate_all('(xs)=>xs.forEach(x=>x.checked=true)')
  f.locator('button[type=submit]').click()
  assert not p.locator('#modal').is_visible(), p.locator('#modal .error').all_inner_texts()
  p.locator('[data-act=payroll]').click()
  p.locator('#modal [data-act=payroll-allowances]').click()
  f=p.locator('#modal form')
  f.locator('[name=newName]').fill('A')
  f.locator('[name=anew]').fill('13')
  f.locator('[name=bnew]').check()
  f.locator('[name=premium]').fill('30')
  f.locator('button[type=submit]').click()
  assert not p.locator('#modal').is_visible()
  p.locator('[data-act=payroll]').click()
  p.locator('#modal [data-act=payroll-allowances]').click()
  f=p.locator('#modal form')
  f.locator('[name=newName]').fill('B')
  f.locator('[name=anew]').fill('10')
  f.locator('button[type=submit]').click()
  assert not p.locator('#modal').is_visible()
  state=p.evaluate("JSON.parse(localStorage['budget.local.v1'])")
  assert len(state['settings']['payroll']['allowances'])==2
  assert len(state['tx'])==0 and state['settings']['payroll']['premiumBase']==[0]
  ids=[r['id'] for r in state['rules'] if r['id'].startswith('payroll-')]
  assert len(ids)>20 and len(set(ids))==len(ids)
  assert all(r['enabled'] for r in state['rules'] if r['id'] in state['settings']['payroll']['replacedRules'])
  p.locator('[data-act=payroll]').click()
  assert 'Ближайшие 90 дней' in p.locator('#modal').inner_text()
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
  p.screenshot(path=str(OUT/f'payroll-{width}-preview.png'))
  p.locator('#modal [data-act=close]').click()
  p.reload()
  p.locator('#nav [data-act=tab][data-id=settings]').click()
  p.locator('[data-act=theme][data-id=dark]').click()
  p.locator('[data-act=payroll]').click()
  p.screenshot(path=str(OUT/f'payroll-{width}-dark.png'))
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
  p.locator('#modal [data-act=payroll-disable]').click()
  p.locator('#confirm-yes').click()
  after=p.evaluate("JSON.parse(localStorage['budget.local.v1'])")
  assert not after['settings']['payroll']['enabled']
  assert not any(r['id'].startswith('payroll-') for r in after['rules'])
  assert all(r['enabled'] for r in after['rules'] if r['id'] in after['settings']['payroll']['replacedRules'])
  assert not errors,errors
  print(f'PASS {width}px: activate, replace old estimates, allowances, preview, restart, dark theme')
  p.close()
 b.close()
