"""Actual Android UI and upgrade smoke check, no real accounts."""
import subprocess,time,sys,re,xml.etree.ElementTree as ET,json
from pathlib import Path
OUT=Path('payroll-qa');OUT.mkdir(exist_ok=True)
def adb(*args):return subprocess.check_output(['adb',*args],timeout=30)
def tree():
 for attempt in range(6):
  try:
   adb('shell','uiautomator','dump','/sdcard/payroll-window.xml')
   return ET.fromstring(adb('shell','cat','/sdcard/payroll-window.xml'))
  except (subprocess.CalledProcessError,subprocess.TimeoutExpired,ET.ParseError):
   if attempt==5:raise
   time.sleep(2)
def xml_text(root):return ET.tostring(root,encoding='unicode')
def visible(root):return [n.attrib.get('text','') for n in root.iter('node') if n.attrib.get('text')]
def wait_for(text,seconds=40):
 end=time.monotonic()+seconds
 last=None
 while time.monotonic()<end:
  try:
   last=tree()
   if text in xml_text(last):return last
  except (subprocess.CalledProcessError,subprocess.TimeoutExpired,ET.ParseError):pass
  time.sleep(2)
 if last is not None:print('Last visible controls:',visible(last))
 raise AssertionError('Visible screen missing: '+text)
def valid_bounds(n):
 a,b,c,d=map(int,re.findall(r'\d+',n.attrib.get('bounds','[0,0][0,0]')))
 return c>a and d>b
def tap(n):
 x1,y1,x2,y2=map(int,re.findall(r'\d+',n.attrib['bounds']))
 adb('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2));time.sleep(2)
def scroll():
 size=adb('shell','wm','size').decode()
 w,h=map(int,re.findall(r'(\d+)x(\d+)',size)[-1])
 adb('shell','input','swipe',str(w//2),str(int(h*.76)),str(w//2),str(int(h*.36)),'350');time.sleep(1)
def click(text):
 for i in range(7):
  for n in tree().iter('node'):
   if text in (n.attrib.get('text',''),n.attrib.get('content-desc','')) and valid_bounds(n):tap(n);return
  scroll()
 raise AssertionError('Visible control missing: '+text)
def screenshot(name):
 (OUT/(name+'.png')).write_bytes(adb('exec-out','screencap','-p'))
def money(root):
 return sorted(re.sub(r'\s+',' ',x).strip() for x in visible(root) if '₽' in x and re.search(r'\d',x))
def save_diagnostics(stage):
 for name,args in [('logcat',('logcat','-d','-t','1500')),('crash',('logcat','-d','-b','crash')),('window',('shell','dumpsys','activity','activities'))]:
  try:(OUT/(stage+'-'+name+'.txt')).write_bytes(adb(*args))
  except Exception:pass
 try:(OUT/(stage+'.xml')).write_text(xml_text(tree()),encoding='utf-8')
 except Exception:pass
 try:screenshot(stage+'-screen')
 except Exception:pass
stage=sys.argv[1]
try:
 if stage=='before':
  click('Открыть демо')
  root=wait_for('Обзор')
  amounts=money(root);assert amounts,'No visible demo balance'
  (OUT/'android-baseline-amounts.json').write_text(json.dumps(amounts,ensure_ascii=False),encoding='utf-8')
  screenshot('android-old-demo')
 else:
  root=wait_for('Обзор')
  after=money(root);before=json.loads((OUT/'android-baseline-amounts.json').read_text(encoding='utf-8'))
  assert before==after,('Demo amounts changed after upgrade',before,after)
  screenshot('android-upgraded-demo')
  click('Настройки')
  # Older WebViews expose off-screen HTML elements in the accessibility tree.
  # Scroll to the actual button before tapping so its bounds cannot hit the nav bar.
  size=adb('shell','wm','size').decode()
  w,h=map(int,re.findall(r'(\d+)x(\d+)',size)[-1])
  for i in range(12):
   root=tree()
   candidates=[]
   for n in root.iter('node'):
    sub=xml_text(n)
    if 'Необязательный расчёт зарплаты' in sub:
     buttons=[x for x in n.iter('node') if x.attrib.get('text')=='Открыть' or x.attrib.get('content-desc')=='Открыть']
     if buttons:candidates.append((len(sub),buttons[0]))
   if candidates:
    button=min(candidates,key=lambda x:x[0])[1]
    x1,y1,x2,y2=map(int,re.findall(r'\d+',button.attrib.get('bounds','[0,0][0,0]')))
    if valid_bounds(button) and y1>0 and y2<h*.82 and x1>=0 and x2<=w:
     screenshot('android-payroll-entry')
     tap(button)
     break
   scroll()
  else:raise AssertionError('Visible salary settings button missing')
  wait_for('Экспериментальная функция')
  screenshot('android-payroll-sheet')
  crash=adb('logcat','-d','-b','crash').decode('utf-8','replace')
  assert 'Process: ru.familybudget.categories' not in crash
  print('Android upgrade: exact visible ledger amounts identical; experimental section opens')
except Exception:
 save_diagnostics(stage+'-failure')
 raise
