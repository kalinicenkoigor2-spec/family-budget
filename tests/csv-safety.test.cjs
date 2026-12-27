const B=require('../app/src/main/assets/core.js'),assert=require('node:assert/strict'),test=require('node:test');
const D=B.today(),A=(id,name,opening=1000000)=>({id,name,opening,asOf:B.add(D,-10),spendable:true});
const T=(id,account,amount=12345,extra={})=>({id,date:D,kind:'expense',account,amount,category:'test',note:'',historical:false,...extra});
const state=(accounts,tx=[])=>B.validate({...B.blank(),accounts,tx});
const empty=s=>B.validate({...s,tx:[]});
test('Versioned CSV has stable source and destination account IDs, including identical names',()=>{
 const s=state([A('a','Same'),A('b','Same'),A('c','Renamed')],[T('x','b'),T('y','b',500,{kind:'transfer',to:'a'})]);
 const q=B.importCsv(empty(s),B.csv(s),'a');
 assert.equal(q.count,2);assert.equal(q.ambiguous,0);assert.equal(q.state.tx[0].account,'b');assert.equal(q.state.tx[1].account,'b');assert.equal(q.state.tx[1].to,'a');
 assert.deepEqual(B.calc(q.state).balances,B.calc(s).balances);
 assert.equal(B.importCsv(q.state,B.csv(s),'a').count,0);
});
test('Stable IDs survive account rename and do not get replaced by a name match',()=>{
 const s=state([A('a','Old'),A('b','Another')],[T('x','a')]);
 const q=B.importCsv(state([A('a','New'),A('b','Old')]),B.csv(s),'b');
 assert.equal(q.state.tx[0].account,'a');
});
test('Legacy CSV with ambiguous source or destination names is skipped and reported, without a guessed debit',()=>{
 const s=state([A('a','Same'),A('b','Same'),A('c','Unique')]);
 const q=B.importCsv(s,'date;kind;amount;account;to_account;id\n'+D+';expense;12.34;Same;;x\n'+D+';transfer;50;Unique;Same;y\n'+D+';expense;8;Unique;;z','a');
 assert.equal(q.ambiguous,2);assert.equal(q.skipped,2);assert.equal(q.count,1);assert.equal(q.state.tx[0].account,'c');
 assert.equal(B.calc(q.state).balances.a,1000000);assert.equal(B.calc(q.state).balances.b,1000000);
});
test('Legacy and v2 unknown names still use chosen account, unique names still match; unmatched transfers skipped',()=>{
 const s=state([A('a','Known'),A('b','Another')]);
 const q=B.importCsv(s,'date;kind;amount;account;to_account\n'+D+';expense;50;Unknown;\n'+D+';expense;25;Known;\n'+D+';transfer;10;Known;Missing','b');
 assert.equal(q.count,2);assert.equal(q.skipped,1);assert.equal(q.state.tx[0].account,'b');assert.equal(q.state.tx[1].account,'a');
 const v2=state([A('old','Known')],[T('x','old')]);
 assert.equal(B.importCsv(s,B.csv(v2),'b').state.tx[0].account,'a');
});
test('Existing internal transaction ID with changed amount/date/kind/account/note/transfer destination is reported, not overwritten',()=>{
 const s=state([A('a','A'),A('b','B'),A('c','C')],[T('x','a')]);
 const changed=[{amount:12346},{date:B.add(D,-1)},{kind:'income'},{account:'b'},{note:'different'},{kind:'transfer',to:'c'}];
 for(const p of changed){
 const altered=state(s.accounts,[{...s.tx[0],...p}]);const q=B.importCsv(s,B.csv(altered),'a');
 assert.equal(q.conflicts,1,JSON.stringify(p));assert.equal(q.count,0);assert.equal(q.skipped,1);assert.deepEqual(q.state,s);
 }
 const same=B.importCsv(s,B.csv(s),'b');assert.equal(same.conflicts,0);assert.equal(same.skipped,1);
});
test('Same ID conflict on old CSV is reported, never double-charged',()=>{
 const s=state([A('a','A')],[T('x','a')]);
 const q=B.importCsv(s,'date;kind;amount;account;category;id\n'+D+';expense;123.46;A;test;x','a');
 assert.equal(q.conflicts,1);assert.equal(q.count,0);assert.deepEqual(q.state,s);
});
test('Spreadsheet formula prefixes escaped reversibly in every text column, including source IDs and account IDs',()=>{
 for(const value of ['=1+1','+1','-1','@test','\tplain','\nplain','\rplain','  =1','\uFEFF@foo','＝1','＋1','－1','＠foo',"'=literal","''literal","'normal",'normal','two;fields\n"quoted"','\u0001=1']){
  const s=state([A('-a','=Account'),A('b','@Target')],[T('-tx','-a',1,{note:value,category:'+Cat',name:'-Name',sourceId:'@source'}),T('y','-a',1,{kind:'transfer',to:'b'})]);
  const csv=B.csv(s),r=B.rows(csv),cell=r[1][6];
  if(value==='normal'||value==='two;fields\n"quoted"')assert.equal(cell,value);
  else assert.equal(cell,"'"+value,JSON.stringify(value));
  assert.equal(r[1][3],"'=Account");assert.equal(r[1][5],"'+Cat");assert.equal(r[1][7],"'-Name");assert.equal(r[1][8],"'-tx");assert.equal(r[1][10],"'@source");assert.equal(r[1][11],"'-a");assert.equal(r[2][4],"'@Target");
  const q=B.importCsv(empty(s),csv,'b');assert.equal(q.count,2);assert.equal(q.state.tx[0].note,value);assert.equal(q.state.tx[0].category,'+Cat');assert.equal(q.state.tx[0].name,'-Name');assert.equal(q.state.tx[0].sourceId,'@source');assert.equal(q.state.tx[0].account,'-a');
  assert.deepEqual(B.calc(q.state).balances,B.calc(s).balances);
 }
});
test('Third party legacy notes are not unescaped; newline and whitespace retained for v2',()=>{
 const s=state([A('a','A')]);
 const q=B.importCsv(s,'date;kind;amount;account;description\n'+D+';expense;5;A;"\'=1+1"','a');
 assert.equal(q.state.tx[0].note,"'=1+1");
 const x=state(s.accounts,[T('x','a',5,{note:'  text  \n'})]);
 assert.equal(B.importCsv(s,B.csv(x),'a').state.tx[0].note,'  text  \n');
});
test('200 randomized renamed/duplicate-name transfers or expenses preserve account balances and reimport is idempotent',()=>{
 let seed=777;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
 for(let i=0;i<200;i++){
  const accounts=Array.from({length:3},(_,k)=>A('a'+k,k===2?'Unique':'Duplicate',1000000));
  const records=Array.from({length:1+rnd(20)},(_,k)=>{const a=rnd(3),t=rnd(2);return T('t'+k,'a'+a,rnd(50000)+1,{sourceId:'s'+k,...(t?{kind:'transfer',to:'a'+((a+1+rnd(2))%3)}:{}),note:k%3?'General':'=1+1'})});
  const s=state(accounts,records),base=state(accounts.map(a=>({...a,name:a.name+' renamed'})));
  const q=B.importCsv(base,B.csv(s),'a2');assert.equal(q.count,records.length);assert.equal(q.conflicts,0);assert.equal(q.ambiguous,0);assert.deepEqual(B.calc(q.state).balances,B.calc(s).balances);
  const retry=B.importCsv(q.state,B.csv(s),'a2');assert.equal(retry.count,0);assert.equal(retry.skipped,records.length);assert.equal(retry.conflicts,0);
 }
});
