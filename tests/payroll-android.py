"""Minimal actual Android UI and upgrade smoke check, no real accounts."""
import subprocess,time,sys,re,xml.etree.ElementTree as ET
from pathlib import Path
OUT=Path('payroll-qa');OUT.mkdir(exist_ok=True)
def adb(*args):return subprocess.check_output(['adb',*args])
def tree():
 adb('shell','uiautomator','dump','/sdcard/payroll-window.xml')
 return ET.fromstring(adb('shell','cat','/sdcard/payroll-window.xml'))
def click(text):
 for i in range(5):
  for n in tree().iter('node'):
   if text in (n.attrib.get('text',''),n.attrib.get('content-desc','')):
    x1,y1,x2,y2=map(int,re.findall(r'\d+',n.attrib['bounds']))
    adb('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2));time.sleep(2);return
  adb('shell','input','swipe','400','1400','400','500','350');time.sleep(1)
 raise AssertionError('Visible control missing: '+text)
def screenshot(name):
 (OUT/(name+'.png')).write_bytes(adb('exec-out','screencap','-p'))
if sys.argv[1]=='before':
 click('Открыть демо')
 assert 'Обзор' in ET.tostring(tree(),encoding='unicode')
 screenshot('android-old-demo')
else:
 assert 'Обзор' in ET.tostring(tree(),encoding='unicode')
 screenshot('android-upgraded-demo')
 click('Настройки')
 # scroll to salary card and check discoverability by accessibility hierarchy
 for i in range(6):
  xml=ET.tostring(tree(),encoding='unicode')
  if 'Зарплата' in xml and 'Необязательный расчёт зарплаты' in xml:
   screenshot('android-payroll-entry');break
  adb('shell','input','swipe','400','1400','400','500','350');time.sleep(1)
 else:raise AssertionError('salary settings entry missing')
 crash=adb('logcat','-d','-b','crash').decode('utf-8','replace')
 assert 'Process: ru.familybudget.categories' not in crash
 print('Android upgrade and salary entry checked')
