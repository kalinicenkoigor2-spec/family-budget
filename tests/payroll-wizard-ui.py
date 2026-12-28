"""Four-step salary setup is a draft until explicit confirmation."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'payroll-qa';OUT.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage'],**({'executable_path':os.environ['CHROMIUM']} if os.environ.get('CHROMIUM') else {}))
 for width,dark in [(320,False),(360,True),(412,False),(430,True)]:
  p=b.new_page(viewport={'width':width,'height':820},has_touch=True,is_mobile=True,device_scale_factor=1,timezone_id='Europe/Moscow')
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto((ROOT/'app/src/main/assets/index.html').as_uri())
  p.evaluate("()=>{window.receiveFile('json',JSON.stringify(Budget.demo()));}")
  p.locator('#confirm-yes').click()
  p.locator('#nav [data-act=tab][data-id=settings]').click()
  if dark:p.locator('[data-act=theme][data-id=dark]').click()
  state=lambda:p.evaluate("JSON.parse(localStorage['budget.local.v1'])")
  f=p.locator('#modal form')
  button=lambda:p.locator('#modal form button[type=submit]')
  def step(title,number):
   assert p.locator('#sheet-title').inner_text()==title,(title,p.locator('#modal').inner_text())
   assert p.evaluate("document.querySelector('.sheet').scrollWidth <= document.querySelector('.sheet').clientWidth+1")
   p.screenshot(path=str(OUT/f'wizard-{width}-{number}.png'))
  initial=state()
  p.locator('[data-act=payroll]').click()
  assert not p.locator('#modal [data-act=payroll-tax-reserve]').is_visible()
  p.locator('#modal [data-act=payroll-wizard]').click()
  step('Оклад и надбавки',1)
  f.locator('[name=salary]').fill('90000')
  button().click()
  step('Даты выплат',2)
  assert state()==initial
  p.locator('#modal [data-act=close]').click()
  assert state()==initial
  p.locator('[data-act=payroll]').click()
  p.locator('#modal [data-act=payroll-wizard]').click()
  f.locator('[name=salary]').fill('100000')
  f.locator('#pw-add').click()
  f.locator('[name=an0]').fill('Стаж')
  f.locator('[name=av0]').fill('13')
  f.locator('[name=ab0]').check()
  f.locator('#pw-add').click()
  f.locator('[name=an1]').fill('Доплата')
  f.locator('[name=at1]').select_option('fixed')
  f.locator('[name=av1]').fill('1500')
  f.locator('[name=premium]').fill('30')
  button().click()
  step('Даты выплат',2)
  assert state()==initial
  f.locator('[name=salaryDay]').fill('12')
  f.locator('[name=advanceDay]').fill('25')
  f.locator('#pw-back').click()
  assert f.locator('[name=salary]').input_value().replace(',','.')=='100000.00'
  assert f.locator('[name=an0]').input_value()=='Стаж'
  button().click()
  assert f.locator('[name=salaryDay]').input_value()=='12'
  button().click()
  step('График работы',3)
  assert not p.locator('#pw-cycle').is_visible()
  assert not p.locator('#pw-week').is_visible()
  if width==360:
   f.locator('[name=schedule]').select_option('cycle')
   assert p.locator('#pw-cycle').is_visible()
   f.locator('[name=cycleHours]').fill('12')
  elif width==430:
   f.locator('[name=schedule]').select_option('custom')
   f.locator('[name=w1]').fill('6')
  f.locator('[name=online]').uncheck()
  button().click()
  step('Отпуск и матпомощь',4)
  f.locator('[name=extraDays]').fill('3')
  f.locator('[name=aidPercent]').fill('100')
  f.locator('[name=dailyVacation]').fill('2000')
  f.locator('#pw-add').click()
  start,end=p.evaluate("()=>[Budget.add(Budget.today(),44),Budget.add(Budget.today(),56)]")
  f.locator('[name=lf0]').fill(start)
  f.locator('[name=lt0]').fill(end)
  f.locator('[name=la0]').check()
  button().click()
  step('Проверь прогноз',5)
  assert state()==initial
  assert 'Ожидаемые поступления' in p.locator('#pw-preview').inner_text()
  assert 'В лимите:' in p.locator('#pw-preview').inner_text()
  # Activation must not double-count previous plans.
  button().click()
  assert p.locator('#sheet-title').inner_text()=='Проверь прогноз'
  assert 'не дублируют' in f.locator('.error').inner_text()
  f.locator('[name^=pause]').evaluate_all('(xs)=>xs.forEach(x=>{x.checked=true;x.dispatchEvent(new Event("change",{bubbles:true}))})')
  if width==320:
   f.locator('#pw-off').click()
   off=state()
   assert not off['settings']['payroll']['enabled']
   assert off['accounts']==initial['accounts'] and off['tx']==initial['tx']
   assert not any(r['id'].startswith('payroll-') for r in off['rules'])
   p.locator('#modal [data-act=payroll-wizard]').click()
   for _ in range(4):button().click()
  expected=p.locator('#pw-preview .row').count()
  button().click()
  assert p.locator('#sheet-title').inner_text()=='Расчёт зарплаты · экспериментально'
  saved=state();q=saved['settings']['payroll']
  assert q['salary']==10000000 and q['premium']==3000 and q['salaryDay']==12
  assert q['premiumBase']==[0] and q['allowances'][0]['percent']==1300
  assert q['allowances'][1]['amount']==150000 and q['allowances'][1]['type']=='fixed'
  assert q['extraDays']==3 and q['leaves'][0]['aid'] and q['aidPercent']==10000
  assert q['enabled'] and expected>0
  assert saved['accounts']==initial['accounts'] and saved['tx']==initial['tx']
  assert saved['adjustments']==initial['adjustments']
  assert len([r for r in saved['rules'] if r['id'].startswith('payroll-')])>0
  if width==360:assert q['cycle']['minutes']==720
  if width==430:assert q['week'][1]==360
  p.locator('#modal [data-act=close]').click()
  p.reload()
  assert state()==saved
  p.locator('#nav [data-act=tab][data-id=settings]').click()
  p.locator('[data-act=payroll]').click()
  p.locator('#modal details.pw-details summary').first.click()
  assert p.locator('#modal [data-act=payroll-tax-reserve]').is_visible()
  assert not errors,errors
  print(f'PASS {width}px {"dark" if dark else "light"}: draft cancel/back, four steps, duplicate guard, preview, activation and restart')
  p.close()
 b.close()
