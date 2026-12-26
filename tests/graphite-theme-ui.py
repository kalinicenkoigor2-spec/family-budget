"""Synthetic UI checks for the graphite light/dark palette; no personal data."""
from pathlib import Path
import os, re
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]

def rgb(x):
 if x.startswith('#'):
  x=x[1:];x=''.join(c*2 for c in x) if len(x)==3 else x;return [int(x[i:i+2],16)/255 for i in (0,2,4)]
 return [float(v)/255 for v in re.findall(r'\d+',x)[:3]]
def luminance(x):
 c=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb(x)];return sum(a*b for a,b in zip(c,[.2126,.7152,.0722]))
def ratio(a,b):
 x,y=sorted((luminance(a),luminance(b)));return (y+.05)/(x+.05)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-dev-shm-usage'])
 for w in [320,360,412,430]:
  p=browser.new_page(viewport={'width':w,'height':915},has_touch=True,is_mobile=True,color_scheme='light',timezone_id='Europe/Moscow')
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto((ROOT/'app/src/main/assets/index.html').as_uri());p.evaluate("()=>{const s=Budget.demo();window.receiveFile('json',JSON.stringify(s));}");p.locator('#confirm-yes').click();p.locator('#toast').wait_for(state='hidden',timeout=12000)
  snap=lambda:p.evaluate("()=>{let s=JSON.parse(localStorage['budget.local.v1']);delete s.settings.theme;return JSON.stringify(s)}")
  expected=snap()
  for theme in ['light','dark']:
   p.locator('[data-act=tab][data-id=settings]').click();p.locator(f'[data-act=theme][data-id={theme}]').click();assert p.locator('html').get_attribute('data-theme')==theme
   tokens=p.evaluate("()=>{const s=getComputedStyle(document.documentElement);return Object.fromEntries(['bg','surface','on','muted','soft','accent','onaccent','accentsoft','hero1','herotext','herolow','danger','dangerbg','warn','warnbg'].map(k=>[k,s.getPropertyValue('--'+k).trim()]))}")
   for foreground,background in [('on','bg'),('muted','bg'),('on','surface'),('muted','surface'),('accent','soft'),('accent','accentsoft'),('onaccent','accent'),('herotext','hero1'),('herolow','hero1'),('danger','dangerbg'),('warn','warnbg')]:assert ratio(tokens[foreground],tokens[background])>=4.5,(theme,foreground,background,ratio(tokens[foreground],tokens[background]))
   for tab in ['overview','ops','calendar','analytics','settings']:
    p.locator(f'[data-act=tab][data-id={tab}]').click();assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),(w,theme,tab)
   p.locator('[data-act=tab][data-id=overview]').click();assert p.locator('.hero-value').is_visible();p.locator('[data-act=new-tx][data-id=expense]').click();assert p.locator('#modal form').is_visible();p.locator('#modal [data-act=close]').click();assert snap()==expected
   p.reload();assert p.locator('html').get_attribute('data-theme')==theme and snap()==expected
   p.locator('[data-act=tab][data-id=overview]').click();
   # Screenshots are optional and excluded from the test checkout.
   print(f'PASS {w}px {theme}: 5 tabs, action dialog, palette contrast, reload, exact demo ledger')
  p.locator('[data-act=tab][data-id=settings]').click();p.locator('[data-act=theme][data-id=system]').click();assert p.locator('html').get_attribute('data-theme')=='system';p.emulate_media(color_scheme='dark');assert p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()")=='#14191e';assert snap()==expected and not errors,errors;p.close()
 browser.close()
