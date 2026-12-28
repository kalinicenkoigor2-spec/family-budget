"""Install alongside actual stable release; use only demo data."""
import json,re,subprocess,time,xml.etree.ElementTree as ET
from pathlib import Path
out=Path('payroll-qa')
def adb(*args):return subprocess.check_output(['adb',*args],timeout=45)
def tree():
 adb('shell','uiautomator','dump','/sdcard/beta.xml')
 return ET.fromstring(adb('shell','cat','/sdcard/beta.xml'))
def wait(text):
 for i in range(12):
  try:
   r=tree()
   if text in ET.tostring(r,encoding='unicode'):return r
  except (subprocess.CalledProcessError,subprocess.TimeoutExpired,ET.ParseError):pass
  time.sleep(2)
 raise AssertionError(text)
def amounts(r):
 return sorted(re.sub(r'\s+',' ',n.get('text','')).strip() for n in r.iter('node') if '₽' in n.get('text','') and re.search(r'\d',n.get('text','')))
def start(pkg):
 adb('shell','am','force-stop',pkg)
 adb('shell','am','start','-W','-n',pkg+'/ru.familybudget.simple.MainActivity')
 time.sleep(5)
pkgs=adb('shell','pm','list','packages','-U').decode()
uids={}
for p in ['ru.familybudget.categories','ru.familybudget.categories.beta']:
 m=re.search(r'^package:'+re.escape(p)+r' uid:(\d+)\s*$',pkgs,re.M)
 assert m,p
 uids[p]=m.group(1)
assert len(set(uids.values()))==2,uids
wait('Открыть демо')
wait('Бюджет · ТЕСТ')
(out/'beta-fresh.png').write_bytes(adb('exec-out','screencap','-p'))
subprocess.check_call(['python','tests/payroll-android.py','before'])
subprocess.check_call(['python','tests/payroll-android.py','after'])
# Erase synthetic beta data only; stable retains previously saved demo.
adb('shell','am','force-stop','ru.familybudget.categories.beta')
assert 'Success' in adb('shell','pm','clear','ru.familybudget.categories.beta').decode()
time.sleep(5)
start('ru.familybudget.categories.beta')
wait('Открыть демо')
start('ru.familybudget.categories')
stable=wait('Обзор')
expected=json.loads((out/'stable-demo-amounts.json').read_text())
assert amounts(stable)==expected,(amounts(stable),expected)
(out/'stable-after-beta.png').write_bytes(adb('exec-out','screencap','-p'))
print('Separate UIDs; beta first launch independent; payroll opens; clearing beta left actual stable demo untouched.')
