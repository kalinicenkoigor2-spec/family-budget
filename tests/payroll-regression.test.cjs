const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const B=require('../app/src/main/assets/core.js');
const P=require('../app/src/main/assets/payroll.js');
const baseline={exports:{}};
const oldSource=execFileSync('git',['show','1405f367d949b8729cdb3bab510e617b85f6d036:app/src/main/assets/core.js'],{encoding:'utf8'});
new Function('module','exports',oldSource)(baseline,baseline.exports);
const A=baseline.exports;
const copy=x=>JSON.parse(JSON.stringify(x));
const config=(account,d)=>({enabled:false,account,start:d,salary:10000000,week:[0,480,480,480,480,480,0],advanceDay:25,salaryDay:10,advanceOffset:0,salaryOffset:1,premiumOffset:2,premium:3000,premiumBase:[],premiumFloor:0,replacedRules:[],tax:1300,dues:100,advanceCut:15,dailyVacation:200000,vacationDays:28,extraDays:3,aidPercent:10000,aidIncluded:false,includeBase:true,allowances:[{name:'Test allowance',percent:1000,prorate:true}],leaves:[],hours:{},norms:{},rates:{},actualAdvance:{},payDates:{},online:false});
let seed=12345678;
const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
function fixture(i){
 const d=B.add(B.today(),-rnd(500)),s=A.blank(),an=1+rnd(4);
 s.settings.buffer=rnd(1000000);s.settings.delayGuard=[0,3,7][i%3];s.settings.done=true;
 s.accounts=Array.from({length:an},(_,k)=>({id:'a'+k,name:'Account '+k,opening:rnd(8000000)-200000,asOf:B.add(d,-40-rnd(730)),spendable:k===0||rnd(5)!==0}));
 s.tx=Array.from({length:1+rnd(35)},(_,k)=>{let a=rnd(an),kind=['income','expense','expense',...(an>1?['transfer']:[])][rnd(an>1?4:3)];return {id:'t'+k,kind,amount:1+rnd(750000),account:'a'+a,...(kind==='transfer'?{to:'a'+((a+1)%an)}:{}),date:B.add(d,-rnd(120)),category:'Test',note:'',historical:rnd(8)===0}});
 s.adjustments=[{id:'adjust',account:'a0',date:B.add(d,-2),amount:rnd(90000)+1}];
 s.rules=Array.from({length:1+rnd(12)},(_,k)=>{let kind=rnd(4)===0?'income':'expense',amount=1+rnd(1600000),frequency=['once','weekly','monthly','yearly','custom'][rnd(5)],start=B.add(d,rnd(180)-90),acc=rnd(an);
  let r={id:'r'+k,name:'Rule '+k,kind,amount,account:'a'+acc,category:'test',note:'',start,frequency,interval:1+rnd(4),weekend:['none','prev','next'][rnd(3)],salary:kind==='income'&&rnd(2)===0,enabled:rnd(8)!==0,remind:0};
  if(kind==='income'&&rnd(3)===0)r.minimum=rnd(amount+1);
  if(kind==='expense'&&an>1&&s.accounts[acc].spendable&&rnd(5)===0)r.to='a'+((acc+1)%an);
  if(rnd(4)===0)r.end=B.add(start,rnd(100));
  if(r.frequency==='once'&&r.enabled&&rnd(3)===0)s.overrides[r.id+':'+start]={date:B.add(start,rnd(7)-3),amount:1+rnd(500000),...(rnd(5)===0?{skip:true}:{})};
  return r;
 });
 if(i%3===0)s.loans=[{id:'loan',name:'Test loan',principal:5000000,rate:'12.00',payment:250000,date:B.add(d,10),extras:[]}];
 if(i%4===0)s.goals=[{id:'goal',name:'Test goal',target:10000000,saved:200000,monthly:100000}];
 return {d,s:A.validate(s)};
}
test('240 independent budgets: 1200 exact forecast comparisons old and new, salary disabled',()=>{
 for(let i=0;i<240;i++){
  const {s,d}=fixture(i);
  const old=copy(s),current=copy(s);
  current.settings.payroll=config('a0',d);
  const v=B.validate(current),before=JSON.stringify(v);
  for(const mode of ['auto','income','salary','30','guard']){
   assert.deepStrictEqual(B.calc(v,d,mode),A.calc(old,d,mode),'case '+i+' '+mode);
  }
  assert.equal(JSON.stringify(v),before,'calculation mutated source '+i);
  if(i%4===0){
   assert.deepStrictEqual(B.budgetView(v,d),A.budgetView(old,d),'budget view '+i);
   assert.equal(B.csv(v),A.csv(old),'CSV '+i);
  }
 }
});
test('120 toggle cycles preserve actual ledger and recover previous plan exactly',()=>{
 const d=B.today();
 for(let i=0;i<120;i++){
  const s=B.blank();s.accounts=[{id:'a0',name:'A',opening:2000000+rnd(9000000),asOf:B.add(d,-60),spendable:true},{id:'a1',name:'B',opening:rnd(5000000),asOf:B.add(d,-60),spendable:i%2!==0}];
  s.tx=[{id:'tx',kind:'expense',amount:1+rnd(100000),date:B.add(d,-1),account:'a0',category:'Food',note:''}];
  s.adjustments=[{id:'adj',account:'a1',amount:5000,date:B.add(d,-2)}];
  s.rules=[{id:'salary-old',name:'Salary',kind:'income',amount:5000000,account:'a0',category:'Salary',note:'',start:d,frequency:'monthly',interval:1,weekend:'prev',enabled:true,salary:true},{id:'bill',name:'Bill',kind:'expense',amount:1000000,account:'a0',category:'Rent',note:'',start:B.add(d,3),frequency:'monthly',interval:1,weekend:'none',enabled:true}];
  const old=B.validate(s),base=A.budgetView(old,d);let v=copy(old);
  v.settings.payroll={...config('a0',d),enabled:true,salary:1000000+rnd(10000000),premium:rnd(6000),replacedRules:['salary-old']};
  v=B.validate(v);P.sync(v,d);v=B.validate(v);
  assert.deepStrictEqual(v.accounts,old.accounts);assert.deepStrictEqual(v.tx,old.tx);assert.deepStrictEqual(v.adjustments,old.adjustments);assert.equal(B.calc(v,d).total,A.calc(old,d).total);
  assert.ok(!B.instances(v,d,B.add(d,90)).some(o=>o.ruleId==='salary-old'));
  const restored=B.validate(JSON.parse(JSON.stringify(v)));assert.deepStrictEqual(restored,v);
  restored.settings.payroll.enabled=false;P.sync(restored,d);
  assert.deepStrictEqual(restored.rules,old.rules);assert.deepStrictEqual(restored.tx,old.tx);assert.deepStrictEqual(restored.accounts,old.accounts);assert.deepStrictEqual(B.budgetView(restored,d),base);
 }
});
test('old JSON archives survive 120 migrations with byte-equivalent canonical data',()=>{
 for(let i=0;i<120;i++){const {s}=fixture(i);assert.deepStrictEqual(B.validate(JSON.parse(JSON.stringify(s))),s);}
});
test('experimental settings survive encrypted backup and wrong password fails',async()=>{
 globalThis.window={};require('../app/src/main/assets/backup.js');
 const d=B.today(),s=B.blank();s.accounts=[{id:'a0',name:'Synthetic',opening:5000000,asOf:d,spendable:true}];
 s.settings.payroll={...config('a0',d),enabled:true,payDates:{},premiumFloor:3000};let v=B.validate(s);P.sync(v,d);v=B.validate(v);
 const data=JSON.stringify(v),encrypted=await window.BackupFile.encrypt('synthetic-test-password',data);
 assert.ok(!encrypted.includes('Synthetic'));
 const decrypted=await window.BackupFile.decrypt('synthetic-test-password',encrypted);assert.equal(decrypted,data);assert.deepStrictEqual(B.validate(JSON.parse(decrypted)),v);
 await assert.rejects(window.BackupFile.decrypt('invalid-test-password',encrypted));
 delete globalThis.window;
});
test('vacation gap reduces safe daily limit rather than inflating factual balance',()=>{
 const d='2027-07-01',s=B.blank();s.accounts=[{id:'a0',name:'Synthetic',opening:8000000,asOf:d,spendable:true}];
 s.rules=[{id:'bill',name:'Bill',kind:'expense',amount:2000000,account:'a0',category:'Rent',note:'',start:'2027-07-15',frequency:'monthly',interval:1,weekend:'none',enabled:true}];
 s.settings.payroll={...config('a0',d),enabled:true,premiumFloor:10000,actualAdvance:{'2027-06':4000000}};
 let plain=B.validate(s),leave=copy(plain);leave.settings.payroll.leaves=[{id:'vac',from:'2027-07-05',to:'2027-07-18',pay:'2027-07-01',aid:true,aidPay:'2027-07-01'}];leave=B.validate(leave);
 P.sync(plain,d);P.sync(leave,d);
 const normal=B.budgetView(plain,d),vac=B.budgetView(leave,d);
 assert.equal(normal.forecast.total,vac.forecast.total);assert.ok(vac.recommendation.cap<=normal.recommendation.cap);
 assert.ok(P.impact(leave.settings.payroll,d,'2027-10-01').length>=3);
 assert.equal(leave.tx.length,0);
});
