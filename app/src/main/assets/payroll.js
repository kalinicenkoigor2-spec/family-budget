(function(root,factory){const api=factory(typeof module!=='undefined'&&module.exports?require('./payroll-calendar.js'):root.PayrollCalendar);if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Payroll=api})(this,function(bundled){
'use strict';
const DAY=86400000, MAX=10000000000;
const fail=s=>{throw Error(s)};
const date=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const add=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const shift=(m,n)=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7)-1+n,1)).toISOString().slice(0,7);
const last=m=>add(shift(m,1)+'-01',-1);
const nominal=(m,d)=>m+'-'+String(Math.min(d,+last(m).slice(-2))).padStart(2,'0');
const wd=d=>new Date(d+'T00:00:00Z').getUTCDay();
const holiday=d=>['01-01','01-02','01-03','01-04','01-05','01-06','01-07','01-08','02-23','03-08','05-01','05-09','06-12','11-04'].includes(d.slice(5));
const roundRatio=(n,a,b)=>{if(!b)return 0;return Number((BigInt(n)*BigInt(a)+BigInt(b)/2n)/BigInt(b))};
const pct=(n,p)=>roundRatio(n,p,10000);
// Russian ordinary-income brackets (effective 2025). The annual reserve is
// deliberately a highest-marginal-rate estimate, not payroll tax withholding.
const taxBrackets=[[240000000,1300],[500000000,1500],[2000000000,1800],[5000000000,2000],[Number.MAX_SAFE_INTEGER,2200]];
function russianTax(taxable){
 if(!Number.isSafeInteger(taxable)||taxable<0)fail('Некорректная налоговая база');
 let prev=0,sum=0n,rate=1300;for(const [limit,r] of taxBrackets){const slice=Math.max(0,Math.min(taxable,limit)-prev);if(slice){sum+=BigInt(slice)*BigInt(r);rate=r}prev=limit;if(taxable<=limit)break;}
 // Round the total tax to whole rubles, not each bracket independently.
 return {tax:Number((sum+500000n)/1000000n)*100,rate};
}
function reservedNet(gross,p,when){
 const year=when.slice(0,4),annual=p.taxReserve?.[year],rate=annual==null?p.tax:Math.max(p.tax,russianTax(annual).rate);
 return Math.max(0,gross-pct(gross,rate)-pct(gross,p.dues));
}
// Calendar-day denominator under Russian vacation-average rules: 29.3 for
// a full month, prorated by included calendar days in a partial month.
function vacationAverage(p,leaveStart,days){
 const history=p.vacationHistory||{},end=shift(leaveStart.slice(0,7),-1),start=shift(end,-11),missing=[];let total=0,units=0;
 const LCM=377580;for(let m=start;m<=end;m=shift(m,1)){const v=history[m],count=+last(m).slice(-2);if(!v){missing.push(m);continue}total+=v.gross;units+=(count-v.excluded)*(LCM/count);}
 if(missing.length||!units)return {complete:false,missing,average:p.dailyVacation,gross:days*p.dailyVacation,method:'manual'};
 const denom=293*units;return {complete:true,missing:[],average:roundRatio(total,10*LCM,denom),gross:roundRatio(total,10*LCM*days,denom),method:'history'};
}
function vacationQuote(p,l){let days=0;for(let d=l.from;d<=l.to;d=add(d,1))if(!holiday(d))days++;
 const v=p.vacationAuto?vacationAverage(p,l.from,days):{complete:true,missing:[],average:p.dailyVacation,gross:days*p.dailyVacation,method:'manual'};return {days,...v};
}

function status(d,cal=bundled){
 const y=cal[+d.slice(0,4)], k=d.slice(5);
 if(holiday(d)||y?.off.includes(k))return {work:false,short:false,known:!!y,weekday:wd(d)};
 const moved=y?.work[k], weekday=moved??wd(d);
 const work=moved!=null||weekday!==0&&weekday!==6;
 return {work,short:work&&(y?y.short.includes(k):holiday(add(d,1))),known:!!y,weekday};
}
function dayHours(d,p,cal=bundled){
 const s=status(d,cal);
 if(p.cycle){
  const n=Math.floor((Date.parse(d+'T00:00:00Z')-Date.parse(p.cycle.start+'T00:00:00Z'))/DAY),span=p.cycle.on+p.cycle.off;
  return ((n%span)+span)%span<p.cycle.on?p.cycle.minutes:0;
 }
 const y=cal[+d.slice(0,4)], k=d.slice(5);
 if(holiday(d)||y?.off.includes(k))return 0;
 return Math.max(0,p.week[s.weekday]-(s.short?60:0))
}
function validate(p,accounts){
 if(p==null)return null;
 const n=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max?v:fail('Некорректное значение в настройках зарплаты');
 const d=v=>date(v)?v:fail('Некорректная дата зарплаты');
 const label=v=>typeof v==='string'&&v.trim()&&v.length<=80?v.trim():fail('Введите название надбавки');
 const arr=(v,max)=>Array.isArray(v)&&v.length<=max?v:fail('Слишком много записей');
 const account=accounts.some(a=>a.id===p.account)?p.account:fail('Выберите счёт зарплаты');
 const o={account,enabled:p.enabled===true,start:d(p.start),salary:n(p.salary,1,MAX),week:arr(p.week,7).map(x=>n(x,0,1440)),advanceDay:n(p.advanceDay,1,31),salaryDay:n(p.salaryDay,1,31),advanceOffset:n(p.advanceOffset,-1,2),salaryOffset:n(p.salaryOffset,-1,2),premiumOffset:n(p.premiumOffset,-1,3),premium:n(p.premium,0,100000),premiumFloor:n(p.premiumFloor??0,0,10000),replacedRules:[...new Set(arr(p.replacedRules??[],300).map(v=>typeof v==='string'&&/^[a-zA-Z0-9._:-]{1,140}$/.test(v)&&!v.startsWith('payroll-')?v:fail('Некорректное правило дохода')))],premiumBase:arr(p.premiumBase,20).map(x=>n(x,0,19)),tax:n(p.tax,0,10000),dues:n(p.dues,0,10000),advanceCut:n(p.advanceCut,1,31),dailyVacation:n(p.dailyVacation,0,MAX),vacationDays:n(p.vacationDays,0,366),extraDays:n(p.extraDays,0,366),aidPercent:n(p.aidPercent,0,100000),aidIncluded:p.aidIncluded===true,includeBase:p.includeBase===true,allowances:arr(p.allowances,20).map(a=>({name:label(a.name),type:a.type==='fixed'?'fixed':'percent',percent:n(a.percent??0,0,100000),amount:n(a.amount??0,0,MAX),prorate:a.prorate!==false,advance:a.advance!==false})),leaves:arr(p.leaves,100).map(l=>({id:typeof l.id==='string'&&/^[a-zA-Z0-9-]{1,60}$/.test(l.id)?l.id:fail('Некорректный ID отпуска'),from:d(l.from),to:d(l.to),pay:d(l.pay),aid:l.aid===true,aidPay:l.aidPay?d(l.aidPay):d(l.pay)})),hours:{},norms:{},rates:{},monthlyTotals:{},monthlyExtras:[],taxReserve:{},vacationAuto:p.vacationAuto===true,vacationHistory:{},actualAdvance:{},payDates:{},online:p.online!==false};
 if(p.cycle)o.cycle={start:d(p.cycle.start),on:n(p.cycle.on,1,31),off:n(p.cycle.off,1,31),minutes:n(p.cycle.minutes,1,1440)};
 if(o.week.length!==7||!o.cycle&&o.week.every(x=>!x)||o.tax+o.dues>=10000||o.salaryOffset<o.advanceOffset||o.salaryOffset===o.advanceOffset&&o.salaryDay<=o.advanceDay||new Set(o.leaves.map(l=>l.id)).size!==o.leaves.length)fail('Проверь график, удержания и порядок выплат');
 o.premiumBase=[...new Set(o.premiumBase)].filter(i=>i<o.allowances.length);
 for(const [k,v] of Object.entries(p.hours||{})){if(Object.keys(o.hours).length>=2000)fail('Слишком много исправлений часов');o.hours[d(k)]=n(v,0,1440)}
 for(const [k,v] of Object.entries(p.actualAdvance||{})){if(!date(k+'-01')||Object.keys(o.actualAdvance).length>=1200)fail('Некорректный месяц аванса');o.actualAdvance[k]=n(v,0,MAX)}
 for(const [k,v] of Object.entries(p.norms||{})){if(!date(k+'-01')||Object.keys(o.norms).length>=1200)fail('Некорректный месяц нормы');o.norms[k]=n(v,1,44640)}
 for(const [k,v] of Object.entries(p.rates||{})){if(!date(k+'-01')||Object.keys(o.rates).length>=1200)fail('Некорректный месяц оклада');o.rates[k]=n(v,1,MAX)}
 for(const [k,v] of Object.entries(p.monthlyTotals||{})){
  if(!date(k+'-01')||Object.keys(o.monthlyTotals).length>=1200||!v||typeof v!=='object')fail('Некорректный месяц фактических часов');
  const t={};if(v.actual!=null)t.actual=n(v.actual,0,44640);if(v.first!=null)t.first=n(v.first,0,21600);
  if(t.first!=null&&t.actual!=null&&t.first>t.actual)fail('Часы аванса больше часов месяца');
  if(Object.keys(t).length)o.monthlyTotals[k]=t;
 }
 const extraIds=new Set();for(const x of arr(p.monthlyExtras??[],1200)){
  if(!x||typeof x.id!=='string'||!/^[a-zA-Z0-9._:-]{1,140}$/.test(x.id)||extraIds.has(x.id)||!date(x.month+'-01'))fail('Некорректное разовое начисление');
  extraIds.add(x.id);o.monthlyExtras.push({id:x.id,month:x.month,name:label(x.name),amount:n(x.amount,1,MAX),premium:x.premium===true});
 }
 for(const [k,v] of Object.entries(p.taxReserve||{})){if(!/^20\d\d$/.test(k)||+k<2025||Object.keys(o.taxReserve).length>=50)fail('Некорректный год резерва НДФЛ');o.taxReserve[k]=n(v,0,MAX);}
 for(const [k,v] of Object.entries(p.vacationHistory||{})){if(!date(k+'-01')||Object.keys(o.vacationHistory).length>=240||!v||typeof v!=='object')fail('Некорректный месяц отпускных');const count=+last(k).slice(-2),excluded=n(v.excluded,0,count),gross=n(v.gross,0,MAX);if(excluded===count&&gross!==0)fail('Полностью исключённый месяц должен иметь нулевой учтённый заработок');o.vacationHistory[k]={gross,excluded};}
 for(const [k,v] of Object.entries(p.payDates||{})){
  if(!/^[as]:20\d\d-\d\d$/.test(k)||!date(k.slice(2)+'-01')||Object.keys(o.payDates).length>=1200)fail('Некорректный месяц особой выплаты');
  const actual=d(v),scheduled=nominal(k.slice(2),k[0]==='a'?o.advanceDay:o.salaryDay);
  if(Math.abs(Date.parse(actual)-Date.parse(scheduled))>62*DAY)fail('Особая дата слишком далеко от обычной выплаты');
  o.payDates[k]=actual;
 }
 const usage=new Map(), aids=new Set();
 const leaves=o.leaves.sort((a,b)=>a.from.localeCompare(b.from));
 for(let i=0;i<leaves.length;i++){
  const l=leaves[i];if(l.to<l.from||l.pay>l.from||Date.parse(l.to)-Date.parse(l.from)>366*DAY||i&&leaves[i-1].to>=l.from)fail('Проверь даты и пересечения отпусков');
  for(let day=l.from;day<=l.to;day=add(day,1))if(!holiday(day)){const y=day.slice(0,4);usage.set(y,(usage.get(y)||0)+1)}
  const y=l.from.slice(0,4);if(l.aid){if(aids.has(y))fail('Матпомощь уже выбрана для другого отпуска этого года');aids.add(y)}
 }
 for(const v of usage.values())if(v>o.vacationDays+o.extraDays)fail('Превышено доступное число дней отпуска');
 return o;
}
function month(p,m,cal=bundled){
 let norm=0,actual=0,first=0;
 for(let d=m+'-01';d<=last(m);d=add(d,1)){
  const planned=dayHours(d,p,cal);norm+=planned;
  const absent=p.leaves.some(l=>d>=l.from&&d<=l.to);
  const h=absent?0:(p.hours[d]??planned);actual+=h;if(+d.slice(-2)<=p.advanceCut)first+=h;
 }
 const totals=p.monthlyTotals?.[m];actual=totals?.actual??actual;first=totals?.first??first;if(first>actual){if(totals?.first!=null)fail('Часы аванса больше часов месяца');first=actual;}
 norm=p.norms?.[m]??norm; const rate=p.rates?.[m]??p.salary;
 const wage=(h,partial=false)=>{const base=roundRatio(rate,h,norm),extras=p.allowances.map(a=>{const full=a.type==='fixed'?a.amount:pct(rate,a.percent);return partial&&a.advance===false?0:a.prorate===false?(partial?0:full):a.type==='fixed'?roundRatio(full,h,norm):pct(base,a.percent)});return {base,extras,gross:base+extras.reduce((a,b)=>a+b,0)}};
 const whole=wage(actual),part=wage(first,true);
 const extraItems=(p.monthlyExtras||[]).filter(x=>x.month===m),extraGross=extraItems.reduce((sum,x)=>sum+x.amount,0);
 const premBase=whole.base+p.premiumBase.reduce((a,i)=>a+whole.extras[i],0),regularPrem=pct(premBase,p.premium);
 const prem=pct(premBase+extraItems.filter(x=>x.premium).reduce((sum,x)=>sum+x.amount,0),p.premium);
 const net=gross=>gross-pct(gross,p.tax)-pct(gross,p.dues),gross=whole.gross+extraGross;
 return {norm,actual,regularGross:whole.gross,advanceGross:part.gross,regularPremiumGross:regularPrem,advanceKnown:totals?.actual==null||totals?.first!=null,base:whole.base,extras:whole.extras,extraItems,gross,premium:prem,advance:net(part.gross),net:net(gross),netRegular:net(whole.gross),netPremium:net(prem),netRegularPremium:net(regularPrem),known:!!cal[+m.slice(0,4)]};
}
function previousWork(d,cal){for(let i=0;i<31;i++){if(status(d,cal).work)return d;d=add(d,-1)}return fail('Календарь не содержит рабочих дней')}
function vacationPayDate(from,cal=bundled){return previousWork(add(from,-3),cal)}
function projection(p,asOf,through,cal=bundled,received={}){
 const result=[], cache={};
 const stats=m=>cache[m]??(cache[m]=month(p,m,cal));
 const push=(id,name,nom,amount,minimum,note,category,earned,forcedDate=null)=>{if(amount>MAX||amount<0||!Number.isSafeInteger(amount))fail('Сумма зарплаты вне диапазона');const when=forcedDate||previousWork(nom,cal);if(amount&&when>=asOf&&when<=through&&when>=p.start)result.push({id,name,nom,date:when,amount,minimum:Math.min(amount,minimum),note,category,earned})};
 for(let m=shift(asOf.slice(0,7),-3);m<=shift(through.slice(0,7),3);m=shift(m,1)){
  const am=shift(m,-p.advanceOffset),sm=shift(m,-p.salaryOffset),pm=shift(m,-p.premiumOffset),a=stats(am),s=stats(sm),pr=stats(pm);
  const advanceNom=nominal(m,p.advanceDay),salaryNom=nominal(m,p.salaryDay);
  const advanceForSalary=nominal(shift(sm,p.advanceOffset),p.advanceDay),advanceDate=p.payDates?.['a:'+shift(sm,p.advanceOffset)]||previousWork(advanceForSalary,cal);
  const supplied=received[sm]??p.actualAdvance[sm], deducted=supplied??s.advance;
  const netSalary=Math.max(0,s.net-deducted),expected=Math.max(0,s.net+pr.netPremium-deducted);
  if(advanceDate> (p.payDates?.['s:'+m]||previousWork(salaryNom,cal)))fail('Особая дата аванса оказалась позже окончательной зарплаты');
  const salaryDate=p.payDates?.['s:'+m]||previousWork(salaryNom,cal),actualAdvanceDate=p.payDates?.['a:'+m]||previousWork(advanceNom,cal);
  const known=p.includeBase&&status(salaryNom,cal).known&&(supplied!=null||advanceDate>=asOf);
  const baseMin=known&&s.known?reservedNet(s.regularGross,p,salaryDate):0,premiumMin=known&&pr.known?pct(reservedNet(pr.regularPremiumGross,p,salaryDate),p.premiumFloor??0):0;
  // Deduct advance from the COMBINED reliable gross-to-net components, not
  // just salary: a large advance may already have consumed reliable premium.
  const salaryMin=Math.max(0,baseMin+premiumMin-deducted);
  const anticipated=a.advance;
  if(p.actualAdvance[am]==null&&received[am]==null)push('payroll-a-'+am,'Аванс',advanceNom,anticipated,p.includeBase&&a.known&&a.advanceKnown&&status(advanceNom,cal).known?reservedNet(a.advanceGross,p,actualAdvanceDate):0,'Начисление за '+am,'Аванс',am,p.payDates?.['a:'+m]);
  push('payroll-s-'+sm,'Зарплата и премия',salaryNom,expected,salaryMin,'Зарплата за '+sm+' · премия за '+pm+' · после аванса '+(netSalary/100).toFixed(2)+' ₽ + премия '+(Math.max(0,pr.netPremium-Math.max(0,deducted-s.net))/100).toFixed(2)+' ₽ · аванс учтён '+(deducted/100).toFixed(2)+(supplied==null&&advanceDate<asOf?' · аванс оценочный, уточните фактический':'') ,'Зарплата',sm,p.payDates?.['s:'+m]);
 }
 for(const l of p.leaves){const q=vacationQuote(p,l),days=q.days,gross=q.gross,net=gross-pct(gross,p.tax)-pct(gross,p.dues);
  push('payroll-v-'+l.id,'Отпускные',l.pay,net,0,'Оценка · '+days+' дней · '+(q.method==='history'?'12 месяцев':q.complete?'ручное среднее':'неполная история, ручное среднее'),'Отпускные',l.from.slice(0,7));
  if(l.aid){const grossAid=pct(p.salary,p.aidPercent);push('payroll-m-'+l.id,'Материальная помощь',l.aidPay||l.pay,grossAid-pct(grossAid,p.tax)-(p.aidIncluded?pct(grossAid,p.dues):0),0,'К отпуску '+l.from,'Материальная помощь',l.from.slice(0,7))}
 }
 return result.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
function incomeType(r){
 const name=(r.name+' '+r.category).toLocaleLowerCase('ru');
 if(/аванс|первая половина|advance/.test(name))return 'a';
 if(r.salary||/зарплат|преми|salary|paycheck|bonus/.test(name))return 's';
 return '?';
}
function paidManual(state){
 const p=state.settings.payroll, advances={},salary=new Set();
 if(!p)return {advances,salary};
 const old=new Map(state.rules.filter(r=>p.replacedRules?.includes(r.id)).map(r=>[r.id,r]));
 for(const t of state.tx){
  if(t.kind!=='income'||!t.occurrence)continue;
  const r=old.get(t.occurrence.slice(0,-11));if(!r)continue;
  const paymentMonth=t.occurrence.slice(-10,-3),type=incomeType(r);
  if(type==='a'){const m=shift(paymentMonth,-p.advanceOffset);advances[m]=(advances[m]||0)+t.amount}
  if(type==='s')salary.add('payroll-s-'+shift(paymentMonth,-p.salaryOffset));
 }
 return {advances,salary};
}
function receivedAdvances(state){
 const out=paidManual(state).advances;
 for(const t of state.tx){const m=t.occurrence?.match(/^payroll-a-(20\d\d-\d\d):/);if(m&&t.kind==='income')out[m[1]]=t.amount}return out;
}
function impact(p,asOf,through,cal=bundled,received={}){
 if(!p.leaves.length)return [];
 const planned=new Map(projection(p,asOf,through,cal,received).map(x=>[x.id,x]));
 return projection({...p,leaves:[]},asOf,through,cal,received).filter(x=>x.id.startsWith('payroll-a-')||x.id.startsWith('payroll-s-')).map(x=>({...x,expected:planned.get(x.id)?.amount??0,reduction:x.amount-(planned.get(x.id)?.amount??0)})).filter(x=>x.reduction>0);
}
function suppression(state){
 const p=state.settings.payroll,replaced=new Set(p?.replacedRules||[]),paid=new Set();
 if(p&&!p.enabled&&replaced.size){
  const rules=new Map(state.rules.filter(r=>r.id.startsWith('payroll-')).map(r=>[r.id,r]));
  for(const t of state.tx){const m=t.occurrence?.match(/^payroll-([as])-(20\d\d-\d\d):/);if(!m||t.kind!=='income')continue;
   const r=rules.get(t.occurrence.slice(0,-11)),paymentMonth=r?.payrollMonth||shift(m[2],m[1]==='a'?p.advanceOffset:p.salaryOffset);
   paid.add(m[1]+':'+paymentMonth);
  }
 }
 return (r,orig)=>r.kind==='income'&&replaced.has(r.id)&&(p.enabled||!!orig&&(incomeType(r)==='?'?paid.has('a:'+orig.slice(0,7))||paid.has('s:'+orig.slice(0,7)):paid.has(incomeType(r)+':'+orig.slice(0,7))));
}
function suppressed(state,r){return suppression(state)(r)}
function sync(state,asOf){
 const p=state.settings.payroll, cal={...bundled,...(state.settings.payrollCalendar||{})};
 const managed=r=>r.id.startsWith('payroll-');
 const linked=new Map(state.tx.filter(t=>t.occurrence).map(t=>[t.occurrence,t]));
 const protectedRule=r=>!!linked.get(r.id+':'+r.start)||!!state.overrides[r.id+':'+r.start];
 const received=receivedAdvances(state);
 const old=new Map(state.rules.filter(managed).map(r=>[r.id,r]));
 const keep=state.rules.filter(r=>!managed(r)||protectedRule(r)||r.start<asOf).filter(r=>!p?.enabled||!r.id.startsWith('payroll-a-')||p.actualAdvance[r.id.slice(10)]==null||linked.has(r.id+':'+r.start));
 // Preserve manual/confirmed occurrences and dates; disable only unconfirmed future generated payments.
 if(!p?.enabled){state.rules=keep.filter(r=>!managed(r)||linked.has(r.id+':'+r.start)||state.overrides[r.id+':'+r.start]?.historical||state.overrides[r.id+':'+r.start]?.skip);return;}
 const observed=paidManual(state).salary;const items=projection(p,asOf,add(asOf,365),cal,received).filter(i=>!observed.has(i.id));
 const kept=new Set(keep.map(r=>r.id));
 for(const item of items){
  if(kept.has(item.id)){
   const r=old.get(item.id);
   if(r&&!protectedRule(r)&&r.start>=asOf){r.amount=item.amount;r.minimum=item.minimum;r.note=item.note}
   continue;
  }
  keep.push({id:item.id,name:item.name,kind:'income',amount:item.amount,minimum:item.minimum,account:p.account,category:item.category,note:item.note,payrollMonth:item.nom.slice(0,7),start:item.date,frequency:'once',interval:1,weekend:'none',salary:item.id.startsWith('payroll-s-'),enabled:true,remind:0});
  kept.add(item.id);
 }
 if(keep.length>300)fail('Слишком много планов. Уменьшите число правил перед включением расчёта зарплаты.');
 state.rules=keep;
}
function validateCalendar(raw){
 if(raw==null)return null;
 if(typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>30)fail('Некорректный производственный календарь');
 const out={};
 for(const [year,v] of Object.entries(raw)){
  if(!/^20\d\d$/.test(year)||!v||!Array.isArray(v.off)||!Array.isArray(v.short)||!v.work||Array.isArray(v.work))fail('Некорректный календарь');
  const dates=a=>{if(a.length>366||new Set(a).size!==a.length||a.some(d=>typeof d!=='string'||!date(year+'-'+d)))fail('Некорректные даты календаря');return [...a].sort()};
  const work={};for(const [k,d] of Object.entries(v.work)){if(!date(year+'-'+k)||!Number.isInteger(d)||d<1||d>5||v.off.includes(k)||holiday(year+'-'+k))fail('Некорректный перенос рабочего дня');work[k]=d}
  out[year]={off:dates(v.off),short:dates(v.short),work};
 }
 return out;
}
return {status,dayHours,validate,month,projection,impact,russianTax,vacationAverage,vacationQuote,vacationPayDate,receivedAdvances,suppressed,suppression,sync,validateCalendar,holiday,shift,add,last,bundled};
});
