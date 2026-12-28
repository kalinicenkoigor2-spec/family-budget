"""Actual Android UI and upgrade smoke check, no real accounts."""
import subprocess,time,sys,re,xml.etree.ElementTree as ET,json
from pathlib import Path
OUT=Path('compat-qa');OUT.mkdir(exist_ok=True)
def adb(*args):return subprocess.check_output(['adb',*args],timeout=30)
def tree():
 for attempt in range(4):
  try:
   adb('shell','rm','-f','/sdcard/payroll-window.xml')
   adb('shell','uiautomator','dump','/sdcard/payroll-window.xml')
   return ET.fromstring(adb('shell','cat','/sdcard/payroll-window.xml'))
  except (subprocess.CalledProcessError,subprocess.TimeoutExpired,ET.ParseError):
   if attempt==3:raise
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
  wait_for('Счета')
  screenshot('android-settings')
  click('Обзор')
  wait_for('Можно ещё потратить сегодня')
  click('Как рассчитан лимит')
  wait_for('Закрыть')
  screenshot('android-limit-details')
  click('Закрыть')
  root=wait_for('Можно ещё потратить сегодня')
  assert money(root)==before,'Ledger amounts changed after navigation and dialog'
  crash=adb('logcat','-d','-b','crash').decode('utf-8','replace')
  assert 'Process: ru.familybudget.categories' not in crash
  print('Android upgrade: exact visible ledger amounts identical; settings and budget dialog open and close')
except Exception:
 save_diagnostics(stage+'-failure')
 raise
