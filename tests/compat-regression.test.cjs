const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const B=require('../app/src/main/assets/core.js');
const baseline={exports:{}};
const oldSource=process.env.BASELINE_CORE?require('node:fs').readFileSync(process.env.BASELINE_CORE,'utf8'):execFileSync('git',['show','1405f367d949b8729cdb3bab510e617b85f6d036:app/src/main/assets/core.js'],{encoding:'utf8'});
new Function('module','exports',oldSource)(baseline,baseline.exports);
const A=baseline.exports;
const copy=x=>JSON.parse(JSON.stringify(x));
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
test('240 independent budgets: 1200 exact forecast comparisons old and compatibility version',()=>{
 for(let i=0;i<240;i++){
  const {s,d}=fixture(i);
  const old=copy(s),current=copy(s);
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
