const {test}=require('node:test');
const assert=require('node:assert/strict');
const B=require('../app/src/main/assets/core.js');
test('Empty data, integer money and safe opening balance',()=>{
  const s=B.blank();
  assert.equal(B.parse('123,45'),12345);
  assert.equal(B.calc(s,'2026-01-01').total,0);
  s.accounts.push({id:'test',name:'Test account',opening:1000000,asOf:'2026-01-01',spendable:true});
  const result=B.calc(s,'2026-01-01','30');
  assert.equal(result.total,1000000);
  assert.ok(result.cap>=0 && result.cap*30<=result.total);
});
test('Demo contains no user records',()=>{
  const s=B.demo();
  assert.ok(s.accounts.every(a=>a.id.startsWith('demo-')));
  assert.ok(B.calc(s,B.today()).total>0);
});
