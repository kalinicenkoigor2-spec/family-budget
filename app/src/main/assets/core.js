(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Budget=api})(this,function(){
'use strict';
const P=typeof module!=='undefined'&&module.exports?require('./payroll.js'):globalThis.Payroll;
const DAY=86400000, MAX=10000000000;
const dict=()=>Object.create(null), fail=s=>{throw Error(s)};
const checked=n=>Number.isSafeInteger(n)?n:fail('Суммы архива слишком велики для точного расчёта. Исходные данные не изменены.');
const plus=(a,b)=>checked(a+b);
const rawDate=s=>{if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s))return NaN;let t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:NaN;};
const validDate=s=>typeof s==='string'&&/^20/.test(s)&&Number.isFinite(rawDate(s));
const iso=t=>new Date(t).toISOString().slice(0,10);
const today=()=>{const t=new Date();return [t.getFullYear(),t.getMonth()+1,t.getDate()].map(x=>String(x).padStart(2,'0')).join('-')};
const add=(s,n)=>iso(rawDate(s)+n*DAY), diff=(a,b)=>Math.round((rawDate(b)-rawDate(a))/DAY);
const uid=()=>globalThis.crypto&&typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
function parse(x){const s=String(x).trim().replace(/[\s\u00a0\u202f₽]/g,'').replace(',','.'); if(!/^-?\d+(?:\.\d{1,2})?$/.test(s))fail('Введите сумму в рублях, не более двух знаков после запятой');const sign=s[0]==='-'?-1:1;const a=s.replace('-','').split('.');const n=sign*(Number(a[0])*100+Number((a[1]||'').padEnd(2,'0')));if(!Number.isSafeInteger(n)||Math.abs(n)>MAX)fail('Сумма вне диапазона');return n}
function decimal(n){return (n<0?'-':'')+Math.floor(Math.abs(n)/100)+'.'+String(Math.abs(n)%100).padStart(2,'0')}
function money(n){if(!Number.isSafeInteger(n))return '—';const parts=decimal(n).split('.');return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,' ')+','+parts[1]+' ₽'}
const defaultCategories=Object.freeze(['Продукты','Автомобиль','Топливо','Ребёнок','Аптека','Бытовые расходы','Одежда','Развлечения','Коммунальные услуги','Кредиты','Ипотека','Связь','Зарплата','Пособия','Прочее']);
const categoryKey=s=>s.trim().replace(/\s+/gu,' ').normalize('NFC').toLocaleLowerCase('ru').replace(/ё/g,'е');
function categoryName(s){
 if(typeof s!=='string')fail('Введите название категории');
 const n=s.trim().replace(/\s+/gu,' ').normalize('NFC');
 if(!n||n.length>100||/[\u0000-\u001f\u007f]/u.test(n))fail('Название категории: от 1 до 100 символов');
 return n;
}
const defaultIncomeCategories=Object.freeze(['Зарплата','Аванс','Премия','Пособия','Подработка','Возврат','Подарок','Прочее']);
function categoryList(state,kind='expense'){
 const key=kind==='income'?'incomeCategories':'categories';
 return [...new Set([...(state[key]??(kind==='income'?defaultIncomeCategories:defaultCategories)),...state.rules.filter(r=>r.kind===kind).map(r=>r.category),...state.tx.filter(t=>t.kind===kind).map(t=>t.category)].filter(n=>typeof n==='string'&&n.trim()))];
}
function changeCategory(state,oldName,value,kind='expense'){
 if(!['income','expense'].includes(kind))fail('Неверный тип категории');
 const key=kind==='income'?'incomeCategories':'categories', name=categoryName(value), all=categoryList(state,kind);
 if(oldName!==null&&!all.includes(oldName))fail('Категория не найдена');
 if(name===oldName)return;
 if(all.some(c=>c!==oldName&&categoryKey(c)===categoryKey(name)))fail('Такая категория уже есть');
 const categories=state[key]??(kind==='income'?defaultIncomeCategories:defaultCategories);
 if(oldName===null||!categories.includes(oldName)){
  if(categories.length>=500)fail('Достигнут предел списка: 500 категорий');
  state[key]=[...categories,name];
 }else state[key]=categories.map(c=>c===oldName?name:c);
 if(oldName!==null)for(const group of [state.tx,state.rules])for(const entry of group)
  if(entry.kind===kind&&entry.category===oldName)entry.category=name;
}
const blank=()=>({v:1,categories:[...defaultCategories],incomeCategories:[...defaultIncomeCategories],accounts:[],tx:[],adjustments:[],rules:[],overrides:{},goals:[],loans:[],settings:{buffer:0,delayGuard:0,mode:'auto',theme:'system',done:false}});
function validate(src){
 if(!src||src.v!==1)fail('Неподдерживаемая версия архива');
 const dst=blank(), ids=new Set(), links=new Set();
 const str=(s,max=250)=>typeof s==='string'&&s.length<=max?s:fail('Некорректный текст в данных');
 const id=s=>typeof s==='string'&&/^[a-zA-Z0-9._:-]{1,140}$/.test(s)&&!['__proto__','constructor','prototype'].includes(s)?s:fail('Неверный идентификатор');
 const key=s=>{s=id(s);if(ids.has(s))fail('Повтор идентификатора');ids.add(s);return s};
 const date=s=>validDate(s)?s:fail('Неверная дата');
 const num=(n,a=0,b=MAX)=>Number.isSafeInteger(n)&&n>=a&&n<=b?n:fail('Некорректная сумма или число');
 const arr=(x,max)=>Array.isArray(x)&&x.length<=max?x:fail('Неверная структура архива');
 const pick=(x,set)=>set.includes(x)?x:fail('Неверный тип записи');
 const opt=(s,max)=>s==null?'':str(s,max);
 const label=s=>str(s,160).trim()||fail('Пустое название');
 for(const a of arr(src.accounts,100)){
  // A clock/timezone change or a malformed archive must not create a future
  // verification. Keep the actual ledger intact; ask for a new check instead.
  const day=today(),checked=a.checkedOn?date(a.checkedOn):null,zero=a.zeroChecks?[...new Set(arr(a.zeroChecks,20000).map(date))].sort():[];
  const invalid=!!checked&&checked>day||zero.some(d=>d>day);
  dst.accounts.push({id:key(a.id),name:label(a.name),opening:num(a.opening,-MAX),asOf:date(a.asOf),spendable:a.spendable!==false,
   ...(checked&&checked<=day?{checkedOn:checked}:{}),...(a.zeroChecks?{zeroChecks:zero.filter(d=>d<=day)}:{}),...(a.needsReview===true||invalid?{needsReview:true}:{})});
 }
 const ai=new Set(dst.accounts.map(a=>a.id)),accountBy=new Map(dst.accounts.map(a=>[a.id,a]));
 const account=s=>ai.has(s)?s:fail('Счёт не найден');
 for(const r of arr(src.rules,300)){const end=r.end?date(r.end):'';if(end&&end<date(r.start))fail('Дата окончания раньше первой даты правила');const to=r.to?account(r.to):'';if(to&&(r.kind!=='expense'||to===r.account||!accountBy.get(r.account)?.spendable))fail('План перевода: выберите источник в бюджете и другой собственный счёт');dst.rules.push({id:key(r.id),name:label(r.name),kind:pick(r.kind,['income','expense']),amount:num(r.amount,1),account:account(r.account),category:opt(r.category,100),note:opt(r.note,500),start:date(r.start),frequency:pick(r.frequency,['once','daily','weekly','monthly','yearly','custom']),interval:num(r.interval??1,1,366),weekend:pick(r.weekend??'none',['none','prev','next']),salary:r.salary===true,remind:num(r.remind??0,0,30),enabled:r.enabled!==false,...(end?{end}:{}),...(to?{to}:{}) ,...(r.minimum!=null?{minimum:r.kind==='income'?num(r.minimum,0,r.amount):fail('Минимум применяется только к доходу')}:{}),...(r.transferOrder!=null?{transferOrder:num(r.transferOrder,1,999)}:{}),...(r.id.startsWith('payroll-')&&r.payrollMonth?{payrollMonth:date(r.payrollMonth+'-01').slice(0,7)}:{})});}
 const externalIds=new Set();
 for(const t of arr(src.tx,20000)){
  const a=account(t.account), kind=pick(t.kind,['income','expense','transfer']);
  const txDate=date(t.date);if(txDate>today())fail('Фактическая операция имеет будущую дату. Для будущих операций используйте план в календаре.');
  const obj={id:key(t.id),date:txDate,kind,amount:num(t.amount,1),account:a,category:opt(t.category,100),note:opt(t.note,500),historical:t.historical===true,...(t.sourceId?{sourceId:str(t.sourceId,200)}:{})};
  if(obj.sourceId){const sourceKey=a+'\u0000'+obj.sourceId;if(externalIds.has(sourceKey))fail('Повтор ID операции из выписки');externalIds.add(sourceKey);}
  if(kind==='transfer'){obj.to=account(t.to);if(obj.to===a)fail('Выберите два разных счёта')}
  if(t.afterCheck){const ids=[...new Set(arr(t.afterCheck,2).map(account))];if(ids.some(id=>id!==a&&id!==obj.to))fail('Некорректная отметка сверки операции');if(ids.length&&!obj.historical)obj.afterCheck=ids;}
  if(t.occurrence){obj.occurrence=id(t.occurrence);if(links.has(obj.occurrence))fail('Платёж уже связан с операцией');const series=dst.rules.find(r=>r.id===obj.occurrence.slice(0,-11));if(series&&((kind==='transfer')!==!!series.to))fail('Тип операции не соответствует плану');links.add(obj.occurrence)}
  if(t.purpose!=null){if(kind!=='expense'||t.purpose!=='loanExtra'||t.occurrence)fail('Некорректное назначение операции');obj.purpose=t.purpose;}
  if(t.name)obj.name=opt(t.name,160);dst.tx.push(obj)
 }
 // Reconciliations are dated balance adjustments, never incomes or expenses.
 let adjustmentMagnitude=0;
 for(const a of arr(src.adjustments??[],20000)){
  const amount=num(a.amount,-MAX*20001,MAX*20001);
  if(!amount)fail('Нулевая корректировка');
  adjustmentMagnitude=plus(adjustmentMagnitude,Math.abs(amount));
  if(adjustmentMagnitude>1000000000000000)fail('Суммарные корректировки слишком велики для точного расчёта');
  const adjustmentDate=date(a.date);
  if(adjustmentDate>today())fail('Корректировка сверки имеет будущую дату. Проверь дату устройства или исходную резервную копию.');
  dst.adjustments.push({id:key(a.id),account:account(a.account),date:adjustmentDate,amount,...(a.reason?{reason:pick(a.reason,['historyEdit'])}:{})});
 }
 const ov=src.overrides;if(!ov||Array.isArray(ov)||typeof ov!=='object'||Object.keys(ov).length>12000)fail('Неверный список изменений');
 const ri=new Set(dst.rules.map(a=>a.id));
 for(const [k,value] of Object.entries(ov)){id(k);const sep=k.lastIndexOf(':');if(sep<0||!ri.has(k.slice(0,sep))||!validDate(k.slice(sep+1)))continue;let v={};if(value.date)v.date=date(value.date);if(value.amount!=null)v.amount=num(value.amount,1);if(value.minimum!=null){const rule=dst.rules.find(r=>r.id===k.slice(0,sep));if(rule.kind!=='income')fail('Минимум применяется только к доходу');v.minimum=num(value.minimum,0,v.amount??rule.amount);}if(value.skip)v.skip=true;if(value.historical)v.historical=true;dst.overrides[k]=v}
 const goalAccounts=new Set();
 for(const g of arr(src.goals,200)){const reserveAccount=g.reserveAccount?account(g.reserveAccount):'',deadline=g.deadline?date(g.deadline):'';if(reserveAccount&&(accountBy.get(reserveAccount).spendable||goalAccounts.has(reserveAccount)))fail('Для каждой защищённой цели нужен отдельный счёт вне расчёта');if(reserveAccount)goalAccounts.add(reserveAccount);dst.goals.push({id:key(g.id),name:label(g.name),target:num(g.target,1),saved:num(g.saved),monthly:num(g.monthly),...(reserveAccount?{reserveAccount}:{}),...(deadline?{deadline}:{})});}
 const extraLinks=new Set(),txById=new Map(dst.tx.map(t=>[t.id,t]));
 for(const l of arr(src.loans,200)){let rate=String(l.rate??'0').replace(',','.');if(!/^\d{1,3}(\.\d{1,2})?$/.test(rate)||Number(rate)>100)fail('Ставка от 0 до 100%');dst.loans.push({id:key(l.id),name:label(l.name),principal:num(l.principal),rate,payment:num(l.payment,1),date:date(l.date),end:l.end?date(l.end):'',extras:arr(l.extras??[],1000).map(e=>{const x={date:date(e.date),amount:num(e.amount,1)};if(e.txId){const id2=id(e.txId),t=txById.get(id2);if(!t||t.kind!=='expense'||t.purpose!=='loanExtra'||t.date!==x.date||t.amount!==x.amount||extraLinks.has(id2))fail('Связанное досрочное погашение не совпадает с операцией. Сначала измени запись кредита.');extraLinks.add(id2);x.txId=id2;}return x;})});}
 if(src.categories!==undefined){const cats=arr(src.categories,500).map(categoryName);if(new Set(cats.map(categoryKey)).size!==cats.length)fail('Повтор категории в архиве');dst.categories=cats;}
 if(src.incomeCategories!==undefined){const cats=arr(src.incomeCategories,500).map(categoryName);if(new Set(cats.map(categoryKey)).size!==cats.length)fail('Повтор категории доходов в архиве');dst.incomeCategories=cats;}
 else {
  // Legacy list belonged to both kinds. Keep custom names available in income
  // as well, without touching names on old operations or planned rules.
  const seen=new Set(dst.incomeCategories.map(categoryKey));
  for(const name of (src.categories||[])){
   if(!defaultCategories.includes(name)&&!seen.has(categoryKey(name))&&dst.incomeCategories.length<500){dst.incomeCategories.push(name);seen.add(categoryKey(name))}
  }
 }
 const s=src.settings||{};dst.settings={buffer:num(s.buffer??0),delayGuard:pick(s.delayGuard??0,[0,3,7]),mode:pick(s.mode??'auto',['auto','income','salary','30','guard']),theme:pick(s.theme??'system',['system','light','dark']),done:s.done===true};if(s.payroll!=null)dst.settings.payroll=P.validate(s.payroll,dst.accounts);if(s.payrollCalendar!=null)dst.settings.payrollCalendar=P.validateCalendar(s.payrollCalendar);return dst
}
function recur(r,k){
 const n=k*(r.interval||1),s=r.start;
 if(r.frequency==='once')return k===0?s:null;
 if(r.frequency==='day'||r.frequency==='daily'||r.frequency==='custom')return add(s,n);
 if(r.frequency==='weekly')return add(s,n*7);
 const y=Number(s.slice(0,4)), m=Number(s.slice(5,7))-1, d=Number(s.slice(8));
 const month=m+n*(r.frequency==='yearly'?12:1);const last=new Date(Date.UTC(y,month+1,0)).getUTCDate();
 return iso(Date.UTC(y,month,Math.min(d,last)))
}
function nominalOccurrence(r,orig){
 if(!validDate(orig)||orig<r.start)return false;
 if(r.frequency==='once')return orig===r.start;
 if(['daily','weekly','custom'].includes(r.frequency)){const n=(r.interval||1)*(r.frequency==='weekly'?7:1);return diff(r.start,orig)%n===0;}
 const a=Number(r.start.slice(0,4))*12+Number(r.start.slice(5,7)),b=Number(orig.slice(0,4))*12+Number(orig.slice(5,7));
 const n=(r.interval||1)*(r.frequency==='yearly'?12:1);return (b-a)%n===0&&recur(r,(b-a)/n)===orig;
}
function adjusted(r,s){const w=new Date(rawDate(s)).getUTCDay();if(r.weekend==='prev')return add(s,w===0?-2:w===6?-1:0);if(r.weekend==='next')return add(s,w===0?1:w===6?2:0);return s}
function instances(state,start,end,includeClosed=false,ref=today()){
 const suppress=P.suppression(state),tx=new Map(state.tx.filter(t=>t.occurrence).map(t=>[t.occurrence,t])), out=[], seen=new Set(), byRule=new Map(state.rules.map(r=>[r.id,r])),ruleIndex=new Map(state.rules.map((r,i)=>[r.id,i+1]));
 const emit=(r,orig)=>{
   const id=r.id+':'+orig;if(seen.has(id))return;seen.add(id);
   const p=state.overrides[id]||{}, linked=tx.get(id), t=linked&&linked.date<=ref&&linked.kind===(r.to?'transfer':r.kind)?linked:null, date=p.date||adjusted(r,orig);
   if(date<start||date>=end||r.enabled===false&&!includeClosed)return;
   if(suppress(r,orig)&&!t&&!p.historical&&!p.skip)return;
   if(r.end&&orig>r.end&&!(linked||p.skip||p.historical))return;
   let status=t&&(r.kind==='income'?'received':'paid')||(p.skip?'skipped':p.historical?r.kind==='income'?'received':'paid':date<ref?'late':date===ref?'expected':'planned');
   if(!includeClosed&&['paid','received','skipped'].includes(status))return;
   if(out.length>=150000)fail('Слишком много повторов в календаре. Проверьте даты начала и окончания правил.');
   out.push({id,ruleId:r.id,date,originalDate:orig,name:r.name,kind:r.kind,amount:t?.amount??p.amount??r.amount,...(r.kind==='income'&&(p.minimum!=null||r.minimum!=null)?{minimum:Math.min(t?.amount??p.amount??r.amount,p.minimum??r.minimum)}:{}),account:r.account,...(r.to?{to:r.to,transferOrder:r.transferOrder??ruleIndex.get(r.id),transferIndex:ruleIndex.get(r.id)}:{}),category:r.category,note:r.note,status,remind:r.remind||0,salary:r.salary===true})
 };
 for(const r of state.rules){
   if(r.enabled===false&&!includeClosed)continue;
   const near=add(start,-2), last=add(end,2);let k=0;
   const unit=r.frequency==='weekly'?7:r.frequency==='daily'||r.frequency==='custom'?1:0;
   if(unit)k=Math.max(0,Math.floor(diff(r.start,near)/(unit*(r.interval||1)))-1);
   if(r.frequency==='monthly'||r.frequency==='yearly'){
    const a=Number(r.start.slice(0,4))*12+Number(r.start.slice(5,7)),b=Number(near.slice(0,4))*12+Number(near.slice(5,7));
    k=Math.max(0,Math.floor((b-a)/((r.frequency==='yearly'?12:1)*(r.interval||1)))-1);
   }
   for(let j=0;j<39000;j++,k++){const d=recur(r,k);if(!d||d>last)break;if(d>=near)emit(r,d)}
 }
 for(const [id,p] of Object.entries(state.overrides)){
  if(p.date&&p.date>=start&&p.date<end){const i=id.lastIndexOf(':'),r=byRule.get(id.slice(0,i));if(r&&r.enabled!==false&&nominalOccurrence(r,id.slice(i+1)))emit(r,id.slice(i+1))}
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date)||(a.kind===b.kind?0:a.kind==='expense'?-1:1)||a.id.localeCompare(b.id))
}
// A payment is identified by its rule and ORIGINAL due date, not the bank date.
function findOccurrence(state,id){
 const i=String(id).lastIndexOf(':'), orig=String(id).slice(i+1);
 if(i<1||!validDate(orig))return null;
 const r=state.rules.find(r=>r.id===id.slice(0,i));if(!r)return null;
 const date=state.overrides[id]?.date||adjusted(r,orig);
 return instances(state,date,add(date,1),true).find(x=>x.id===id)||null
}
function openOccurrence(state,id){
 const o=findOccurrence(state,id);
 if(o&&state.tx.some(t=>t.occurrence===id&&t.kind!==(o.to?'transfer':o.kind)))fail('С планом связана операция другого типа. Сними связь в её карточке, затем подтверди настоящий платёж.');
 if(!o||state.rules.find(r=>r.id===o.ruleId)?.enabled===false||['paid','received','skipped'].includes(o.status))fail('Этот платёж уже закрыт или недоступен');
 return o
}
function confirm(state,request,date,amount,historical=false,reconcileAcknowledged=false){
 if(!validDate(date)||date>today())fail('Укажите сегодняшнюю или прошедшую дату');if(!Number.isSafeInteger(amount)||amount<=0||amount>MAX)fail('Укажите корректную сумму');
 const o=openOccurrence(state,request?.id);
 const a=state.accounts.find(a=>a.id===o.account);if(!a)fail('Счёт не найден');
 if(!historical&&!reconcileAcknowledged&&reconciliationOverlap(state,{account:a.id,to:o.to,kind:o.to?'transfer':o.kind,date}).length)fail('После сверки остатка: отметьте, что операция уже учтена, или явно подтвердите новое изменение баланса.');
 const dest=o.to?state.accounts.find(a=>a.id===o.to):null;
 if(o.to&&!dest)fail('Счёт накопления не найден');
 const t={id:uid(),date,kind:o.to?'transfer':o.kind,account:o.account,...(o.to?{to:o.to}:{}),amount,category:o.category||'',note:o.note||'',name:o.name,occurrence:o.id,historical:historical||date<a.asOf&&(!dest||date<dest.asOf)};
 if(!t.historical&&reconcileAcknowledged)acknowledgeCheckChange(state,t);
 state.tx.push(t);return t
}
const sameSeries=(t,o)=>!!t.occurrence&&t.occurrence.slice(0,-11)===o.ruleId;
function candidates(state,o){
 return state.tx.filter(t=>t.kind===(o.to?'transfer':o.kind)&&t.purpose!=='loanExtra'&&t.account===o.account&&(!o.to||t.to===o.to)&&t.date<=today()&&Math.abs(diff(t.date,o.date))<=30&&
 t.occurrence!==o.id&&(!t.occurrence||sameSeries(t,o))).sort((a,b)=>
 Number(b.amount===o.amount)-Number(a.amount===o.amount)||Number(sameSeries(b,o))-Number(sameSeries(a,o))||
 Math.abs(diff(a.date,o.date))-Math.abs(diff(b.date,o.date))).slice(0,100)
}
function link(state,request,id,replaceLink=false){
 const o=openOccurrence(state,request?.id);
 const t=state.tx.find(x=>x.id===id);
 if(!t||t.kind!==(o.to?'transfer':o.kind)||t.purpose==='loanExtra'||t.account!==o.account||o.to&&t.to!==o.to||t.date>today())fail('Эту операцию нельзя связать с платежом');
 if(t.occurrence&&(!replaceLink||!sameSeries(t,o)))fail('Операция уже связана с другим платежом');
 t.occurrence=o.id;t.name=o.name;return t
}
// Cash-only view; forecasts must never turn expected income into cash.
function cashCoverage(state,balances,plan){
 const participating=state.accounts.filter(a=>a.spendable), ids=new Set(participating.map(a=>a.id));
 const requiredBy=dict(), fundedBy=dict(), available=dict(), net=participating.reduce((n,a)=>n+(balances[a.id]||0),0);
 let required=0,funded=0,netRemaining=Math.max(0,net);
 for(const a of participating){requiredBy[a.id]=0;fundedBy[a.id]=0;available[a.id]=Math.max(0,balances[a.id]||0)}
 for(const o of plan){
  if(o.kind!=='expense'||!ids.has(o.account)||o.to&&ids.has(o.to))continue;
  required=plus(required,o.amount);requiredBy[o.account]=plus(requiredBy[o.account],o.amount);
  const amount=Math.max(0,Math.min(o.amount,available[o.account],netRemaining));
  funded+=amount;fundedBy[o.account]+=amount;available[o.account]-=amount;netRemaining-=amount;
 }
 const deficit=required-funded;
 const accounts=participating.map(a=>({id:a.id,required:requiredBy[a.id],funded:fundedBy[a.id],deficit:requiredBy[a.id]-fundedBy[a.id],remaining:available[a.id]}));
 const spendableRemaining=participating.reduce((n,a)=>n+available[a.id],0);
 // Unfunded bills are a claim on any other free money, but not a funded
 // reserve: an explicit transfer/payment must still be recorded.
 const unallocated=Math.max(0,Math.min(spendableRemaining,netRemaining)-deficit);
 const bufferTarget=state.settings.buffer||0,bufferFunded=Math.min(bufferTarget,unallocated);
 return {required,funded,deficit,percent:required?funded/required*100:100,accounts,bufferTarget,bufferFunded,bufferDeficit:bufferTarget-bufferFunded,free:unallocated-bufferFunded};
}
// All scenarios with the same date and requested occurrence horizon share
// the same immutable calendar snapshot. Never cache across edits or days.
function forecastOccurrences(state,asOf,horizonDays){
 const firstNominal=state.rules.reduce((d,r)=>r.enabled!==false&&r.start<d?r.start:d,asOf);
 const earlier=add(firstNominal,-2),start=validDate(earlier)?earlier:firstNominal;
 return instances(state,start,add(asOf,horizonDays===365?427:371),false,asOf);
}
function calc(state,asOf=today(),mode=state.settings.mode,scenario=null,options={},openOccurrences=null){
 if(!validDate(asOf))fail('Неверная дата расчёта');
 const balances=dict(), spendable=new Set(), idx=new Map(), addDays=n=>add(asOf,n);
 for(const a of state.accounts){balances[a.id]=a.asOf<=asOf?a.opening:0;idx.set(a.id,a);if(a.spendable)spendable.add(a.id)}
 let spent=0, spentTotal=0, spentBudgetTotal=0;
 for(const t of state.tx){if(t.date>asOf)continue;
  const a=idx.get(t.account);if(!a)continue;
  if(t.date===asOf&&t.kind==='expense'){spentTotal+=t.amount;if(spendable.has(a.id)){spentBudgetTotal+=t.amount;if(!t.occurrence&&t.purpose!=='loanExtra')spent+=t.amount}}
  if(t.historical)continue;const isFrom=t.date>=a.asOf;
  if(isFrom)balances[a.id]+=(t.kind==='income'?t.amount:-t.amount);
  if(t.kind==='transfer'&&idx.has(t.to)&&t.date>=idx.get(t.to).asOf)balances[t.to]+=t.amount;
 }
 // Corrections change the actual account balance only from their own date.
 for(const a of state.adjustments||[]){
  const account=idx.get(a.account);
  if(account&&a.date>=account.asOf&&a.date<=asOf)balances[a.account]=plus(balances[a.account],a.amount);
 }
 if(scenario?.account&&scenario.extra)balances[scenario.account]-=scenario.extra;
 const total=Object.values(balances).reduce(plus,0);
 const open=openOccurrences??forecastOccurrences(state,asOf,options.horizonDays);
 // A scenario moves only still-pending income, never actual receipts or bills.
 const delay=Number.isSafeInteger(options.incomeDelay)?Math.max(0,Math.min(30,options.incomeDelay)):0;
 const pending=open.filter(o=>o.kind==='expense'||o.date>=asOf).map(o=>{
  if(o.kind!=='income')return o;
  const amount=options.expectedFull===true?o.amount:Math.min(o.amount,o.minimum??o.amount);
  return {...o,expectedAmount:o.amount,amount,...(delay?{scheduledDate:o.date,date:add(o.date,delay)}:{})};
 }).sort((a,b)=>a.date.localeCompare(b.date)||(a.kind===b.kind?Number(!!b.to)-Number(!!a.to):a.kind==='expense'?-1:1)||(a.to&&b.to?(a.transferOrder??0)-(b.transferOrder??0)||(a.transferIndex??0)-(b.transferIndex??0):0)||a.id.localeCompare(b.id));
 // Late unconfirmed income is never assumed; late bills remain due today.
 const budgetPending=pending.filter(o=>spendable.has(o.account));
 const expectedReceipts=budgetPending.filter(o=>o.kind==='income'),inc=expectedReceipts.filter(o=>o.amount>0),nextIncome=expectedReceipts[0]?{...expectedReceipts[0],forecastAmount:expectedReceipts[0].amount,amount:expectedReceipts[0].expectedAmount}:null, nextForecastIncome=inc.find(o=>o.date>asOf)||null, nextSalary=inc.find(x=>x.salary&&x.date>asOf)||null;
 let days=mode==='auto'&&[30,60,90,365].includes(options.horizonDays)?options.horizonDays:Number.isSafeInteger(mode)?Math.min(180,Math.max(1,mode)):30, boundary=false;
 if(mode==='income'||mode==='salary'||mode==='guard'){const next=mode==='income'||mode==='guard'&&options.guardToIncome?nextForecastIncome:nextSalary;if(next){days=diff(asOf,next.date);boundary=true}}
 // Auto is a rolling 30/60/90-day spending plan. Protect scheduled debits after
 // that window until the first following receipt (debits precede receipts),
 // with a bounded additional 60-day look-ahead if no receipt is scheduled.
 const afterWindow=mode==='auto'?inc.find(x=>x.date>=addDays(days)):null;
 const tailDays=mode==='auto'?Math.min(days+60,afterWindow?diff(asOf,afterWindow.date):days+60):days;
 if(mode==='guard')boundary=true;
 const end=addDays(days), tailEnd=addDays(tailDays), daysToIncome=nextIncome?diff(asOf,nextIncome.date):null;
 const nextBill=budgetPending.find(o=>o.kind==='expense')||null, byDay=new Map(), startSpend=Array.from(spendable).reduce((n,k)=>plus(n,balances[k]),0), futureOpenings=new Map();
 for(const a of state.accounts)if(a.asOf>asOf){const x=futureOpenings.get(a.asOf)||[];x.push(a);futureOpenings.set(a.asOf,x)}
 for(const o of pending){const d=o.date<asOf?asOf:o.date;const x=byDay.get(d)||{expense:[],income:[]};x[o.kind].push(o);byDay.set(d,x)}
 let shortfall=null, futureShortfall=null, plannedIncome=0, plannedExpenses=0, lim=Infinity, minPure=startSpend, horizonCash=startSpend, limit=null, excludedIncome=0, tailExpenses=0;
 const applied=[], plan=[], accountPoints=[], spendPoints=[],excludedShortfalls=[], excludedSeen=new Set();let capacity=Infinity;
 const keys=Array.from(spendable);let lastPointN=-1;
 const forecast=[], b={...balances}, buffer=state.settings.buffer||0, sum=()=>Array.from(spendable).reduce((n,k)=>plus(n,b[k]||0),0), all=()=>Object.values(b).reduce(plus,0);
 const checkpoint=(d,n,label,affects=true,account=null,spendCheckpoint=false)=>{
  const raw=sum(), head=raw-buffer;
  let bad=account!=null?Math.min(head,b[account]||0):head;
  if(bad<0){const info={date:d,amount:-bad,label};if(!futureShortfall)futureShortfall=info;if(affects&&!shortfall)shortfall=info}
  if(!affects)return;
  // All checkpoints with the same number of previous spend days can
  // be compressed into a component-wise minimum (bounded memory).
  if(n!==lastPointN){accountPoints.push(keys.map(k=>b[k]||0));lastPointN=n;}
  else {const row=accountPoints[accountPoints.length-1];for(let k=0;k<keys.length;k++)row[k]=Math.min(row[k],b[keys[k]]||0);}
  const point=accountPoints.length-1;
  if(spendCheckpoint)spendPoints.push({point,n,date:d,count:applied.length});
  if(scenario){
   const needed=n===0?0:Math.max(0,scenario.floor-spent)+(n-1)*scenario.floor;
   capacity=Math.min(capacity,head-needed,b[scenario.account]||0);
  }
  minPure=Math.min(minPure,raw);horizonCash=raw;
  if(n>0){
   const h=Math.max(0,head), againstToday=Math.floor((h+spent)/n), againstLater=n>1?Math.floor(h/(n-1)):Infinity;
   const candidate=Math.min(againstToday,againstLater);
   if(candidate<lim){lim=candidate;limit={date:d,days:againstLater<againstToday?n-1:n,available:h,spentIncluded:againstLater<againstToday?0:spent,label,count:applied.length}}
  }
 };
 const maxDays=Math.max(days+1,tailDays+1,90);
 for(let i=0;i<maxDays;i++){
  const d=addDays(i), events=byDay.get(d)||{expense:[],income:[]}, inside=i<days, tail=mode==='auto'&&i>=days&&i<=tailDays, debitInside=inside||boundary&&i===days||tail;
  // Money of an account opened on a future date is not a forecast income.
  for(const a of futureOpenings.get(d)||[])b[a.id]=0;
  if(i===0){checkpoint(d,0,'Начальный остаток');for(const a of state.accounts)if(spendable.has(a.id)&&(b[a.id]||0)<0)checkpoint(d,0,'Отрицательный остаток: '+a.name,true,a.id)}
  for(const o of events.expense){
   b[o.account]=plus(b[o.account]||0,-o.amount);
   if(o.to)b[o.to]=plus(b[o.to]||0,o.amount);
   if(debitInside&&spendable.has(o.account)){const internalTransfer=!!o.to&&spendable.has(o.to);if(!internalTransfer){if(tail)tailExpenses=plus(tailExpenses,o.amount);else plannedExpenses=plus(plannedExpenses,o.amount);}const e={...o,effectiveDate:d,spendable:true,ignored:false,...(internalTransfer?{internalTransfer:true}:{}),...(tail?{tail:true}:{})};plan.push(e);applied.push(e)}
   if(spendable.has(o.account))checkpoint(d,tail?days:i,o.name,debitInside,o.account);
   else if((b[o.account]||0)<0&&!excludedSeen.has(o.account)){excludedSeen.add(o.account);excludedShortfalls.push({account:o.account,date:d,amount:-(b[o.account]||0),label:o.name});}
  }
  // Today’s allowance must be fundable NOW without today’s expected income.
  const preIncomeBudgetBalance=sum();
  if(i===0)checkpoint(d,1,'До поступления денег',inside,null,true);
  for(const o of events.income){
   const included=spendable.has(o.account),ignore=included&&(mode==='guard'||scenario?.noIncome)&&inside;
   if(!ignore)b[o.account]=plus(b[o.account]||0,o.amount);
   if(inside&&included){
    const e={...o,effectiveDate:d,spendable:spendable.has(o.account),ignored:ignore};plan.push(e);
    if(ignore)excludedIncome=plus(excludedIncome,o.amount);else{plannedIncome=plus(plannedIncome,o.amount);applied.push(e)}
   }
  }
  if(inside)checkpoint(d,i+1,'Повседневные расходы',true,null,i!==0);
  else checkpoint(d,i+1,'Прогноз остатка',false);
  forecast.push({date:d,balance:all(),budgetBalance:sum(),preIncomeBudgetBalance,safeBalance:sum()});
 }
 // A purchase on one account consumes its future headroom on every
 // checkpoint until the protection horizon. Reverse minima give the exact
 // cumulative capacity available at each daily spend checkpoint.
 const futureByAccount=dict(), suffix=keys.map(()=>Infinity);
 let j=spendPoints.length-1;
 for(let p=accountPoints.length-1;p>=0;p--){
  for(let k=0;k<keys.length;k++)suffix[k]=Math.min(suffix[k],accountPoints[p][k]);
  if(j<0||spendPoints[j].point!==p)continue;
  const {n,date:d,count}=spendPoints[j--];
  const h=suffix.reduce((a,b)=>plus(a,Math.max(0,b)),0);
  const a=Math.floor((h+spent)/n),b=n>1?Math.floor(h/(n-1)):Infinity;
  if(Math.min(a,b)<lim){lim=Math.min(a,b);limit={date:d,days:b<a?n-1:n,available:h,spentIncluded:b<a?0:spent,label:'Защита отдельных счетов',count}}
  if(n===1)for(let k=0;k<keys.length;k++)futureByAccount[keys[k]]=Math.max(0,suffix[k]);
 }
 const cap=shortfall||!Number.isFinite(lim)?0:Math.min(MAX,Math.max(0,lim)), left=Math.max(0,cap-spent);
 for(let i=0;i<forecast.length;i++){const out=Math.max(0,cap-spent)+Math.max(0,i)*cap;forecast[i].safeBalance=forecast[i].budgetBalance-out}
 const forecastReserve=Math.max(0,startSpend-minPure), coverage=cashCoverage(state,balances,plan), billReserve=coverage.required,reserve=billReserve+buffer,free=coverage.free;
 if(limit){const rows=applied.slice(0,limit.count);limit.income=rows.filter(o=>o.kind==='income'&&o.spendable).reduce((a,o)=>plus(a,o.amount),0);limit.expense=rows.filter(o=>o.kind==='expense'&&o.spendable&&!o.internalTransfer).reduce((a,o)=>plus(a,o.amount),0);delete limit.count;}
 return {futureByAccount,minPure,excludedShortfalls,uncertainIncome:expectedReceipts.filter(o=>o.expectedAmount>o.amount).map(o=>({id:o.id,date:o.date,amount:o.expectedAmount,minimum:o.amount,name:o.name,account:o.account})),scenarioFits:scenario?capacity>=0&&!shortfall:null,scenarioCapacity:scenario?(shortfall?0:Math.max(0,capacity)):null,total,reserve,billReserve,forecastReserve,coverage,buffer,startSpend,free,cap,spent,spentTotal,spentBudgetTotal,left,limit,plan,excludedIncome,days,daysToIncome,shortfall,futureShortfall,nextIncome,nextBill,balances,forecast,snapshots:{30:forecast[29].balance,60:forecast[59].balance,90:forecast[89].balance},budgetSnapshots:{30:forecast[29].budgetBalance,60:forecast[59].budgetBalance,90:forecast[89].budgetBalance},end,plannedExpenses,plannedIncome,horizonCash,tailExpenses,tailEnd,nextSalary,nextForecastIncome,lateIncome:open.filter(o=>o.kind==='income'&&o.date<asOf&&spendable.has(o.account)).map(o=>({...o}))}
}
// A descriptive spending rate, not a promise: only completed days, only
// participating accounts, and never an already scheduled mandatory payment.
function recentSpending(state,date=today()){
 const ids=new Set(state.accounts.filter(a=>a.spendable).map(a=>a.id));
 const from=add(date,-30), rows=state.tx.filter(t=>ids.has(t.account)&&t.date>=from&&t.date<date);
 const earliest=state.tx.filter(t=>ids.has(t.account)&&t.date<date).reduce((d,t)=>t.date<d?t.date:d,date);
 const first=earliest<from?from:earliest;
 const days=diff(first,date), active=new Set(rows.map(t=>t.date)).size;
 const total=rows.filter(t=>t.kind==='expense'&&!t.occurrence&&t.purpose!=='loanExtra').reduce((n,t)=>n+t.amount,0);
 // Avoid reporting a reliable rate from a few records.
 return {days,active,total,rate:days>=14&&active>=7&&total>0?Math.ceil(total/days):null,from:first};
}
// Historical spending is an estimate, never a permission to spend. Compare
// candidate predictors in chronological holdout weeks (no future leakage).
function historicalModel(state,date=today()){
 const ids=new Set(state.accounts.filter(a=>a.spendable).map(a=>a.id));
 const from=add(date,-90),entries=state.tx.filter(t=>ids.has(t.account)&&t.date<date);
 if(!entries.length)return {ready:false,reason:'no-data',days:0};
 const first=entries.reduce((d,t)=>t.date<d?t.date:d,date),last=entries.reduce((d,t)=>t.date>d?t.date:d,first);
 const start=first<from?from:first,days=diff(start,date),daily=Array(days).fill(0);
 for(const t of entries)if(t.date>=start&&t.kind==='expense'&&!t.occurrence&&t.purpose!=='loanExtra'){const i=diff(start,t.date);daily[i]=plus(daily[i],t.amount)}
 const active=daily.filter(x=>x>0).length;
 if(days<56||active<28||diff(last,date)>7||daily.slice(-14).filter(x=>x>0).length<4)return {ready:false,reason:'insufficient-history',days,active};
 const avg=a=>a.reduce(plus,0)/a.length;
 const models=[
  {id:'mean28',name:'Среднее за 4 недели',predict:a=>avg(a.slice(-28))},
  {id:'mean14',name:'Темп последних 2 недель',predict:a=>avg(a.slice(-14))},
  {id:'medianWeeks',name:'Типичная неделя',predict:a=>{const n=Math.min(6,Math.floor(a.length/7)),weeks=[];for(let i=0;i<n;i++)weeks.push(a.slice(a.length-(i+1)*7,a.length-i*7).reduce(plus,0)/7);weeks.sort((x,y)=>x-y);return (weeks[Math.floor((n-1)/2)]+weeks[Math.floor(n/2)])/2}},
  {id:'weighted',name:'Среднее с весом свежих записей',predict:a=>{const data=a.slice(-56);let w=0,t=0;data.forEach((v,i)=>{const weight=2**((i-data.length+1)/14);w+=weight;t+=v*weight});return t/w}}
 ];
 const folds=4;
 function selectModel(data){
  const scores=models.map(m=>{let errors=0;
   for(let f=folds;f>0;f--){const split=data.length-f*7,training=data.slice(0,split),actual=data.slice(split,split+7).reduce(plus,0),prediction=Math.ceil(m.predict(training))*7;errors+=Math.abs(actual-prediction)}
   return {id:m.id,name:m.name,error:Math.ceil(errors/folds),rate:Math.ceil(m.predict(data))};
  });
  const best=scores.reduce((a,b)=>b.error<a.error?b:a);
  return {scores,chosen:scores[0].error<=best.error*1.05?scores[0]:best}
 }
 const {scores,chosen}=selectModel(daily);
 // Outer rolling evaluation: model selection itself is done using earlier
 // data only. Selection errors alone must never be sold as independent test.
 let evaluation=null;
 if(days>=84){let err=0,under=0;
  for(let f=4;f>0;f--){const split=daily.length-f*7,actual=daily.slice(split,split+7).reduce(plus,0),pred=selectModel(daily.slice(0,split)).chosen.rate*7;err+=Math.abs(actual-pred);under+=Math.max(0,actual-pred)}
  evaluation={folds:4,weeklyMAE:Math.ceil(err/4),weeklyUnderestimate:Math.ceil(under/4)};
 }
 return {ready:true,days,active,folds,selected:chosen.id,name:chosen.name,rate:chosen.rate,error:chosen.error,models:scores,evaluation};
}
function projectRate(calcResult,rate){
 const todayExtra=Math.max(0,rate-calcResult.spent);
 return calcResult.forecast.map((p,i)=>{
  const prior=i===0?0:todayExtra+(i-1)*rate;
  const additional=todayExtra+i*rate;
  const balance=p.budgetBalance-additional;
  const minimum=Math.min(p.preIncomeBudgetBalance-prior-(i===0?todayExtra:0),balance);
  return {date:p.date,balance,minimum};
 });
}
// Overview totals and minimum are derived from the exact daily projection.
function projectionSummary(calcResult,rate,days=30){
 const points=projectRate(calcResult,rate).slice(0,days);
 if(!points.length)throw Error('Пустой прогноз');
 const low=points.reduce((a,b)=>b.minimum<a.minimum?b:a);
 const last=points[points.length-1];
 const extra=Math.max(0,rate-calcResult.spent)+(days-1)*rate;
 return {end:last.balance,minimum:low.minimum,minimumDate:low.date,extra, days};
}
// One recommendation: honor each independent dated constraint. The planning
// scenario is still visible, not presented as cash or guaranteed income.
const STRESS_DELAY=7, LIMIT_DAYS=90;
function budgetView(state,date=today()){
 if(!validDate(date))fail('Неверная дата расчёта');
 const open=forecastOccurrences(state,date);
 const forecast=calc(state,date,'auto',null,{},open), protection=calc(state,date,'guard',null,{guardToIncome:true},open), stress=calc(state,date,'auto',null,{incomeDelay:STRESS_DELAY},open);
 const limitPlan=calc(state,date,'auto',null,{horizonDays:LIMIT_DAYS},open);
 const nextFunding=protection.nextForecastIncome;
 // Seven-day forecast remains independent even when not used to set the limit.
 const guardDelay=[0,3,7].includes(state.settings.delayGuard)?state.settings.delayGuard:0;
 const delayGuard=guardDelay?calc(state,date,'auto',null,{horizonDays:LIMIT_DAYS,incomeDelay:guardDelay},open):limitPlan;
 const v=protection.coverage, blocked=Math.max(0,forecast.startSpend-v.funded-v.bufferFunded-v.free);
 // A purchase today must be feasible in EVERY selected scenario on the
 // same account. Each scenario permits adaptive allocation on later days.
 // Taking only the minimum of aggregate scenario caps can overstate today's
 // spend if the scenarios protect different accounts.
 const accountEnvelope=v.accounts.map(a=>({id:a.id,today:Math.max(0,Math.min(a.remaining,v.free,limitPlan.futureByAccount[a.id]??0,delayGuard.futureByAccount[a.id]??0,protection.futureByAccount[a.id]??0))}));
 const jointToday=Math.min(v.free,accountEnvelope.reduce((n,a)=>plus(n,a.today),0));
 const choices=[{id:'plan',cap:limitPlan.cap},{id:'cash',cap:Math.min(protection.cap,protection.free+forecast.spent)}];
 if(guardDelay)choices.push({id:'stress',cap:delayGuard.cap});
 choices.push({id:'joint',cap:jointToday+forecast.spent});
 const chosen=choices.reduce((a,b)=>b.cap<a.cap?b:a);
 const cap=chosen.cap, left=Math.max(0,cap-forecast.spent), over=Math.max(0,forecast.spent-cap);
 const history=recentSpending(state,date),historyModel=historicalModel(state,date), pace=(history.rate!==null&&historyModel.ready?historyModel.rate:history.rate)??cap;
 const planPoints=projectRate(forecast,cap), normalPoints=projectRate(forecast,pace), delayPoints=projectRate(stress,pace);
 const firstRisk=points=>points.slice(0,90).find(p=>p.minimum<forecast.buffer)||null;
 const byAccount=accountEnvelope.map(a=>({...a,today:Math.min(left,a.today)}));
 return {forecast,protection,stress,limitPlan,limitDays:LIMIT_DAYS,nextFunding,guardDelay,delayGuard,remainingToday:forecast.left,withoutIncomeToday:Math.min(forecast.left,protection.left,protection.free),
  recommendation:{cap,left,over,reason:chosen.id,byAccount},jointToday,history,historyModel,pace,planPoints,normalPoints,delayPoints,
  risk:{normal:firstRisk(normalPoints),delay:firstRisk(delayPoints)},blocked,stressDelay:STRESS_DELAY};
}
// Preview only. A purchase today is identical to recording an ordinary
// expense. A future purchase is an additional dated bill, before income on
// that date. No forecast writes a transaction or assumes a transfer.
function purchasePlan(state,account,amount,date=today(),asOf=today(),base=null){
 if(!validDate(date)||!validDate(asOf)||date<asOf||date>=add(asOf,LIMIT_DAYS))fail('Выбери дату в пределах ближайших 90 дней');
 if(!Number.isSafeInteger(amount)||amount<=0||amount>MAX)fail('Введите корректную сумму покупки');
 const funding=state.accounts.find(a=>a.id===account&&a.spendable&&a.asOf<=asOf);
 if(!funding)fail('Выбери счёт, участвующий в расчёте');
 const before=base??budgetView(state,asOf);
 const next=date===asOf?{...state,tx:state.tx.concat([{id:'purchase-preview',kind:'expense',account,date,amount}])}:
 {...state,rules:state.rules.concat([{id:'purchase-preview-'+uid(),name:'Проверяемая покупка',kind:'expense',account,amount,start:date,frequency:'once'}])};
 const after=budgetView(next,asOf),risk=riskOf(after);
 const todayMax=before.recommendation.byAccount.find(a=>a.id===account)?.today??0;
 return {before:before.recommendation,after:after.recommendation,todayMax,date,risk,withinToday:date===asOf&&amount<=todayMax&&!risk,
  covered:!risk,through:after.limitPlan.tailEnd};
}
function findPurchaseDate(state,account,amount,floor,asOf=today(),startOffset=0,endOffset=89,base=null){
 if(!Number.isSafeInteger(floor)||floor<0||floor>MAX)fail('Укажите минимальный дневной темп');
 if(!Number.isInteger(startOffset)||!Number.isInteger(endOffset)||startOffset<0||endOffset>89||startOffset>endOffset)fail('Неверный диапазон поиска');
 const before=base??budgetView(state,asOf);
 for(let i=startOffset;i<=endOffset;i++){
  const date=add(asOf,i),q=purchasePlan(state,account,amount,date,asOf,before);
  if(q.covered&&q.after.cap>=floor)return {date,plan:q,floor,checked:i-startOffset+1};
 }
 return {date:null,plan:null,floor,checked:endOffset-startOffset+1};
}
function yearView(state,date=today(),rate=null){
 const v=budgetView(state,date), c=calc(state,date,'auto',null,{horizonDays:365});
 rate=rate??v.recommendation.cap;
 if(!Number.isSafeInteger(rate)||rate<0||rate>MAX)fail('Некорректный дневной темп');
 const delay=v.guardDelay?calc(state,date,'auto',null,{horizonDays:365,incomeDelay:v.guardDelay}):c;
 const annualJoint=Math.min(v.protection.free,v.protection.coverage.accounts.reduce((n,a)=>plus(n,Math.max(0,Math.min(a.remaining,c.futureByAccount[a.id]??0,delay.futureByAccount[a.id]??0,v.protection.futureByAccount[a.id]??0))),0));
 const yearCap=Math.min(c.cap,delay.cap,v.protection.cap,v.protection.free+c.spent,annualJoint+c.spent,v.jointToday+c.spent);
 const points=projectRate(c,rate).slice(0,365),summary=projectionSummary(c,rate,365),months=new Map();
 points.forEach((p,i)=>{
  const key=p.date.slice(0,7),m=months.get(key)||{month:key,days:0,income:0,expense:0,saving:0,ordinary:0,minimum:Infinity};
  m.days++;m.ordinary+=i===0?Math.max(0,rate-c.spent):rate;m.end=p.balance;
  if(p.minimum<m.minimum){m.minimum=p.minimum;m.minimumDate=p.date}months.set(key,m)
 });
 for(const o of c.plan){if(o.tail)continue;const m=months.get(o.effectiveDate.slice(0,7));if(!m)continue;
  if(o.kind==='income')m.income=plus(m.income,o.amount);else if(o.internalTransfer)continue;else if(o.to)m.saving=plus(m.saving,o.amount);else m.expense=plus(m.expense,o.amount);
 }
 return {rate,dailyCap:v.recommendation.cap,yearCap,start:c.startSpend,buffer:c.buffer,days:365,through:add(date,364),tailEnd:c.tailEnd,summary,months:[...months.values()],shortfall:c.shortfall||delay.shortfall||v.protection.shortfall,limited:rate>yearCap,limit:c.limit,delay:v.guardDelay,tailExpenses:c.tailExpenses,excludedShortfalls:c.excludedShortfalls.filter(o=>o.date<=add(date,364)),uncertainIncome:c.uncertainIncome.filter(o=>o.date<=add(date,364))};
}
function goalProgress(state,g,date=today(),balances=null){
 const saved=g.reserveAccount?Math.max(0,(balances??calc(state,date).balances)[g.reserveAccount]||0):g.saved;
 const remaining=Math.max(0,g.target-saved),deadline=g.deadline||null;
 let receipts=0,nextContribution=null;
 if(deadline&&deadline>=date&&diff(date,deadline)<=365&&remaining){
  const ids=new Set(state.accounts.filter(a=>a.spendable).map(a=>a.id));
  // Do not assume overdue or same-day unconfirmed income available now.
  receipts=instances(state,add(date,1),add(deadline,1),false,date).filter(o=>o.kind==='income'&&ids.has(o.account)&&(o.minimum??o.amount)>0).length;
  if(receipts)nextContribution=Math.ceil(remaining/receipts);
 }
 const planningEnd=deadline&&deadline>=date&&diff(date,deadline)<=365?deadline:add(date,89);
 let planned=0;
 if(g.reserveAccount){const rules=state.rules.filter(r=>r.to===g.reserveAccount&&r.enabled!==false);
  if(rules.length){const earliest=rules.reduce((d,r)=>r.start<d?r.start:d,date);const from=add(earliest,-2);
   planned=instances({...state,rules},from,add(planningEnd,1),false,date).reduce((n,o)=>plus(n,o.amount),0);
  }
 }
 return {saved,remaining,deadline,receipts,nextContribution,protected:!!g.reserveAccount,planned,planningEnd,unplanned:Math.max(0,remaining-planned)};
}
function reconcile(state,accountId,target,date=today()){
 if(!validDate(date)||date>today())fail('Укажите сегодняшнюю или прошедшую дату');
 if(!Number.isSafeInteger(target)||Math.abs(target)>MAX)fail('Укажите корректный остаток');
 const a=state.accounts.find(x=>x.id===accountId);if(!a)fail('Счёт не найден');
 if(date<a.asOf)fail('Дата сверки раньше начального остатка');
 const before=calc(state,date).balances[accountId],amount=target-before;
 if(!Number.isSafeInteger(amount)||Math.abs(amount)>MAX*20001)fail('Некорректная корректировка');
 // If a device clock moved backwards, the explicit new bank check supersedes
 // future verification metadata; it never creates or removes a money entry.
 if(a.checkedOn&&a.checkedOn>today())delete a.checkedOn;
 if(a.zeroChecks)a.zeroChecks=a.zeroChecks.filter(d=>d<=today());
 if(!a.checkedOn||date>=a.checkedOn){
  if(a.checkedOn&&a.checkedOn!==date&&!(a.zeroChecks||[]).includes(a.checkedOn)&&
     !(state.adjustments||[]).some(x=>x.account===a.id&&x.date===a.checkedOn&&x.reason!=='historyEdit'))
   (a.zeroChecks??(a.zeroChecks=[])).push(a.checkedOn);
  a.checkedOn=date;delete a.needsReview;
 }
 for(const t of state.tx)if(t.date===date&&t.afterCheck?.includes(accountId)){
  t.afterCheck=t.afterCheck.filter(id=>id!==accountId);if(!t.afterCheck.length)delete t.afterCheck;
 }
 if(!amount){if(!(a.zeroChecks||[]).includes(date))(a.zeroChecks??(a.zeroChecks=[])).push(date);return null;}
 const x={id:uid(),account:accountId,date,amount};
 (state.adjustments??(state.adjustments=[])).push(x);return x;
}
function lastCheckedDate(state,account,date=today()){
 const c=state.accounts.find(a=>a.id===account);if(!c)return null;
 const latest=[...(state.adjustments||[]).filter(x=>x.account===account).map(x=>x.date),...(c.zeroChecks||[])].filter(d=>d>=c.asOf&&d<=date).reduce((max,d)=>!max||d>max?d:max,null);
 return c.checkedOn&&c.checkedOn>=c.asOf&&c.checkedOn<=date&&(!latest||c.checkedOn>latest)?c.checkedOn:latest;
}
function touches(tx,id){return !!tx&&(tx.account===id||tx.kind==='transfer'&&tx.to===id)}
function overlapsAt(tx,a,date){
 return !!tx&&!tx.historical&&touches(tx,a.id)&&tx.date>=a.asOf&&tx.date<=date&&
 !(tx.date===date&&tx.afterCheck?.includes(a.id));
}
function markAfterCheck(state,t){
 const ids=state.accounts.filter(a=>touches(t,a.id)&&t.date>=a.asOf&&lastCheckedDate(state,a.id)===t.date).map(a=>a.id);
 if(ids.length)t.afterCheck=ids;
}
function acknowledgeCheckChange(state,t){
 if(t.date===today())markAfterCheck(state,t);
 else for(const id of reconciliationOverlap(state,t)){
  const a=state.accounts.find(a=>a.id===id);if(a){a.needsReview=true;}
 }
}
function reconciliationOverlap(state,tx){
 if(!tx)return [];
 return state.accounts.filter(a=>overlapsAt(tx,a,lastCheckedDate(state,a.id)||'')).map(a=>a.id);
}
// For a historical financial edit, preserve an explicit verified balance
// by adding an auditable correction at its anchor if the user chooses.
// Do not rewrite any old transaction/adjustment implicitly.
function transactionAnchors(state,oldTx,newTx){
 const signature=t=>t?[t.date,t.kind,t.amount,t.account,t.to||'',!!t.historical].join('|'):'';
 if(signature(oldTx)===signature(newTx))return [];
 const affected=new Set([...(!oldTx||oldTx.historical?[]:reconciliationOverlap(state,oldTx)),...(!newTx||newTx.historical?[]:reconciliationOverlap(state,newTx))]);
 const out=[];
 for(const id of affected){
  const a=state.accounts.find(x=>x.id===id);
  const dates=new Set([...(state.adjustments||[]).filter(x=>x.account===id).map(x=>x.date),...(a.zeroChecks||[]),a.checkedOn].filter(d=>d&&d<=today()));
  for(const date of dates)if(overlapsAt(oldTx,a,date)||overlapsAt(newTx,a,date))out.push({account:id,date});
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.account.localeCompare(b.account));
}
function changeTransaction(state,newTx,oldId=null,handling=''){
 const oldTx=oldId?state.tx.find(t=>t.id===oldId):null;
 if(oldId&&!oldTx)fail('Операция недоступна');
 if(newTx){
  if(oldTx){
   const ids=oldTx.date===newTx.date&&!newTx.historical?(oldTx.afterCheck||[]).filter(id=>touches(newTx,id)):[];
   if(ids.length)newTx.afterCheck=ids;else delete newTx.afterCheck;
  }else if(handling==='new'){
   if(newTx.date!==today()||newTx.historical)fail('Новой операцией после сверки может быть только сегодняшняя операция');
   markAfterCheck(state,newTx);
  }
 }
 const anchors=transactionAnchors(state,oldTx,newTx);
 if(anchors.length&&!['preserve','change'].includes(handling))fail('Операция пересекается со сверкой. Выбери: сохранить сверенный остаток или изменить баланс.');
 if(newTx&&(!validDate(newTx.date)||newTx.date>today()))fail('Для будущей даты создай план в календаре');
 // Exact difference of just the edited transaction at each checked day.
 // Preserve every recorded anchor, not merely the last, without replaying
 // the whole budget for each historical correction.
 const corrections=[],running=new Map();
 function impact(t,a,date){if(!t||t.historical||t.date<a.asOf||t.date>date)return 0;return (t.account===a.id?(t.kind==='income'?t.amount:-t.amount):0)+(t.kind==='transfer'&&t.to===a.id?t.amount:0)}
 if(handling==='preserve')for(const x of anchors){
  const a=state.accounts.find(a=>a.id===x.account),delta=impact(oldTx,a,x.date)-impact(newTx,a,x.date),amount=delta-(running.get(a.id)||0);
  if(amount)corrections.push({id:uid(),account:a.id,date:x.date,amount,reason:'historyEdit'});running.set(a.id,delta);
 }
 if(oldId)state.tx=state.tx.filter(t=>t.id!==oldId);
 if(newTx)state.tx.push(newTx);
 if(handling==='preserve')(state.adjustments??(state.adjustments=[])).push(...corrections);
 else if(handling==='change')for(const x of anchors){const a=state.accounts.find(a=>a.id===x.account);if(a){a.needsReview=true;}}
 return newTx;
}
function dataHealth(state,date=today()){
 const accounts=state.accounts.filter(a=>a.spendable).map(a=>{
  const lastChange=(state.adjustments||[]).filter(x=>x.account===a.id&&x.date<=date&&x.reason!=='historyEdit').reduce((d,x)=>!d||x.date>d?x.date:d,null);
  const verified=[a.checkedOn,lastChange,...(a.zeroChecks||[])].filter(d=>d&&d>=a.asOf&&d<=date).sort().slice(-1)[0]||null;
  const reference=verified||a.asOf;
  return {id:a.id,verified,lastChange,days:verified?diff(verified,date):null,needsReview:!!a.needsReview,stale:!!a.needsReview||diff(reference,date)>7};
 });
 return {accounts,stale:accounts.filter(a=>a.stale).length};
}
// A versioned CSV dialect adds stable local account IDs and reversible
// spreadsheet-safe text escaping. Legacy/third-party CSV remains supported.
const sheetPrefix=s=>/^[\s\u0000-\u001f\u007f\ufeff]*[=+\-@＝＋－＠]|^[\t\r\n']/.test(s);
const csvProtect=x=>{const s=String(x??'');return sheetPrefix(s)?"'"+s:s};
const csvUnprotect=s=>s.startsWith("'")&&sheetPrefix(s.slice(1))?s.slice(1):s;
function csv(state){
 const fields=['Дата операции','Тип','Сумма','Счёт','На счёт','Категория','Описание','Название','ID','Учтено в начальном остатке','ID источника','familybudget_account_id','familybudget_to_account_id','familybudget_csv_version'];
 const q=x=>'"'+csvProtect(x).replace(/"/g,'""')+'"', ac=new Map(state.accounts.map(a=>[a.id,a.name]));
 return '\uFEFF'+[fields,...state.tx.map(t=>[t.date,t.kind,decimal(t.amount),ac.get(t.account),ac.get(t.to)||'',t.category,t.note,t.name,t.id,t.historical?'1':'0',t.sourceId||'',t.account,t.to||'','2'])].map(row=>row.map(q).join(';')).join('\r\n')
}
function rows(s){
 s=s.replace(/^\uFEFF/,'');let c=0,semi=0,tab=0,quote=false;
 for(const x of s){if(x==='"')quote=!quote;if(!quote){if(x==='\n'||x==='\r')break;if(x===',')c++;if(x===';')semi++;if(x==='\t')tab++}}
 const sep=tab>Math.max(c,semi)?'\t':semi>c?';':',', data=[];let row=[], cell='';quote=false;
 for(let i=0;i<s.length;i++){const ch=s[i];if(quote){if(ch==='"'&&s[i+1]==='"'){cell+='"';i++}else if(ch==='"')quote=false;else cell+=ch}
 else if(ch==='"'&&!cell){quote=true}else if(ch===sep){row.push(cell);cell=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&s[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))data.push(row);row=[];cell=''}else cell+=ch}
 if(quote)fail('Незакрытые кавычки в CSV');row.push(cell);if(row.some(Boolean))data.push(row);return data
}
function importCsv(src,body,accountId,allHistorical=false,reconcileAcknowledged=false){
 if(typeof body!=='string'||body.length>12000000)fail('CSV слишком большой');
 const st=validate(src), a=st.accounts.find(a=>a.id===accountId);if(!a)fail('Сначала создайте счёт');
 const data=rows(body), h=(data.shift()||[]).map(x=>x.trim().toLowerCase().replace(/[- ]/g,'_')), index=(...names)=>names.map(n=>h.indexOf(n)).find(n=>n>=0)??-1;
 const columns={date:index('дата_операции','дата','date','booking_date'),kind:index('тип','type','kind'),amount:index('сумма','amount','value'),account:index('счёт','счет','account'),to:index('на_счёт','на_счет','to_account','target_account'),category:index('категория','category','main_category'),sub:index('subcategory'),note:index('описание','description','note','memo'),name:index('название','name','title'),id:index('id','transaction_id','operation_id'),sourceId:index('id_источника','source_id'),old:index('учтено_в_начальном_остатке','historical'),currency:index('валюта','currency'),fbAccount:index('familybudget_account_id'),fbTo:index('familybudget_to_account_id'),fbVersion:index('familybudget_csv_version')};
 if(columns.date<0||columns.amount<0)fail('Не найдены столбцы «Дата» и «Сумма»');
 const existing=new Map(st.tx.map(t=>[t.id,t])),have=new Set(existing.keys()), external=new Map(st.tx.filter(t=>t.sourceId).map(t=>[t.account+'\u0000'+t.sourceId,t])), slots=new Map(),legacySlots=new Map(),imported=new Map(), signature=t=>JSON.stringify([t.date,t.kind,t.amount,t.account,t.to||'',t.category||'',t.note||'']);
 const byId=new Map(st.accounts.map(x=>[x.id,x])),byName=new Map();
 for(const x of st.accounts){const group=byName.get(x.name)||[];group.push(x);byName.set(x.name,group)}
 // A matching stable ID wins even after renaming an account. Legacy names
 // are usable only when unambiguous. Unknown source names use the chosen
 // default account as before; unknown transfer destinations are skipped.
 const ambiguousAccount=Symbol('ambiguous account');
 function resolveAccount(id,name,fallback=null){
  if(id&&byId.has(id))return byId.get(id);
  const group=byName.get(name)||[];
  if(group.length>1)throw ambiguousAccount;
  return group[0]||fallback;
 }
 for(const t of st.tx){let k=signature(t);slots.set(k,(slots.get(k)||0)+1);if(!t.sourceId)legacySlots.set(k,(legacySlots.get(k)||0)+1)}
 let count=0,skipped=0,conflicts=0,ambiguous=0,overlap=0,preview=[],addedExternal=new Map(),quarantine=new Set();
 for(const row of data){
  const ownV2=columns.fbAccount>=0&&columns.fbTo>=0&&columns.fbVersion>=0&&row[columns.fbVersion]==='2';
  const string=k=>ownV2?csvUnprotect(row[columns[k]]??''):(row[columns[k]]??'').trim();
  const g=k=>string(k).trim();
  try{
   let d=g('date');const match=d.match(/^(\d{1,2})[./](\d{1,2})[./](20\d{2})$/);if(match)d=match[3]+'-'+match[2].padStart(2,'0')+'-'+match[1].padStart(2,'0');else if(/^20\d\d-\d\d-\d\d[T ]/.test(d))d=d.slice(0,10);
   if(!validDate(d)||d>today())throw 0;
   const curr=g('currency').toUpperCase();if(curr&&!['RUB','RUR','₽','РУБ'].includes(curr))throw 0;
   const n=parse(g('amount'));if(!n)throw 0;
   const k=g('kind').toLowerCase();let type=k?['income','in','доход','поступление'].includes(k)?'income':['expense','out','расход','трата'].includes(k)?'expense':['transfer','перевод'].includes(k)?'transfer':null:n<0?'expense':'income';if(!type)throw 0;
   const from=resolveAccount(ownV2?g('fbAccount'):'',g('account'),a), to=type==='transfer'?resolveAccount(ownV2?g('fbTo'):'',g('to')):null;if(type==='transfer'&&(!to||to.id===from.id))throw 0;
   let t={id:uid(),date:d,kind:type,amount:Math.abs(n),account:from.id,category:(string('sub')||string('category')).slice(0,100),note:string('note').slice(0,500),name:string('name').slice(0,160),historical:allHistorical===true||g('old')==='1'||d<from.asOf&&(type!=='transfer'||d<to.asOf)};if(to&&type==='transfer')t.to=to.id;
   const sig=signature(t),externalId=g('sourceId')||g('id'),externalKey=externalId?from.id+'\u0000'+externalId:'';
   if(externalId.length>200)throw 0;
   if(g('id')&&existing.has(g('id'))){
    // Same internal ID but conflicting amount/date/account/etc. is not an
    // ordinary duplicate. Preserve the existing transaction and warn.
    const prior=existing.get(g('id'));
    if(signature(prior)!==sig||(ownV2&&(prior.name||'')!==(t.name||'')))conflicts++;
    skipped++;continue;
   }
   if(externalKey&&quarantine.has(externalKey)){skipped++;continue}
   if(externalKey&&external.has(externalKey)){
    if(signature(external.get(externalKey))!==sig){
     conflicts++;quarantine.add(externalKey);
     const previous=addedExternal.get(externalKey);
     if(previous){st.tx=st.tx.filter(tx=>tx.id!==previous.id);count--;skipped++;if(!previous.historical&&reconciliationOverlap(st,previous).length)overlap--;addedExternal.delete(externalKey)}
    }
    skipped++;continue
   }
   if(externalKey){
    external.set(externalKey,t);t.sourceId=externalId;
    if((legacySlots.get(sig)||0)>0){legacySlots.set(sig,legacySlots.get(sig)-1);skipped++;continue}
   }else{const seen=(imported.get(sig)||0)+1;imported.set(sig,seen);if(seen<=(slots.get(sig)||0)){skipped++;continue}}
   if(!t.historical&&reconciliationOverlap(st,t).length)overlap++;
   st.tx.push(t);if(externalKey)addedExternal.set(externalKey,t);count++;
  }catch(e){if(e===ambiguousAccount)ambiguous++;skipped++}
 }
 preview=st.tx.filter(t=>!have.has(t.id)).slice(0,5);
 if(overlap&&!reconcileAcknowledged)fail('В выписке '+overlap+' операций за даты, пересекающиеся со сверкой. Выбери «уже включены в остатки» или явно подтверди, что это новые списания/поступления.');
 if(reconcileAcknowledged)for(const t of st.tx)if(!have.has(t.id)&&!t.historical)acknowledgeCheckChange(st,t);
 return {state:validate(st),count,skipped,conflicts,ambiguous,overlap,preview}
}
function loanAmortization(l,extra=0,date=today()){
 const rate=parse(l.rate), denominator=120000n, first=l.date<date?date:l.date;
 function sim(principal){let p=BigInt(Math.max(0,principal)),interest=0n,n=0;const due={start:first,frequency:'monthly',interval:1};
  while(p>0n&&n<600){const i=(p*BigInt(rate)+denominator/2n)/denominator, paid=BigInt(l.payment);if(paid<=i)return null;interest+=i;p=p+i>paid?p+i-paid:0n;n++}
  return p===0n?{months:n,interest:Number(interest),finish:n?recur(due,n-1):date}:null
 }
 const base=sim(l.principal), next=sim(l.principal-Math.max(0,extra));
 return {months:next?.months??null,interest:next?.interest??null,finish:next?.finish??null,saving:base&&next?base.interest-next.interest:null};
}
// The same recommendation used on the dashboard is the sole spending
// authority in simulations. Hypothetical debt debits are not ordinary spend.
function afterExtra(state,account,extra,date,noIncome=false){
 const next={...state,rules:noIncome?state.rules.filter(r=>r.kind!=='income'):state.rules,adjustments:state.adjustments||[]};
 if(extra)next.adjustments=next.adjustments.concat([{id:'preview-extra',account,date,amount:-extra}]);
 return budgetView(next,date);
}
function riskOf(v){return [v.limitPlan.shortfall,v.protection.shortfall,v.delayGuard.shortfall].filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date))[0]||null}
function fitsExtra(v,floor){return !riskOf(v)&&v.recommendation.cap>=floor}
function maxExtra(v,account,principal){
 if(riskOf(v))return 0;
 return Math.max(0,Math.min(principal,v.protection.free,...[v.limitPlan,v.protection,v.delayGuard].flatMap(c=>[c.minPure-c.buffer,c.futureByAccount[account]??0])));
}
function loan(state,l,extra=0,date=today()){
 const estimate=loanAmortization(l,extra,date), base=budgetView(state,date);
 const safe=extra===0||state.accounts.some(a=>a.spendable&&a.asOf<=date&&extra<=maxExtra(base,a.id,l.principal));
 return {...estimate,safe}
}
function loanPlan(state,l,extra,floor,account,occurrence,noIncome,date=today()){
 if(![extra,floor].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX))fail('Проверь суммы');
 const funding=state.accounts.find(a=>a.id===account&&a.spendable&&a.asOf<=date);
 if(!funding)fail('Выбери счёт, с которого уйдут деньги');
 if(extra>l.principal)fail('Сумма больше остатка долга');
 const planned=instances(state,date,add(date,30),false,date).find(x=>x.id===occurrence&&x.kind==='expense'&&!x.to&&x.amount===l.payment);
 if(!planned)fail('Выбери ближайший платёж по этому кредиту в календаре');
 const before=afterExtra(state,account,0,date,noIncome),after=extra?afterExtra(state,account,extra,date,noIncome):before;
 let max=maxExtra(before,account,l.principal);
 // Optional minimum living rate requires the full account-allocation model.
 if(!fitsExtra(before,floor))max=0;
 else if(floor>0){let lo=0,hi=max;while(lo<hi){const mid=lo+Math.ceil((hi-lo)/2);if(fitsExtra(afterExtra(state,account,mid,date,noIncome),floor))lo=mid;else hi=mid-1}max=lo}
 return {max,before:before.recommendation.left,after:after.recommendation.left,shortfall:riskOf(after),
  within:extra<=max&&fitsExtra(after,floor),through:[before.limitPlan.tailEnd,before.delayGuard.tailEnd,before.protection.end].sort()[2],
  estimate:loanAmortization(l,extra,date)};
}
function recordLoanExtra(state,loanId,opts){
 const l=state.loans.find(x=>x.id===loanId);if(!l)fail('Кредит не найден');
 const {date,amount,mode,account,txId,principal,historical=false,reconcileAcknowledged=false}=opts;
 if(!validDate(date)||date>today()||!Number.isSafeInteger(amount)||amount<=0||amount>MAX)fail('Проверь дату и сумму погашения');
 if(!['history','new','existing'].includes(mode))fail('Выбери, как учитывать списание');
 if(principal!=null&&(!Number.isSafeInteger(principal)||principal<0||principal>MAX))fail('Проверь остаток долга по банку');
 const linked=new Set(state.loans.flatMap(x=>(x.extras||[]).map(e=>e.txId).filter(Boolean)));
 if((l.extras||[]).some(e=>e.date===date&&e.amount===amount))fail('Такой взнос уже есть в истории кредита. Сначала проверь существующую запись.');
 let tx=null;
 if(mode==='existing'){
  tx=state.tx.find(t=>t.id===txId&&t.kind==='expense'&&!t.occurrence&&t.date===date&&t.amount===amount);
  if(!tx||linked.has(tx.id))fail('Выбери отдельную незакреплённую операцию с этой датой и суммой');
 }else if(mode==='new'){
  const a=state.accounts.find(x=>x.id===account);if(!a)fail('Выбери счёт списания');
  if(state.tx.some(t=>t.kind==='expense'&&t.account===account&&t.date===date&&t.amount===amount))fail('Похожее списание уже есть. Свяжи существующую операцию вместо повторной записи.');
  if(!historical&&!reconcileAcknowledged&&date>=a.asOf&&reconciliationOverlap(state,{account,kind:'expense',date}).length)fail('После сверки остатка явно укажи, учтено ли списание.');
  tx={id:uid(),date,amount,kind:'expense',account,category:'Кредиты',name:'Досрочное: '+l.name,note:'',historical:historical||date<a.asOf,purpose:'loanExtra'};
  if(!tx.historical&&reconcileAcknowledged)acknowledgeCheckChange(state,tx);
  state.tx.push(tx);
 }
 if(tx)tx.purpose='loanExtra';
 const extra={date,amount,...(tx?{txId:tx.id}:{})};(l.extras??(l.extras=[])).push(extra);
 if(principal!=null)l.principal=principal;
 return extra;
}
function demo(){
 const s=blank(), d=today();s.settings.done=true;s.settings.buffer=300000;
 s.accounts=[{id:'demo-card',name:'Основная карта',opening:4800000,asOf:d,spendable:true},{id:'demo-cash',name:'Наличные',opening:120000,asOf:d,spendable:true}];
 function r(id,name,kind,amount,delta,salary=false,frequency='monthly'){s.rules.push({id,name,kind,amount,account:'demo-card',category:kind==='expense'?'Жильё и связь':'Доход',note:'',start:add(d,delta),frequency,interval:1,salary,weekend:'none',enabled:true,remind:0})}
 r('demo-i','Аванс','income',2900000,7);r('demo-s','Зарплата','income',6400000,22,true);r('demo-m','Ипотека','expense',1850000,3);r('demo-u','Интернет','expense',65500,5);r('demo-l','Кредит','expense',849990,8);
 s.goals=[{id:'demo-g',name:'Резерв на отпуск',target:7000000,saved:850000,monthly:600000}];
 s.loans=[{id:'demo-loan',name:'Кредит',principal:12600000,rate:'15.5',payment:849990,date:add(d,8),extras:[]}];return s
}
return {today,add,diff,blank,categoryList,changeCategory,uid,parse,money,decimal,validate,instances,findOccurrence,candidates,confirm,link,calc,budgetView,purchasePlan,findPurchaseDate,yearView,goalProgress,dataHealth,lastCheckedDate,reconciliationOverlap,transactionAnchors,changeTransaction,recentSpending,historicalModel,projectRate,projectionSummary,reconcile,csv,importCsv,loan,loanPlan,recordLoanExtra,demo,rows}
});
