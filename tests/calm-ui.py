"""Synthetic demo: compare theme, chart details, warning and immutable user ledger."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs/test-logs/1.2.18'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-dev-shm-usage'])
 for width in (320,360,412,430):
  p=b.new_page(viewport={'width':width,'height':915},has_touch=True,is_mobile=True,device_scale_factor=2,timezone_id='Europe/Moscow')
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto((ROOT/'app/src/main/assets/index.html').as_uri())
  p.evaluate("()=>{const s=Budget.demo();window.receiveFile('json',JSON.stringify(s));}")
  p.locator('#confirm-yes').click()
  p.locator('#toast').wait_for(state='hidden',timeout=12000)
  snap=lambda:p.evaluate("()=>{let s=JSON.parse(localStorage['budget.local.v1']);delete s.settings.theme;return JSON.stringify(s)}")
  initial=snap()
  for theme in ('light','dark'):
   p.locator('#nav [data-act=tab][data-id=settings]').click();p.locator(f'[data-act=theme][data-id={theme}]').click()
   p.locator('#nav [data-act=tab][data-id=overview]').click()
   for selector,key in [('#today-left','left'),('#daily-cap','cap')]:
    expect=p.evaluate(f"Budget.money(Budget.budgetView(JSON.parse(localStorage['budget.local.v1'])).recommendation.{key})")
    assert p.locator(selector).inner_text()==expect
   p.evaluate('window.scrollTo(0,0)')
   p.get_by_role('button',name='Как рассчитан лимит',exact=True).click();assert p.locator('#modal').is_visible();p.locator('#modal [data-act=close]').click()
   p.locator('#nav [data-act=tab][data-id=analytics]').click()
   q=p.locator('.explain-details');assert q.count()==1 and not q.get_attribute('open')
   p.evaluate('window.scrollTo(0,0)')
   q.locator('summary').click();assert q.get_attribute('open') is not None and 'Лимит дополнительно защищает каждый счёт' in q.inner_text()
   q.locator('summary').click();assert q.get_attribute('open') is None
   p.locator('[data-act=chart-days][data-id="30"]').click();points=p.locator('#chart-slider');points.fill('0')
   assert p.locator('#chart-date').is_visible() and p.locator('#chart-value').is_visible()
   p.locator('[data-act=chart-days][data-id="90"]').click()
   assert p.evaluate('document.documentElement.scrollWidth <= innerWidth') and snap()==initial
   print(f'PASS {width}px {theme}: exact limit, details accessible, forecast slider, theme, ledger unchanged')
  assert not errors,errors;p.close()
 b.close()
