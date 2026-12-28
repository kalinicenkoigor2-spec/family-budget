'use strict';
(()=>{
const B=window.Budget;
const $=q=>document.querySelector(q);
const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const proto=window.Local;
const tabs={overview:['Обзор','home'],ops:['Операции','list'],calendar:['Календарь','calendar'],analytics:['Аналитика','chart'],settings:['Настройки','settings']};
const shapes={home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4"/>',chart:'<path d="M3 3v18h18M7 16l4-5 4 2 5-7"/>',settings:'<path d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-5 2v4"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',both:'<path d="M4 7h15l-4-4m5 14H5l4 4"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',prev:'<path d="m15 5-7 7 7 7"/>',next:'<path d="m9 5 7 7-7 7"/>',shield:'<path d="M12 3 4 6v6c0 5 4 8 8 10 4-2 8-5 8-10V6zM8 12l3 3 5-6"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M21 10h-6v5h6m-3-2.5h.01"/>'};
const ico=k=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(shapes[k]||'')+'</svg>';
const RUB=n=>e(B.money(n??0));
const raw=n=>B.decimal(n??0).replace('.',',');
const formatDate=(d,year=false)=>d?e(new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',...(year?{year:'numeric'}:{}),timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'))):'—';
const monthName=m=>e(new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T12:00:00Z')));
const kindName={expense:'Расход',income:'Доход',transfer:'Перевод'};
const statusName={planned:'Запланировано',expected:'Ожидается',late:'Просрочено',paid:'Оплачено',received:'Получено',skipped:'Пропущено'};
let lastNativeTheme='system';
let state, page='overview', step=0, selected=B.today(), month=selected.slice(0,7), bootError='',rawRecovery='', filterKind='', filterText='', calFilter='', chartDays=90, chartPace='limit', timer, lastFocused, shownDate;
const clone=o=>JSON.parse(JSON.stringify(o));
const select=(name,opts,value)=>'<select name="'+name+'">'+opts.map(([k,v])=>'<option value="'+e(k)+'"'+(String(k)===String(value)?' selected':'')+'>'+e(v)+'</option>').join('')+'</select>';
const input=(name,value='',attr='')=>'<input name="'+e(name)+'" value="'+e(value)+'" '+attr+'>';
const field=(label,content)=>'<label>'+e(label)+content+'</label>';
const check=(name,label,on)=>'<label class="check"><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'>'+e(label)+'</label>';
const btn=(a,t,cls='',id='',icon='')=>'<button type="button" class="btn '+cls+'" data-act="'+e(a)+'"'+(id?' data-id="'+e(id)+'"':'')+'>'+(icon?ico(icon):'')+e(t)+'</button>';
const iconBtn=(a,t,k)=>'<button type="button" class="btn icon-only outline" data-act="'+e(a)+'" aria-label="'+e(t)+'">'+ico(k)+'</button>';
const chip=(a,t,id,on)=>'<button type="button" class="chip" data-act="'+e(a)+'" data-id="'+e(id)+'" aria-pressed="'+(!!on)+'">'+e(t)+'</button>';
const empty=t=>'<p class="empty">'+e(t)+'</p>';
const heading=(label,extra='')=>'<div class="card-head"><h2>'+e(label)+'</h2>'+extra+'</div>';
const card=(label,body,extra='')=>'<section class="card">'+(label?heading(label,extra):'')+body+'</section>';
const small=s=>'<div class="small">'+s+'</div>';
const metric=(k,v)=>'<div class="metric">'+small(e(k))+'<b class="nums">'+v+'</b></div>';
const row=(k,detail,end='',action='')=>'<div class="row"><div class="row-start"><b>'+k+'</b>'+(detail?small(detail):'')+'</div>'+(end?'<div class="row-end">'+end+'</div>':'')+action+'</div>';
const grouped=rows=>'<div class="rows">'+rows+'</div>';
const accName=id=>state.accounts.find(x=>x.id===id)?.name||'Счёт удалён';
const accounts=()=>state.accounts.map(a=>[a.id,a.name]);
const catOpts=(kind='expense')=>[['','Без категории'],...B.categoryList(state,kind).map(c=>[c,c])];
const categoryDefault=(entry,wanted,kind='expense')=>entry?entry.category||'':B.categoryList(state,kind).includes(wanted)?wanted:'';
const find=(arr,id)=>arr.find(x=>x.id===id);
const monthStart=m=>m+'-01';
const mshift=(m,i)=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7)-1+i,1)).toISOString().slice(0,7);
const today=()=>B.today();
function statusText(x){return statusName[x.status]||x.status||'Запланировано'}
function nextItem(x){return x?e(x.name)+' · '+formatDate(x.date)+' · '+RUB(x.amount)+(x.forecastAmount!=null&&x.forecastAmount<x.amount?' · в расчёте '+RUB(x.forecastAmount):''):'—'}
function load(){
  try{
    const s=proto?proto.load():localStorage.getItem('budget.local.v1');
    rawRecovery=s||'';
    let v=s?B.validate(JSON.parse(s)):B.blank();if(v.settings.payroll?.enabled){P.sync(v,today());v=B.validate(v);}B.budgetView(v,today());rawRecovery='';return v;
  }catch(err){bootError='Не удалось прочитать данные. Хранилище не будет перезаписано: '+(err.message||'ошибка чтения');return B.blank()}
}
function save(next,allowRecovery=false){
  if(bootError&&!allowRecovery)throw Error(bootError);
  let v=B.validate(next);if(v.settings.payroll){P.sync(v,today());v=B.validate(v);}
  // Refuse to overwrite the previous ledger if a calculation cannot represent
  // amounts exactly, including aggregate scheduled obligations.
  B.budgetView(v,today());
  if(proto){const error=proto.save(JSON.stringify(v));if(error)throw Error(error);}
  else localStorage.setItem('budget.local.v1',JSON.stringify(v));
  state=v;bootError='';rawRecovery='';render();schedule();
}
function edit(fn,message='Сохранено',undo=false){
  const before=clone(state),next=clone(state);fn(next);save(next);
  if(message)toast(message,undo?()=>{save(before);toast('Изменение отменено')}:null);
}
function toast(msg,undo){
  clearTimeout(timer);
  const el=$('#toast');
  el.replaceChildren(document.createTextNode(msg));el.hidden=false;
  if(undo){const b=document.createElement('button');b.type='button';b.textContent='Отменить';b.addEventListener('click',()=>{try{undo()}catch(err){toast(err.message)}});el.append(b)}
  timer=setTimeout(()=>{el.hidden=true;},undo?8000:4200);
}
function close(){
  $('#modal').hidden=true;$('#modal').replaceChildren();document.body.style.overflow='';
  if(lastFocused?.isConnected)lastFocused.focus({preventScroll:true});
}
function sheet(title,body,setup){
  lastFocused=document.activeElement;
  const el=$('#modal');el.hidden=false;document.body.style.overflow='hidden';
  el.innerHTML='<section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div class="sheet-head"><h2 id="sheet-title">'+e(title)+'</h2>'+iconBtn('close','Закрыть','x')+'</div>'+body+'</section>';
  if(setup)setup(el);
}
function form(title,body,onSubmit,{description='',other='',saveLabel='Сохранить',autoFocus=false}={}){
 sheet(title,(description?'<p class="sheet-description">'+e(description)+'</p>':'')+
 '<form class="form">'+body+'<div class="error" role="alert"></div><div class="action-row">'+other+
 '<span class="spacer"></span><button class="btn primary" type="submit">'+e(saveLabel)+'</button></div></form>',el=>{
  const f=el.querySelector('form');let submitting=false;
  f.addEventListener('submit',ev=>{
   ev.preventDefault();
   // One form may be committed only once. Ignore queued/repeated submit events
   // after a successful save, while still allowing a legitimate retry on error.
   if(submitting||!f.isConnected)return;
   submitting=true;const button=f.querySelector('button[type=submit]');button.disabled=true;
   const d={...Object.fromEntries(new FormData(f).entries())};
   try{onSubmit(d,f);close()}catch(err){submitting=false;button.disabled=false;f.querySelector('.error').textContent=err.message||'Не удалось сохранить';}
  });
  if(autoFocus){const a=f.querySelector('input');if(a)setTimeout(()=>a.focus(),60);}
 });
}
function val(v,name){const s=String(v??'').trim();if(!s)throw Error('Заполни поле «'+name+'»');return s}
function amt(v,positive=false){const n=B.parse(v);if(positive&&n<=0)throw Error('Введите сумму больше нуля');return n}
function optAmt(v){return String(v??'').trim()?amt(v):0}
function nonnegative(v){const n=optAmt(v);if(n<0)throw Error('Введите сумму не меньше нуля');return n}
function mustAccount(){if(!state.accounts.length){accountForm();toast('Сначала добавь счёт');return false}return true}
function navMarkup(){return Object.entries(tabs).map(([k,[v,i]])=>'<button type="button" class="tab" data-act="tab" data-id="'+k+'" '+(page===k?'aria-current="page"':'')+'><span>'+ico(i)+'</span><span>'+e(v)+'</span></button>').join('')}
function actionRow(){return '<div class="g3">'+btn('new-tx','Расход','primary','expense','minus')+btn('new-tx','Доход','','income','plus')+btn('new-tx','Перевод','','transfer','both')+'</div>'}
function eventRows(xs){
 return grouped(xs.map(x=>{
  const closed=['paid','received','skipped'].includes(x.status);
  const t=closed?state.tx.find(t=>t.occurrence===x.id):null;
  const detail=formatDate(x.date)+' · '+e(accName(x.account))+(x.to?' → '+e(accName(x.to)):'')+' · '+e(statusText(x))+(t&&t.date!==x.date?' '+formatDate(t.date):'');
  return row(e(x.name),detail,'<b class="nums '+(x.kind==='income'?'positive':'')+'">'+RUB(x.amount)+'</b>',
   '<div class="payment-actions">'+(!closed?btn('confirm-occ',x.to?'Подтвердить перевод':x.kind==='income'?'Подтвердить доход':'Подтвердить оплату','smallbtn primary',x.id):'')+
   btn('occ',closed?'Открыть':'Детали','smallbtn outline',x.id)+'</div>');
 }).join(''));
}
const decisionNames={plan:'прогноз на 90 дней',cash:'защита платежей до ближайшего поступления',stress:'запас на задержку доходов',joint:'одновременная защита отдельных счетов'};
const decisionLabel=(v)=>v.recommendation.reason==='stress'?'запас на задержку доходов: '+v.guardDelay+' дн.':v.recommendation.reason==='cash'&&!v.nextFunding?'защита платежей на 30 дней':decisionNames[v.recommendation.reason];
const delayOptions=n=>'<div class="chips">'+[[0,'0 дней'],[3,'3 дня'],[7,'7 дней']].map(([k,t])=>chip('delay-guard',t,String(k),n===k)).join('')+'</div>';
function forecastRows(view,days=30){
 const rate=view.recommendation.cap,c=view.forecast,s=view.stress;
 const p=B.projectionSummary(c,rate,days),d=B.projectionSummary(s,rate,days);
 const colored=x=>'<b class="nums '+(x<c.buffer?'negative':'positive')+'">'+RUB(x)+'</b>';
 const low=x=>'Минимум '+RUB(x.minimum)+' · '+formatDate(x.minimumDate)+(x.minimum<c.buffer?' · ниже подушки':'');
 return small('Одинаковые траты в обоих сценариях: '+RUB(rate)+' в день; сегодняшние покупки уже учтены. '+(view.guardDelay===7?'Задержка учтена в лимите.':'Сценарий +7 дней показан для сравнения и сам по себе лимит не снижает.'))+
 grouped(row('Если доходы вовремя',low(p),colored(p.end))+
 row('Если доходы на 7 дней позже',low(d),colored(d.end)))+
 (p.end===d.end?small('Итог одинаковый, но по дням остатки могут отличаться. Сравни минимальный остаток.'):'')+
 '<details class="forecast-breakdown"><summary>Из чего получился прогноз</summary>'+
 grouped(row('Деньги сейчас','',RUB(c.startSpend))+row('Ожидаемые доходы','По плану',RUB(c.plannedIncome))+row('Обязательные платежи','',RUB(c.plannedExpenses))+row('Ещё на повседневные траты','До конца 30-дневного периода',RUB(p.extra))+row('Прогноз остатка','С учётом всех этих сумм',RUB(p.end))+
 (s.plannedIncome!==c.plannedIncome?row('Доходы при задержке','Только поступления в пределах 30 дней',RUB(s.plannedIncome)):'')+
 (view.history.rate!==null?row('При привычном темпе','История: '+RUB(view.pace)+' в день · доходы вовремя',colored(view.normalPoints[days-1].balance))+row('При привычном темпе','Доходы задержатся на 7 дней',colored(view.delayPoints[days-1].balance)):''))+
 '</details>';
}
function overview(){
 const v=B.budgetView(state,today()), c=v.forecast,g=v.protection,r=v.recommendation, k=g.coverage, l=v.limitPlan;
 const end=B.add(c.end,-1);
 let out='<section class="hero"><div class="eyebrow">'+ico('shield')+'Можно ещё потратить сегодня</div><div class="hero-value nums" id="today-left">'+RUB(r.left)+'</div><div class="hero-summary">'+(r.left>0?'С учётом платежей и подушки.':r.over?'Сегодняшний лимит превышен.':'Свободного лимита на сегодня нет.')+'</div>'+
 '<div class="hero-line"><div>'+small('Лимит на день · 90 дн.')+'<b class="nums" id="daily-cap">'+RUB(r.cap)+'</b></div><div>'+small('Обычные траты сегодня')+'<b class="nums" id="daily-spent">'+RUB(c.spent)+'</b></div></div>'+
 (r.over?'<div class="hero-warning">Сверх лимита на <b>'+RUB(r.over)+'</b></div>':'')+
 '<div class="hero-summary">Проверен прогноз до '+formatDate(B.add(l.end,-1))+' · '+(v.guardDelay?'Запас '+v.guardDelay+' дн.':'0 дней (по графику)')+'</div><div class="hero-tools">'+btn('why-limit','Как рассчитан лимит','limit-help')+'</div></section>';
 const health=B.dataHealth(state,today());
 if(health.stale){const stale=health.accounts.filter(a=>a.stale);out+='<section class="note"><b>Проверь фактический остаток</b>'+stale.map(a=>e(accName(a.id))+': '+(a.needsReview?'нужна повторная сверка после исправления старых данных':a.verified?'сверка '+formatDate(a.verified,true):'сверка не отмечена')).join('<br>')+'. Лимит основан на внесённых данных, не на банке. '+btn('tab','Счета','smallbtn outline','settings')+'</section>';}
 const uncertain=l.uncertainIncome.filter(o=>o.date<=l.tailEnd);
 if(uncertain.length)out+='<section class="note"><b>Неподтверждённая часть ожидаемых доходов</b>В лимит не включено '+RUB(uncertain.reduce((a,o)=>a+o.amount-o.minimum,0))+' по '+formatDate(l.tailEnd)+'. При подтверждении фактической суммы лимит пересчитается.</section>';
 const excludedRisks=[...l.excludedShortfalls,...v.delayGuard.excludedShortfalls].filter((x,i,all)=>all.findIndex(y=>y.account===x.account)===i);
 if(excludedRisks.length)out+='<section class="note danger"><b>На счёте вне расчёта не хватает денег для платежа</b>'+excludedRisks.map(q=>e(accName(q.account))+' · '+formatDate(q.date,true)+' · '+RUB(q.amount)+' · '+e(q.label)).join('<br>')+'. Лимит не использует накопления. Запланируй пополнение или уточни счёт платежа.</section>';
 if(c.lateIncome.length){out+='<section class="note"><b>Доход не подтверждён</b>Просрочено поступлений: '+e(c.lateIncome.length)+'. Не включено в прогноз. Подтверди или измени дату в календаре.</section>';}
 if(l.shortfall||g.shortfall||(v.guardDelay&&v.delayGuard.shortfall)){const q=l.shortfall||g.shortfall||v.delayGuard.shortfall;out+='<section class="note danger"><b>Даже при нулевых новых тратах план не покрывает обязательства или подушку</b>'+formatDate(q.date)+' · не хватает '+RUB(q.amount)+(q.label?' · '+e(q.label):'')+'. Проверь суммы и сроки поступлений и платежей.</section>';}
 out+=actionRow()+btn('purchase-plan','Можно купить?','outline full');
 const included=state.accounts.filter(a=>a.spendable), pct=k.deficit===0?'100':(Math.floor(k.percent*10)/10).toLocaleString('ru-RU');
 const period=v.nextFunding?'Следующее поступление: '+e(v.nextFunding.name)+' · '+formatDate(g.end,true):'Следующее поступление не запланировано; фактический резерв на 30 дней.';
 const positiveTotal=Math.max(0,c.startSpend), parts=[['bills','На обязательные платежи',k.funded],['hold','Неприкосновенная подушка',k.bufferFunded],['blocked','На недостающие платежи',v.blocked],['free',v.nextFunding?'На жизнь до поступления':'На жизнь за период',k.free]];
 const allocation='<div class="allocation-track" role="img" aria-label="Распределение имеющихся денег">'+parts.filter(x=>x[2]>0).map(x=>'<span class="alloc-'+x[0]+'" style="width:'+(positiveTotal?100*x[2]/positiveTotal:0)+'%"></span>').join('')+'</div>'+
 '<div class="allocation-rows">'+parts.filter(x=>x[0]!=='blocked'||x[2]).map(x=>'<div class="allocation-row"><span><i class="legend-dot alloc-'+x[0]+'"></i>'+e(x[1])+'</span><b class="nums">'+RUB(x[2])+'</b></div>').join('')+'</div>';
 const bar='<div class="coverage-head"><span>Покрытие обязательных платежей</span><strong class="'+(k.deficit?'negative':'positive')+'">'+e(pct)+'%</strong></div>'+
 '<div class="coverage-track" role="progressbar" aria-label="Обеспеченность платежей" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+k.percent+'" aria-valuetext="'+e(pct)+'%"><div class="coverage-fill" data-percent="'+k.percent+'" style="width:'+k.percent+'%"></div></div>';
 out+=card('Деньги на счетах','<div class="cash-total">'+small('Фактический баланс · счета в расчёте')+'<strong class="nums">'+RUB(c.startSpend)+'</strong></div>'+
 small(period+' · без будущих доходов. '+(state.rules.some(r=>r.to&&r.enabled!==false)?'В прогнозе учтены запланированные переводы; в фактическом резерве только имеющиеся деньги.':''))+allocation+
 '<div class="cash-explain">'+small('На жизнь: '+formatDate(today())+' — '+formatDate(B.add(g.end,-1))+' ('+e(g.days)+' дн.), не дневной лимит. Платежи по '+formatDate(g.end)+' включительно.')+'</div>'+
 (k.required?bar+small('Необходимый резерв по '+formatDate(g.end)+': '+RUB(k.required)+'.'):small('До '+formatDate(g.end)+' обязательных платежей нет.'))+
 (k.deficit?grouped(row('Дефицит резерва','Нужны деньги на счёте платежа','<b class="negative">'+RUB(k.deficit)+'</b>')):'')+
 (k.bufferDeficit?grouped(row('Не хватает до подушки','Цель '+RUB(k.bufferTarget),'<b class="negative">'+RUB(k.bufferDeficit)+'</b>')):'')+
 (included.length?'<details class="account-breakdown"><summary>По счетам в расчёте</summary>'+grouped(included.map(a=>{const x=k.accounts.find(z=>z.id===a.id),q=r.byAccount.find(z=>z.id===a.id);return row(e(a.name),small('Резерв '+RUB(x.funded)+' из '+RUB(x.required)+(x.deficit?' · <span class="negative">не хватает '+RUB(x.deficit)+'</span>':'')+' · из этого счёта сегодня до '+RUB(q.today)),'<b class="nums">'+RUB(c.balances[a.id])+'</b>')}).join(''))+small('Лимит каждого счёта защищает будущие платежи. Эти суммы не складываются в дополнительный дневной лимит.')+'</details>':empty('Нет счетов в расчёте. Настройки → Счета.'))+
 (v.blocked?small('Часть денег нужно перевести на счёт обязательного платежа. Переводы не выполняются автоматически.'):''));
 out+=card('Что дальше',grouped(row('Ближайшее поступление',c.nextIncome?nextItem(c.nextIncome)+' · ещё не подтверждено':'—','',c.nextIncome?btn('confirm-occ','Подтвердить','smallbtn primary',c.nextIncome.id):'')+row('Ближайший обязательный платёж',c.nextBill?nextItem(c.nextBill)+' · ещё не оплачено':'—','',c.nextBill?btn('confirm-occ','Подтвердить','smallbtn primary',c.nextBill.id):'')));
 out+=card('Прогноз на 30 дней',small('Остаток к '+formatDate(end)+', не деньги сейчас. Период: '+formatDate(today())+' — '+formatDate(end)+'.')+
 forecastRows(v)+'<div class="metric-grid">'+metric('Доходы по плану',RUB(c.plannedIncome))+metric('Платежи за 30 дней',RUB(c.plannedExpenses))+'</div>'+
 (v.history.rate===null?small('Истории пока мало. Прогноз предполагает соблюдение лимита. '+(r.cap===0?'При нуле он предполагает отсутствие новых обычных трат.':'')) : small(v.historyModel.ready?'Темп по истории: '+v.historyModel.name+'; проверка на '+v.historyModel.folds+' прошлых неделях. '+(v.historyModel.evaluation?'Независимая ошибка выбора модели за неделю '+RUB(v.historyModel.evaluation.weeklyMAE)+'.':'Ошибка на периоде выбора '+RUB(v.historyModel.error)+'. Пока мало данных для независимой проверки выбора.')+' Это оценка, не лимит.':'Обычные траты по записям за '+e(v.history.days)+' завершённых дней; пока недостаточно истории для сравнения моделей.'))+
 (v.history.rate!==null&&v.pace>r.cap?'<div class="note">Обычный темп выше рекомендуемого на '+RUB(v.pace-r.cap)+' в день.</div>':'')+
 (v.risk.normal&&v.risk.normal.date<=end?'<div class="note danger">При '+(v.history.rate!==null?'обычном темпе':'текущем лимите')+' возможен дефицит подушки '+formatDate(v.risk.normal.date)+'.</div>':'')+
 (v.risk.delay&&v.risk.delay.date<=end?'<div class="note">При задержке на 7 дней '+(v.history.rate!==null?'и обычных тратах':'при текущем лимите')+': риск нехватки '+formatDate(v.risk.delay.date)+'.</div>':'')+
 (c.futureShortfall&&c.futureShortfall.date>end?small('За ближайшими 30 днями возможна нехватка '+RUB(c.futureShortfall.amount)+' · '+formatDate(c.futureShortfall.date)+'.'):''),
 btn('tab','График 30/60/90','smallbtn outline','analytics'));
 if(!state.accounts.length)out+=btn('account','Добавить счёт','primary full','','plus');
 return out;
}
function purchasePlan(){
 const d=today(),funding=state.accounts.filter(a=>a.spendable&&a.asOf<=d),base=B.budgetView(state,d);
 if(!funding.length){toast('Добавь счёт, участвующий в расчёте');return}
 sheet('Можно купить?','<p class="sheet-description">Проверка покупки без записи операции. Покажет, что останется на повседневные расходы с учётом платежей и подушки.</p>'+
 '<form class="form" id="purchase-scenario">'+field('Сумма покупки, ₽',input('amount','','inputmode="decimal" placeholder="Например, 5 000"'))+
 field('С какого счёта',select('account',funding.map(a=>[a.id,a.name]),funding[0].id))+
 field('Дата покупки',input('date',d,'type="date" min="'+d+'" max="'+B.add(d,89)+'"'))+
 '<div id="purchase-result" aria-live="polite"></div><button class="btn primary full" type="submit">Проверить</button>'+field('Для подбора даты: оставить дневной лимит не ниже, ₽',input('floor',raw(base.recommendation.cap),'inputmode="decimal"'))+'<button type="button" id="purchase-find" class="btn outline full">Подобрать ближайшую дату</button></form>',el=>{
 const f=el.querySelector('form'),result=el.querySelector('#purchase-result');
 function run(){try{
  const v=Object.fromEntries(new FormData(f)),q=B.purchasePlan(state,v.account,amt(v.amount,true),v.date,d);
  result.innerHTML=(q.risk?'<p class="note danger"><b>Покупка создаёт или не устраняет дефицит.</b> '+formatDate(q.risk.date,true)+' · не хватает '+RUB(q.risk.amount)+' · '+e(q.risk.label)+'.</p>':
   q.withinToday?'<p class="note"><b>В пределах сегодняшнего лимита и лимита выбранного счёта.</b></p>':'<p class="note"><b>Платежи и подушка по введённому плану покрыты.</b> '+(v.date===d?'Покупка превышает сегодняшний лимит выбранного счёта. Потребуется сократить другие траты.':'Сумма зарезервирована на выбранную дату только в этом сценарии. ')+'</p>')+
   '<div class="metric-grid">'+metric('Остаток сегодня до покупки',RUB(q.before.left))+metric('Остаток сегодня после',RUB(q.after.left))+metric('Дневной лимит до',RUB(q.before.cap))+metric('Новый дневной лимит',RUB(q.after.cap))+'</div>'+
   small('Проверено до '+formatDate(q.through,true)+'. По введённому графику и выбранному запасу на задержку. '+(q.after.cap===0?'При таком плане на новые обычные траты лимита нет. ':'')+'Ни деньги, ни календарь не изменились.');
 }catch(err){result.textContent=err.message}}
 f.addEventListener('submit',ev=>{ev.preventDefault();runId++;findBtn.disabled=false;run()});
 const findBtn=el.querySelector('#purchase-find');let runId=0;
 f.addEventListener('input',()=>{runId++;findBtn.disabled=false});
 findBtn.onclick=()=>{try{const args=Object.fromEntries(new FormData(f)),amount=amt(args.amount,true),floor=nonnegative(args.floor),token=++runId;
  findBtn.disabled=true;result.textContent='Проверяю даты по календарю…';
  let offset=0;
  const step=()=>{if(token!==runId||!f.isConnected)return;try{
    const q=B.findPurchaseDate(state,args.account,amount,floor,d,offset,Math.min(89,offset+5),base);
    if(q.date){f.elements.namedItem('date').value=q.date;run();result.insertAdjacentHTML('afterbegin','<p class="note"><b>Первая подходящая дата: '+formatDate(q.date,true)+'</b>При дневном ориентире не ниже '+RUB(floor)+'. Считаем по указанному прогнозу; операция не записана.</p>');findBtn.disabled=false;return}
    offset+=6;if(offset>=90){result.textContent='На ближайшие 90 дней нет даты, сохраняющей такой дневной ориентир. Уменьши сумму или проверь доходы и платежи.';findBtn.disabled=false;return}
    result.textContent='Проверено '+offset+' из 90 дней…';setTimeout(step,0);
   }catch(err){result.textContent=err.message;findBtn.disabled=false}};
  setTimeout(step,0);
 }catch(err){result.textContent=err.message;findBtn.disabled=false}};
 });
}
function whyLimit(){
 const v=B.budgetView(state,today()),c=v.limitPlan,g=v.protection,r=v.recommendation,s=v.delayGuard;
 let body='<p class="sheet-description">Основной лимит: каждый день на 90 дней проверяются платежи, поступления и подушка. Дополнительно защищаем реальные деньги до ближайшего поступления. Выбирается меньший из этих лимитов. Если выбран запас на задержку, он тоже учитывается. Из результата вычитаются обычные траты сегодня.</p>'+heading('Запас на задержку доходов')+delayOptions(v.guardDelay)+small('0 дней — по графику. При 3 или 7 днях лимит рассчитывается осторожнее. Прогноз задержки на 7 дней всегда доступен.')+
 grouped(row('1. По плану','90 дней, включая сегодня',RUB(c.cap))+row('2. Только имеющиеся деньги','Платежи по '+formatDate(g.end,true)+' включительно',RUB(Math.min(g.cap,g.free+c.spent)))+
 (v.guardDelay?row('3. С запасом на задержку','На '+v.guardDelay+(v.guardDelay===3?' календарных дня':' календарных дней')+', учитывается в лимите',RUB(s.cap)):row('Дополнительно: задержка на 7 дней','Только сравнение, не влияет на лимит',RUB(B.calc(state,today(),'auto',null,{horizonDays:90,incomeDelay:7}).cap)))+(r.reason==='joint'?row('Защита счетов одновременно','Реально доступно сегодня во всех выбранных сценариях',RUB(v.jointToday)):'' )+row('Рекомендуемый ориентир','Ограничение: '+e(decisionLabel(v)),RUB(r.cap))+row('Повседневные сегодня','',RUB(c.spent))+row('Остаток на сегодня','',RUB(r.left)));
 const active=r.reason==='cash'?g:r.reason==='stress'?s:c,l=active.limit;
 if(r.reason==='joint'){body+=heading('Что ограничивает дневной ориентир')+small('Один вариант прогноза может требовать сохранить деньги на одной карте, другой — на другой. Сегодня расходуем только общую безопасную сумму на этих счетах. После фактического поступления или перевода лимит пересчитается.');}
 else if(active.shortfall){const q=active.shortfall;body+='<section class="note danger"><b>Разрыв '+formatDate(q.date)+'</b>Не хватает '+RUB(q.amount)+' · '+e(q.label)+'</section>';}
 else if(l&&l.label==='Защита отдельных счетов'){body+=heading('Что ограничивает дневной ориентир')+small('На отдельных счетах должны остаться деньги для будущих платежей. Даже если общий баланс положителен, на нужной карте может не хватить. Переводы между счетами автоматически не предполагаются.')+grouped(row('Контрольный день',formatDate(l.date,true))+row('Доступно с учётом будущих платежей каждого счёта','',RUB(l.available))+row('Расчёт дневного ориентира',RUB(l.available+l.spentIncluded)+' ÷ '+e(l.days)+' дн.',RUB(active.cap)));}
 else if(l){body+=heading('Что ограничивает дневной ориентир')+grouped(row('Контрольная дата',formatDate(l.date,true)+' · '+e(l.label))+
  row('Фактические деньги на счетах','',RUB(c.startSpend))+row('Поступления к этой точке','',RUB(l.income))+
  row('Обязательные платежи к этой точке','',RUB(l.expense))+row('Подушка','',RUB(c.buffer))+
  row('Остаток после платежей и подушки',l.spentIncluded?'Для расчёта прибавлено уже потраченное сегодня: '+RUB(l.spentIncluded):'Сегодняшние расходы уже вычтены из баланса',RUB(l.available))+
  row('Расчёт дневного ориентира',RUB(l.available+l.spentIncluded)+' ÷ '+e(l.days)+' дн.',RUB(active.cap))+(r.reason==='cash'&&active.cap>r.cap?row('Дополнительное ограничение','Имеющиеся свободные деньги с учётом уже потраченного',RUB(r.cap)):'') );}
 if(c.uncertainIncome.some(o=>o.date<=c.tailEnd)){const plan=B.calc(state,today(),'auto',null,{horizonDays:90,expectedFull:true});body+=heading('Вариант, если доходы поступят полностью')+small('Ожидаемая часть сверх минимума не участвует в дневном лимите до получения. Это сравнение, не разрешение на траты.')+grouped(row('Прогноз остатка через 90 дней при том же темпе','',RUB(B.projectionSummary(plan,r.cap,90).end))+row('Минимальный остаток в этом варианте','',RUB(B.projectionSummary(plan,r.cap,90).minimum)));}
 body+=heading('Резерв из имеющихся денег')+grouped(row('Текущий баланс','',RUB(c.startSpend))+row('Обязательные платежи','До '+formatDate(g.end,true),RUB(g.coverage.required))+row('Подушка · обеспечено','',RUB(g.coverage.bufferFunded))+row('На жизнь на весь этот период','Не дневной лимит',RUB(g.free)))+
 heading('Планы, учтённые в прогнозе');
 if(c.tailExpenses)body+=small('При расчёте дополнительно учтены платежи после 90 дней до '+formatDate(c.tailEnd,true)+': '+RUB(c.tailExpenses)+'.');
 const shown=c.plan.slice(0,100);
 body+=shown.length?grouped(shown.map(o=>row(e(o.name),formatDate(o.date,true)+(o.effectiveDate&&o.effectiveDate!==o.date?' · просрочено, включено на сегодня':'')+(o.tail?' · защита за 90 днями':'')+' · '+(o.to?'Перевод '+e(accName(o.account))+' → '+e(accName(o.to)):o.kind==='expense'?'Платёж':'Ожидаемый доход'),'<b>'+RUB(o.amount)+'</b>',btn('open-plan','Подтвердить','smallbtn outline',o.id))).join('')):empty('На этом отрезке нет запланированных операций.');
 if(c.plan.length>shown.length)body+=small('Для остальных записей открой календарь.');
 sheet('Как рассчитан лимит',body);
}
function txRow(t){
 const title=t.name||t.category||kindName[t.kind];
 const planned=t.occurrence?B.findOccurrence(state,t.occurrence):null;
 const detail=formatDate(t.date)+' · '+e(accName(t.account))+(planned?' · План на '+formatDate(planned.date,true):'')+(t.to?' → '+e(accName(t.to)):'')+(t.note?' · '+e(t.note):'')+(t.historical?' · Уже учтено в остатке':'');
 const sign=t.kind==='income'?'+':t.kind==='expense'?'−':'';
 return row(e(title),detail,'<b class="nums '+(t.kind==='income'?'positive':'')+'">'+sign+RUB(t.amount)+'</b>',btn('tx','Детали','smallbtn outline',t.id));
}
function opList(){
 const q=filterText.toLocaleLowerCase('ru').trim();
 const list=[...state.tx].reverse().sort((a,b)=>b.date.localeCompare(a.date)).filter(t=>(!filterKind||t.kind===filterKind)&&(!q||[t.name,t.category,t.note,t.date,accName(t.account),raw(t.amount)].join(' ').toLocaleLowerCase('ru').includes(q)));
 return list.length?grouped(list.slice(0,300).map(txRow).join(''))+(list.length>300?small('Показаны первые 300 операций. Используй поиск, чтобы уточнить список.'):''):empty('Операций пока нет или ничего не найдено.');
}
function operations(){
 return actionRow()+card('История операций','<div class="g2"><input class="search" id="search" type="search" placeholder="Поиск" aria-label="Поиск операций" value="'+e(filterText)+'"><select class="filter" id="filter-kind" aria-label="Тип операций">'+[['','Все типы'],...Object.entries(kindName)].map(([k,v])=>'<option value="'+k+'" '+(k===filterKind?'selected':'')+'>'+e(v)+'</option>').join('')+'</select></div><div id="op-list">'+opList()+'</div>');
}
function calendar(){
 const m=month, start=monthStart(m), end=monthStart(mshift(m,1));
 const all=B.instances(state,start,end,true);
 const tx=state.tx.filter(x=>x.date>=start&&x.date<end);
 const highlights=new Set([...all.map(x=>x.date),...tx.map(x=>x.date)]);
 const first=(new Date(start+'T12:00:00Z').getUTCDay()+6)%7;
 const count=new Date(Date.parse(end+'T12:00:00Z')-86400000).getUTCDate();
 let grid=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<span class="dow">'+d+'</span>').join('')+'<span></span>'.repeat(first);
 for(let i=1;i<=count;i++){const d=m+'-'+String(i).padStart(2,'0');grid+='<button type="button" class="'+(today()===d?'today ':'')+(highlights.has(d)?'has':'')+'" data-act="select-day" data-id="'+d+'" aria-pressed="'+(selected===d)+'">'+i+'</button>';}
 let ev=all.filter(x=>x.date===selected);
 let ts=tx.filter(x=>x.date===selected&&(!x.occurrence||!all.some(o=>o.id===x.occurrence&&o.date===selected)));
 if(calFilter){ev=ev.filter(x=>(x.to?'transfer':x.kind)===calFilter);ts=ts.filter(x=>x.kind===calFilter);}
 const overdue=B.instances(state,B.add(today(),-120),today(),false).filter(x=>x.kind==='expense'&&x.status==='late');
 let out=card(monthName(month),'<div class="calendar">'+grid+'</div>','<div class="action-row">'+iconBtn('month-prev','Предыдущий месяц','prev')+iconBtn('month-next','Следующий месяц','next')+'</div>');
 out+=card('События · '+formatDate(selected),'<div class="chips">'+[['','Все'],['income','Доходы'],['expense','Расходы'],['transfer','Переводы']].map(([k,v])=>chip('cal-filter',v,k,calFilter===k)).join('')+'</div>'+((ev.length||ts.length)?eventRows(ev)+grouped(ts.map(txRow).join('')):empty('На этот день записей нет.')),btn('new-tx-here','Добавить','smallbtn outline',selected,'plus'));
 if(overdue.length)out+=card('Просроченные платежи',eventRows(overdue.slice(-14)));
 out+=rulesCard();
 return out;
}
function rulesCard(kind){
 const list=state.rules.filter(r=>!r.id.startsWith('payroll-')&&(!kind||r.kind===kind));
 return card(kind==='income'?'Регулярные доходы':kind==='expense'?'Обязательные расходы':'Планы и повторения',list.length?grouped(list.map(r=>row(e(r.name),e({once:'Разово',daily:'Ежедневно',weekly:'Еженедельно',monthly:'Ежемесячно',yearly:'Ежегодно',custom:'Через каждые '+r.interval+' дн.'}[r.frequency]||'')+' · '+e(accName(r.account))+(r.end?' · до '+formatDate(r.end,true):'')+(r.enabled===false?' · На паузе':window.Payroll.suppressed(state,r)?' · Заменено расчётом зарплаты':''),'<b class="nums">'+RUB(r.amount)+'</b>',btn('rule','Изменить','smallbtn outline',r.id))).join('')):empty('Пока нет запланированных операций.'),btn('new-rule','Добавить','smallbtn outline',kind||'expense','plus'));
}
function chart(points,buffer){
 if(!points.length)return empty('Нет данных для прогноза.');
 const ns=points.map(p=>p.balance), ds=points.map(p=>p.delayed),min=Math.min(0,...ns,...ds),max=Math.max(min+1,buffer,...ns,...ds),w=340,h=121;
 const xx=i=>13+i*(w-26)/Math.max(1,points.length-1), yy=n=>h-13-(n-min)/(max-min)*(h-26);
 const path=xs=>xs.map((n,i)=>(i?'L':'M')+xx(i).toFixed(2)+' '+yy(n).toFixed(2)).join(' ');
 return '<svg class="chart" viewBox="0 0 '+w+' '+h+'" id="balance-chart" role="img" aria-label="Прогноз остатка: план и задержка доходов"><path class="axis" d="M13 '+yy(0)+'H327"/>'+(buffer?'<path class="buffer-axis" d="M13 '+yy(buffer)+'H327"/>':'')+'<path class="delay-forecast" d="'+path(ds)+'"/><path class="forecast" d="'+path(ns)+'"/><circle class="point" id="graph-point" cx="'+xx(ns.length-1)+'" cy="'+yy(ns[ns.length-1])+'" r="4"/></svg><input id="chart-slider" type="range" min="0" max="'+(points.length-1)+'" value="'+(points.length-1)+'" aria-label="День прогноза" style="width:100%;accent-color:var(--accent)"><div class="chart-summary"><span id="chart-date">'+formatDate(points[points.length-1].date)+'</span><b id="chart-value">'+RUB(ns[ns.length-1])+'</b></div><div class="chart-summary"><span>При задержке доходов</span><b id="chart-delayed">'+RUB(ds[ds.length-1])+'</b></div>';
}
let graphPoints=[],chartBuffer=0;
function analytics(){
 const view=B.budgetView(state,today()),c=view.forecast;
 const historical=chartPace==='history'&&view.history.rate!==null,rate=historical?view.pace:view.recommendation.cap;
 const normal=B.projectRate(c,rate),delayed=B.projectRate(view.stress,rate),stressLong=view.guardDelay===7?view.delayGuard:B.calc(state,today(),'auto',null,{horizonDays:90,incomeDelay:7}),normalSummary=B.projectionSummary(c,rate,chartDays),delaySummary=B.projectionSummary(view.stress,rate,chartDays);
 const accountWarning=(model,summary,label)=>summary.minimum>=c.buffer&&(model.shortfall||rate>model.cap&&model.limit?.label==='Защита отдельных счетов')?'<p class="note">'+label+': общий остаток может быть достаточным, но план не проходит проверку отдельных счетов. '+(model.shortfall?'Дефицит '+RUB(model.shortfall.amount)+' · '+formatDate(model.shortfall.date,true)+'.':'Контрольная точка '+formatDate(model.limit.date,true)+'.')+'</p>':'';
 chartBuffer=c.buffer;graphPoints=normal.slice(0,chartDays).map((p,i)=>({...p,delayed:delayed[i].balance}));
 const now=today().slice(0,7),prev=mshift(now,-1);
 const txm=m=>state.tx.filter(t=>t.date.startsWith(m));
 const sum=(list,filter)=>list.filter(filter).reduce((a,t)=>a+t.amount,0);
 const current=txm(now),previous=txm(prev),spent=sum(current,t=>t.kind==='expense'),last=sum(previous,t=>t.kind==='expense');
 const regularIncome=t=>t.kind==='income'&&!!t.occurrence&&state.rules.some(r=>r.id===t.occurrence.slice(0,-11)&&(r.frequency!=='once'||/^payroll-[as]-/.test(r.id)));
 const map=new Map();current.filter(t=>t.kind==='expense').forEach(t=>map.set(t.category||'Прочее',(map.get(t.category||'Прочее')||0)+t.amount));
 const bars=[...map].sort((a,b)=>b[1]-a[1]).map(([k,n])=>row(e(k),'<div class="bartrack"><span style="width:'+Math.floor(n/Math.max(1,spent)*100)+'%"></span></div>','<b>'+RUB(n)+'</b>')).join('');
 const last30=state.tx.filter(t=>t.date>=B.add(today(),-29)&&t.date<=today());
 let out=card('Прогноз остатка бюджета','<div class="chips">'+[30,60,90].map(n=>chip('chart-days',n+' дней',String(n),chartDays===n)).join('')+'</div>'+
 (view.history.rate!==null?'<div class="chips">'+chip('chart-pace','По лимиту','limit',!historical)+chip('chart-pace','По истории','history',historical)+'</div>':'')+
 '<div class="chart-rate small">Темп расходов: '+RUB(rate)+'/день · '+(historical?(view.historyModel.ready?view.historyModel.name:'среднее по записям'):'тот же 90-дневный лимит')+'</div>'+chart(graphPoints,c.buffer)+
 '<div class="chart-key"><span><i></i>Доходы по плану</span><span><i class="delay"></i>Задержка +7 дней</span><span><i class="zero"></i>0 ₽</span>'+(c.buffer?'<span><i class="hold"></i>Подушка '+RUB(c.buffer)+'</span>':'')+'</div>'+ 
 
 grouped(row('Минимум по плану',formatDate(normalSummary.minimumDate),RUB(normalSummary.minimum))+row('Минимум при задержке',formatDate(delaySummary.minimumDate),RUB(delaySummary.minimum)))+
 (normalSummary.minimum<c.buffer?'<p class="note danger">По плану возможно снижение ниже подушки.</p>':'')+(delaySummary.minimum<c.buffer?'<p class="note">При задержке возможно снижение ниже подушки.</p>':'')+
 accountWarning(view.limitPlan,normalSummary,'По графику доходов')+accountWarning(stressLong,delaySummary,'При задержке 7 дней')+
 (c.futureShortfall&&c.futureShortfall.date<=B.add(today(),chartDays-1)?small('Риск отдельного платежа: '+formatDate(c.futureShortfall.date)+' · '+RUB(c.futureShortfall.amount)+'.'):'')+
 '<details class="explain-details"><summary>Как читать график</summary>'+small('График показывает общий остаток счетов в расчёте на конец дня. Лимит дополнительно защищает каждый счёт отдельно. '+(view.guardDelay===7?'Задержка учтена в лимите.':'Задержка +7 дней — отдельный стресс-сценарий; не фактический долг.'))+'</details>');

 if(view.historyModel.ready){const h=view.historyModel;out+=card('Как оценены привычные траты',small('Проверено '+h.days+' завершённых дней, с обычными расходами в '+h.active+' из них. Каждая модель предсказывала 4 прошлые недели только по более ранним данным. Средняя абсолютная ошибка на неделях выбора модели:')+grouped(h.models.map(m=>row(e(m.name),h.selected===m.id?'Выбранная модель':'Сравнение',RUB(m.error))).join(''))+small(h.evaluation?'Независимая проверка самого выбора на 4 неделях: ошибка '+RUB(h.evaluation.weeklyMAE)+' в неделю; среднее недооценивание '+RUB(h.evaluation.weeklyUnderestimate)+'.':'Пока недостаточно записей для независимой проверки выбора (нужно 84 завершённых дня).')+small('Дни без записей считаются нулём по журналу, не доказательством отсутствия расходов. Оценка не меняет безопасный дневной лимит.'));}
 out+=card('Сравнение месяцев','<div class="metric-grid">'+metric('Расходы · '+monthName(now),RUB(spent))+metric('Расходы · '+monthName(prev),RUB(last))+metric('Доходы · '+monthName(now),RUB(sum(current,t=>t.kind==='income')))+metric('Доходы · '+monthName(prev),RUB(sum(previous,t=>t.kind==='income')))+metric('Платежи по плану и досрочные',RUB(sum(current,t=>t.kind==='expense'&&(!!t.occurrence||t.purpose==='loanExtra'))))+metric('Обычные · этот месяц',RUB(sum(current,t=>t.kind==='expense'&&!t.occurrence&&t.purpose!=='loanExtra')))+metric('Среднее за день · 30 дней',RUB(Math.floor(sum(last30,t=>t.kind==='expense'&&!t.occurrence)/30)))+metric('Регулярные доходы · этот месяц',RUB(sum(current,regularIncome)))+metric('Разовые доходы · этот месяц',RUB(sum(current,t=>t.kind==='income'&&!regularIncome(t))))+'</div>');
 return out+card('Планирование на год',small('Отдельный прогноз на 365 дней: сезонные платежи, страховки и накопления. Дневной лимит не меняется.'),btn('year-plan','План на 365 дней','outline full'))+card('Категории · этот месяц',bars?grouped(bars):empty('После первого расхода здесь появится статистика.'))+goalsCard()+loansCard();
}
function yearPlan(){
 const start=today(),initial=B.yearView(state,start);
 sheet('План на 365 дней','<p class="sheet-description">Длинный сценарий по графику, а не новый дневной лимит. Отображаются внесённые будущие доходы, платежи и запланированные переводы в накопления. Годовой ориентир учитывает выбранный запас задержки.</p>'+
 '<form class="form" id="year-scenario">'+field('Обычные траты в день, ₽',input('rate',raw(initial.rate),'inputmode="decimal" required'))+'<button type="submit" class="btn primary full">Пересчитать</button></form><div id="year-result"></div>',el=>{
 const f=el.querySelector('form'),result=el.querySelector('#year-result');
 function draw(v){result.innerHTML='<div class="metric-grid">'+metric('Лимит на главной',RUB(v.dailyCap))+metric('Ориентир на год',RUB(v.yearCap))+metric('Минимум по плану',RUB(v.summary.minimum))+metric('Через 365 дней',RUB(v.summary.end))+'</div>'+
 (v.shortfall?'<p class="note danger">Даже без новых покупок возможен дефицит '+formatDate(v.shortfall.date,true)+' · '+RUB(v.shortfall.amount)+' · '+e(v.shortfall.label)+'.</p>':v.limited?'<p class="note">При выбранном темпе годовой план или отдельный счёт не покрывает все обязательства и подушку.</p>':'<p class="note">При введённом графике и таком темпе известные обязательства покрыты.</p>')+
 small('До '+formatDate(v.through,true)+'. '+(v.tailExpenses?'Для годового ориентира дополнительно защищены платежи до '+formatDate(v.tailEnd,true)+'. ':'')+'Будущие суммы неопределённы; пополняй календарь. Минимум — '+formatDate(v.summary.minimumDate,true)+'.')+
 (v.excludedShortfalls.length?'<p class="note danger">Платежи вне расчёта: '+v.excludedShortfalls.map(x=>e(accName(x.account))+' · '+formatDate(x.date,true)+' · нехватка '+RUB(x.amount)).join('; ')+' . В годовом бюджете они не вычитаются; запланируй пополнение этих счетов.</p>':'')+
 heading('По месяцам')+grouped(v.months.map(m=>row(monthName(m.month)+' · '+m.days+' дн.',small('Доход '+RUB(m.income)+' · платежи '+RUB(m.expense)+' · накопления '+RUB(m.saving)+' · жизнь '+RUB(m.ordinary)+' · минимум '+RUB(m.minimum)),'<b class="'+(m.end<v.buffer?'negative':'positive')+'">'+RUB(m.end)+'</b>')).join('')); }
 draw(initial);f.addEventListener('submit',ev=>{ev.preventDefault();try{draw(B.yearView(state,start,nonnegative(f.elements.namedItem('rate').value)))}catch(err){result.textContent=err.message}});
 });
}
function goalsCard(){
 const balances=state.goals.some(g=>g.reserveAccount)?B.calc(state,today()).balances:null;
 return card('Накопительные цели',state.goals.length?grouped(state.goals.map(g=>{
 const q=B.goalProgress(state,g,today(),balances),n=q.remaining, percent=Math.min(100,Math.floor(q.saved/Math.max(1,g.target)*100)), eta=n===0?'Цель достигнута':g.monthly>0?'Около '+Math.ceil(n/g.monthly)+' мес. при '+RUB(g.monthly)+' в месяц':'Укажи взнос, чтобы получить прогноз';
 const mode=q.protected?'Защищено: '+e(accName(g.reserveAccount))+' вне расчёта':'Информационная цель';
 return '<div class="goal-item">'+row(e(g.name),mode+' · '+eta+(q.deadline?' · Срок '+formatDate(q.deadline,true):'')+(q.nextContribution!==null?' · В среднем '+RUB(q.nextContribution)+' с каждого из '+q.receipts+' ожидаемых поступлений (включая запланированные взносы).':'')+(q.protected&&q.planned?' · Запланировано до '+formatDate(q.planningEnd,true)+': '+RUB(q.planned)+'. Ещё нужно запланировать '+RUB(q.unplanned)+(q.planned>q.remaining?' (план превышает цель)':''):'')+'<div class="bartrack"><span style="width:'+percent+'%"></span></div>','<b>'+RUB(q.saved)+'</b>'+small('из '+RUB(g.target)))+'<div class="action-row">'+btn('goal','Изменить','smallbtn outline',g.id)+(q.protected&&q.unplanned?btn('goal-contribute','Запланировать взнос','smallbtn outline',g.id):'')+'</div></div>';
 }).join('')):empty('Цели могут быть информационными или привязанными к отдельному защищённому счёту.'),btn('goal','Добавить','smallbtn outline','','plus'));
}
function loansCard(){
 return card('Кредиты и досрочное погашение',state.loans.length?grouped(state.loans.map(l=>row(e(l.name),'Платёж '+RUB(l.payment)+' · '+e(l.rate)+' % годовых','<b>'+RUB(l.principal)+'</b>',btn('loan-detail','Расчёт','smallbtn outline',l.id))).join('')):empty('Параметры кредита нужны для прогноза. Обязательные платежи отдельно внеси в календарь.'),btn('loan','Добавить','smallbtn outline','','plus'));
}
function accountsCard(){
 const c=B.calc(state,today(),'auto');
 return card('Счета',state.accounts.length?grouped(state.accounts.map(a=>row(e(a.name),(a.spendable?'Участвует в расчёте':'Не участвует в расчёте')+' · '+(a.needsReview?'Нужно сверить заново':B.lastCheckedDate(state,a.id)?'Сверено '+formatDate(B.lastCheckedDate(state,a.id),true):'Сверка не отмечена'),'<b>'+RUB(c.balances[a.id])+'</b>',btn('account','Изменить','smallbtn outline',a.id))).join('')):empty('Добавь карту, счёт или наличные.'),btn('account','Добавить','smallbtn outline','','plus'));
}
let categoryKind='expense';
function categorySheet(kind=categoryKind){
 categoryKind=kind==='income'?'income':'expense';
 const names=B.categoryList(state,categoryKind);
 sheet('Категории', '<div class="chips">'+chip('category-kind','Расходы','expense',categoryKind==='expense')+chip('category-kind','Доходы','income',categoryKind==='income')+'</div>'+
 '<p class="sheet-description">Категории доступны в операциях и регулярных планах выбранного типа.</p>'+
 btn('category-add','Добавить категорию','primary full','','plus')+
 grouped(names.map(n=>row(e(n),'','',btn('category-edit','Изменить','smallbtn outline',n))).join('')));
}
function categoryForm(oldName=null){
 const kind=categoryKind;
 form((oldName===null?'Новая категория':'Изменить категорию')+' '+(kind==='income'?'доходов':'расходов'),
  field('Название',input('name',oldName??'','required maxlength="100" placeholder="'+(kind==='income'?'Например, Подработка':'Например, Гараж')+'"')),
  d=>edit(s=>B.changeCategory(s,oldName,d.name,kind),oldName===null?'Категория добавлена':'Категория сохранена'),
  {description:oldName===null?'Появится в списке операций и регулярных планов.':'Название обновится только в операциях и правилах выбранного типа. Суммы и даты не изменятся.'});
}
const P=window.Payroll;
const payrollDefault=()=>({enabled:false,account:state.accounts[0]?.id||'',start:today(),salary:0,week:[0,480,480,480,480,480,0],advanceDay:25,salaryDay:10,advanceOffset:0,salaryOffset:1,premiumOffset:2,premium:0,premiumFloor:0,replacedRules:[],premiumBase:[],tax:1300,dues:0,advanceCut:15,dailyVacation:0,vacationDays:28,extraDays:0,aidPercent:0,aidIncluded:false,includeBase:true,allowances:[],leaves:[],hours:{},norms:{},rates:{},monthlyTotals:{},monthlyExtras:[],taxReserve:{},vacationAuto:false,vacationHistory:{},actualAdvance:{},payDates:{},online:true});
const payrollConfig=()=>state.settings.payroll||payrollDefault();
const offsetOptions=[[-1,'Следующий'],[0,'Текущий'],[1,'Предыдущий'],[2,'Позапрошлый'],[3,'Три месяца назад']];
const percentInput=(k,v)=>input(k,(v/100).toFixed(2),'type="number" step="0.01" min="0" max="1000" required');
const pctVal=v=>{const n=Math.round(Number(v)*100);if(!Number.isFinite(n)||n<0)throw Error('Проверь процент');return n};
function updatePayrollCalendar(manual){
 if(!proto?.refreshPayrollCalendar){if(manual)toast('Календарь уже встроен. Обновление доступно в Android.');return}
 if(manual)toast('Проверяю календарь…');
 proto.refreshPayrollCalendar(!!manual);
}
window.onPayrollCalendar=(raw,manual)=>{
 if(!raw){if(manual)toast('Не удалось обновить. Сохранённый календарь работает.');return}
 try{const c=P.validateCalendar(JSON.parse(raw));const old=state.settings.payrollCalendar||{};
 if(JSON.stringify({...old,...c})!==JSON.stringify(old)){save({...state,settings:{...state.settings,payrollCalendar:{...old,...c}}});}
 if(manual)toast('Производственный календарь обновлён');
 }catch(err){if(manual)toast('Календарь не обновлён: '+err.message)}
};
function payrollCard(){
 const p=payrollConfig();
 const data=p.salary?P.month(p,today().slice(0,7),{...P.bundled,...state.settings.payrollCalendar}):null;
 return card('Зарплата · экспериментально',small(p.enabled?'Доходы рассчитываются автоматически.':'Необязательный расчёт зарплаты и отпуска.')+(data?grouped(row('Начисление за этот месяц','Оценка, без премии',RUB(data.gross))+row('Премия за этот месяц','Будет выплачена позже',RUB(data.premium))):'')+btn('payroll','Открыть','outline full'));
}
function payrollPreviewRow(i,enabled,detail){return row(e(i.name),formatDate(i.date,true)+(detail&&i.note?' · '+e(i.note):'')+(i.status==='received'?' · Получено':i.status==='skipped'?' · Пропущено':''),'<b class="nums">'+RUB(i.amount)+'</b>'+small(i.status==='received'||i.status==='skipped'?'Не будущий доход':(enabled?'В лимите: ':'При включении: ')+RUB(i.minimum??i.amount)))}
function payrollSheet(){
 if(!mustAccount())return;
 const p=payrollConfig(),cal={...P.bundled,...state.settings.payrollCalendar};
 const rec=state.rules.filter(r=>r.kind==='income'&&!r.id.startsWith('payroll-')&&r.enabled!==false);
 const received=P.receivedAdvances(state),preview=p.salary?(p.enabled?B.instances(state,today(),B.add(today(),91),false).filter(i=>i.ruleId.startsWith('payroll-')):P.projection(p,today(),B.add(today(),90),cal,received)):[];
 const effect=p.salary?P.impact(p,today(),B.add(today(),365),cal,received).filter(i=>!state.tx.some(t=>t.occurrence?.startsWith(i.id+':'))):[];
 sheet('Расчёт зарплаты · экспериментально',small('Экспериментальная функция. Проверь прогноз по расчётному листку.')+
 '<div class="pw-summary">'+small('Автоматический расчёт')+'<b>'+ (p.enabled?'Включён':'Выключен')+'</b>'+ (p.salary?small('Оклад '+RUB(p.salary)+' · '+e(accName(p.account))):small('Настройка займёт четыре простых шага.'))+'</div>'+btn('payroll-wizard',p.salary?'Настроить зарплату':'Начать настройку','primary full')+(p.enabled?btn('payroll-disable','Отключить расчёт','outline full'):'')+
 '<div class="pw-quick">'+(p.salary?btn('payroll-leaves','Мои отпуска','outline full')+btn('payroll-breakdown','Как рассчитана сумма','outline full'):'')+'</div>'+
 pwDetails('Дополнительные настройки',grouped(row('Оклад и даты выплат','Счёт, периоды, удержания','',btn('payroll-config','Настроить','smallbtn outline'))+
 row('Надбавки и премия',p.allowances.length+' надбавок · '+p.premium/100+'% премия','',btn('payroll-allowances','Открыть','smallbtn outline'))+
 row('Рабочее время','График, нормы и фактические часы','',btn('payroll-hours','Открыть','smallbtn outline'))+
 row('Разовые начисления',(p.monthlyExtras||[]).length+' записей · доплаты, замещения, премии','',btn('payroll-extras','Открыть','smallbtn outline'))+
 row('Резерв НДФЛ','Обычные доходы РФ · по годам','',btn('payroll-tax-reserve','Открыть','smallbtn outline'))+
 row('Отпуск и матпомощь',p.leaves.length+' периодов','',btn('payroll-leave-settings','Настроить','smallbtn outline'))+
 row('Средний заработок для отпуска',p.vacationAuto?'По истории (при 12 полных записях)':'Ручное среднее','',btn('payroll-vacation-history','Открыть','smallbtn outline'))+
 row('Уже полученные авансы','Для окончательного расчёта','',btn('payroll-advance','Указать','smallbtn outline'))+
 row('Особые даты выплат','Досрочная зарплата перед праздниками','',btn('payroll-dates','Открыть','smallbtn outline'))+row('Календарь',Object.keys(cal).join(', '),'',btn('payroll-calendar','Обновить','smallbtn outline'))+(!p.enabled?row('Автоматический расчёт','Ручная настройка для опытных пользователей','',btn('payroll-enable','Включить','smallbtn outline')):'')))+
 (p.salary&&rec.length?'<p class="note">При включении выбери прежние правила для временной замены. При выключении они автоматически вернутся.</p>':'')+
 (!cal[+today().slice(0,4)]||!cal[+B.add(today(),90).slice(0,4)]?'<p class="note">На часть периода календарь ещё не подтверждён: прогноз предварительный.</p>':'')+(effect.length?'<section class="note"><b>После отпуска выплаты будут меньше</b>'+small('Не трать отпускные как дополнительный доход: снижение выплат относительно обычного графика составляет '+RUB(effect.reduce((n,i)=>n+i.reduction,0))+'. Это ориентир, не отдельное списание средств.')+grouped(effect.slice(0,12).map(i=>row(e(i.name),formatDate(i.date,true)+' · ожидается '+RUB(i.expected),'<b class="negative">−'+RUB(i.reduction)+'</b>')).join(''))+'</section>':'')+heading('Ближайшие 90 дней')+small(p.enabled?'Ожидаемые выплаты не являются текущим остатком. В лимит входит только указанная надёжная часть.':'Предварительный расчёт. Пока модуль выключен, эти выплаты не участвуют в лимите.')+(preview.length?grouped(preview.slice(0,3).map(i=>payrollPreviewRow(i,p.enabled,false)).join(''))+pwDetails('Все выплаты и подробности',grouped(preview.map(i=>payrollPreviewRow(i,p.enabled,true)).join(''))):empty('Нет расчётных выплат. Настрой оклад и даты.')));
}
// The four setup screens edit a private draft; only the final review saves.
const pwWeek=[0,480,480,480,480,480,0];
const pwTitles=['Оклад и надбавки','Даты выплат','График работы','Отпуск и матпомощь','Проверь прогноз'];
const pwDetails=(title,body)=>'<details class="pw-details"><summary>'+e(title)+'</summary><div class="pw-fields">'+body+'</div></details>';
function payrollWizard(){
 if(!mustAccount())return;
 clearTimeout(timer);$('#toast').hidden=true;
 let draft=clone(payrollConfig()),stage=0;
 const originallyEnabled=!!draft.enabled;
 const old=state.rules.filter(r=>r.kind==='income'&&r.enabled!==false&&!r.id.startsWith('payroll-'));
 const cal=()=>({...P.bundled,...state.settings.payrollCalendar});
 const number=(name,value,min,max,step='1')=>input(name,value,'type="number" min="'+min+'" max="'+max+'" step="'+step+'" required');
 const allowanceRow=(a,i,base)=>'<div class="pw-item" data-pw-allow="'+i+'">'+
 '<div class="pw-item-head"><b>Надбавка</b><button type="button" class="btn outline smallbtn" data-pw-remove>Убрать</button></div>'+
 field('Название',input('an'+i,a.name||'','required maxlength="80" placeholder="Например, за стаж"'))+
 '<div class="g2">'+field('Тип',select('at'+i,[['percent','Процент от оклада'],['fixed','Сумма в ₽']],a.type||'percent'))+field('Размер',input('av'+i,a.type==='fixed'?raw(a.amount):a.percent?String(a.percent/100):'','inputmode="decimal" required'))+'</div>'+
 check('ab'+i,'Входит в расчёт премии',base)+'</div>';
 const leaveRow=(l,i)=>'<div class="pw-item" data-pw-leave="'+i+'"><div class="pw-item-head"><b>Период отпуска</b><button type="button" class="btn outline smallbtn" data-pw-remove>Убрать</button></div>'+field('Первый день',input('lf'+i,l.from||'','type="date" required'))+field('Последний день',input('lt'+i,l.to||'','type="date" required'))+check('la'+i,'Матпомощь с этой частью отпуска',l.aid)+'</div>';
 const payRow=i=>row(e(i.name),formatDate(i.date,true)+(i.status==='received'?' · Получено':i.status==='skipped'?' · Пропущено':''),'<b class="nums">'+RUB(i.amount)+'</b>'+small(i.status==='received'||i.status==='skipped'?'Уже закрыто':'В лимите: '+RUB(i.minimum??i.amount)));
 function read(f,strict=true){
  const d=Object.fromEntries(new FormData(f).entries()),q=clone(draft);
  if(stage===0){
   q.account=d.account;q.salary=amt(d.salary,true);q.premium=pctVal(d.premium);q.tax=pctVal(d.tax);q.dues=pctVal(d.dues);
   q.allowances=[];q.premiumBase=[];
   for(const el of f.querySelectorAll('[data-pw-allow]')){
    const i=el.dataset.pwAllow,a=draft.allowances[+i]||{},type=d['at'+i],v=d['av'+i],name=val(d['an'+i],'Название надбавки');
    if(d['ab'+i])q.premiumBase.push(q.allowances.length);
    q.allowances.push({...a,name,type,percent:type==='percent'?pctVal(v.replace(',','.')):a.percent||0,amount:type==='fixed'?nonnegative(v):a.amount||0});
   }
   if(q.tax+q.dues>=10000)throw Error('НДФЛ и другие удержания должны быть меньше 100% вместе');
  }else if(stage===1){
   Object.assign(q,{start:d.start,advanceDay:+d.advanceDay,salaryDay:+d.salaryDay,advanceCut:+d.advanceCut,advanceOffset:+d.advanceOffset,salaryOffset:+d.salaryOffset,premiumOffset:+d.premiumOffset});
   if(q.salaryOffset<q.advanceOffset||q.salaryOffset===q.advanceOffset&&q.salaryDay<=q.advanceDay)throw Error('Окончательная зарплата должна выплачиваться после аванса за тот же месяц.');
  }else if(stage===2){
   q.online=!!d.online;
   if(d.schedule==='cycle')q.cycle={start:d.cycleStart,on:+d.cycleOn,off:+d.cycleOff,minutes:Math.round(+d.cycleHours*60)};
   else{delete q.cycle;q.week=d.schedule==='five'?pwWeek.slice():[0,1,2,3,4,5,6].map(i=>Math.round(+d['w'+i]*60));}
   if(!q.cycle&&q.week.every(x=>!x))throw Error('Укажи рабочие часы хотя бы в один день.');
  }else if(stage===3){
   q.vacationDays=+d.vacationDays;q.extraDays=+d.extraDays;q.dailyVacation=nonnegative(d.dailyVacation);q.aidPercent=pctVal(d.aidPercent);
   q.leaves=[];
   for(const el of f.querySelectorAll('[data-pw-leave]')){
    const i=el.dataset.pwLeave,l=draft.leaves[+i],from=d['lf'+i],to=d['lt'+i],aid=!!d['la'+i];
    if(!from||!to||to<from)throw Error('Проверь начало и конец каждого отпуска.');
    // Preserve a previously chosen employer payment date if the leave start stays the same.
    const pay=l&&l.from===from?l.pay:P.vacationPayDate(from,cal());
    q.leaves.push({id:l?.id||B.uid(),from,to,pay,aid,aidPay:l&&l.from===from?l.aidPay||pay:pay});
   }
  }else{
   q.replacedRules=old.filter((r,i)=>d['pause'+i]).map(r=>r.id);
   if(strict&&old.some((r,i)=>(r.salary||/зарплат|аванс|преми|salary|paycheck|bonus|advance/i.test(r.name+' '+r.category))&&!d['pause'+i])&&!d.reviewed)throw Error('Отметь прежние планы зарплаты и аванса или подтверди, что оставшиеся доходы не дублируют выплаты.');
  }
  return P.validate(q,state.accounts);
 }
 function candidate(q){
  let s=clone(state);s.settings.payroll={...q,enabled:true};
  s=B.validate(s);P.sync(s,today());s=B.validate(s);B.budgetView(s,today());
  return s;
 }
 function show(){
  const p=draft,stepNum=stage+1;
  let body='',desc='',next='Далее';
  if(stage===0){
   desc='Суммы до удержаний, как в расчётном листке. Надбавки добавляй только при необходимости.';
   body=field('Оклад в месяц, ₽',input('salary',p.salary?raw(p.salary):'','inputmode="decimal" required placeholder="Например, 80000"'))+
   field('Счёт для зарплаты',select('account',accounts(),p.account))+
   '<div class="pw-section"><h3>Надбавки</h3><div id="pw-items">'+p.allowances.map((a,i)=>allowanceRow(a,i,p.premiumBase.includes(i))).join('')+'</div><button id="pw-add" type="button" class="btn outline full">+ Добавить надбавку</button></div>'+
   field('Ежемесячная премия, %',percentInput('premium',p.premium))+small('Премия считается от оклада и отмеченных надбавок.')+
   pwDetails('Налоги и другие удержания',field('НДФЛ, % (примерная ставка)',percentInput('tax',p.tax))+field('Другие удержания, %',percentInput('dues',p.dues))+small('Расчёт на руки приблизительный; проверяй квиток.'));
  }else if(stage===1){
   desc='Укажи обычные даты, даже если перед праздниками выплаты приходят раньше.';
   body='<div class="g2">'+field('Аванс, число месяца',number('advanceDay',p.advanceDay,1,31))+field('Зарплата, число месяца',number('salaryDay',p.salaryDay,1,31))+'</div>'+
   field('Зарплата за какой месяц',select('salaryOffset',offsetOptions.slice(0,4),p.salaryOffset))+
   (p.premium?field('Премия за какой месяц',select('premiumOffset',offsetOptions,p.premiumOffset)):'<div hidden>'+select('premiumOffset',offsetOptions,p.premiumOffset)+'</div>')+
   field('Начать прогноз с даты',input('start',p.start,'type="date" required'))+
   small('Праздничные переносы учитываются по календарю. Если зарплата уже пришла досрочно, подтверди старый план фактической датой: дата начала сама по себе не исключает будущую выплату.')+
   pwDetails('Особенности аванса',field('Аванс за какой месяц',select('advanceOffset',offsetOptions.slice(0,4),p.advanceOffset))+field('Аванс за дни с 1-го по',number('advanceCut',p.advanceCut,1,31)));
  }else if(stage===2){
   desc='Выбери свой график. Для обычной пятидневки ничего больше заполнять не надо.';
   const typical=JSON.stringify(p.week)===JSON.stringify(pwWeek);
   body=field('График',select('schedule',[['five','5/2, 8 часов'],['cycle','Сменный по циклу'],['custom','Своя рабочая неделя']],p.cycle?'cycle':typical?'five':'custom'))+
   '<div id="pw-cycle" class="pw-fields">'+field('Первый рабочий день цикла',input('cycleStart',p.cycle?.start||today(),'type="date" required'))+'<div class="g2">'+field('Смен подряд',number('cycleOn',p.cycle?.on||2,1,31))+field('Выходных подряд',number('cycleOff',p.cycle?.off||2,1,31))+'</div>'+field('Часов за смену',number('cycleHours',(p.cycle?.minutes||720)/60,0.01,24,'0.01'))+'</div>'+
   '<div id="pw-week" class="pw-fields">'+['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'].map((n,i)=>field(n+', часов',number('w'+i,p.week[i]/60,0,24,'0.01'))).join('')+'</div>'+
   check('online','Обновлять производственный календарь автоматически',p.online)+small('Встроенный календарь работает без интернета. Фактические часы и разовые доплаты можно уточнить позднее.');
  }else if(stage===3){
   desc='Если отпуск пока не планируешь, просто нажми «Далее».';
   body='<div class="g2">'+field('Дней отпуска в год',number('vacationDays',p.vacationDays,0,366))+field('Дополнительных дней',number('extraDays',p.extraDays,0,366))+'</div>'+
   field('Матпомощь, % от оклада',percentInput('aidPercent',p.aidPercent))+small('100% — один оклад. Если матпомощи нет, оставь 0.')+
   '<div class="pw-section"><h3>Запланированные отпуска</h3><div id="pw-items">'+p.leaves.map(leaveRow).join('')+'</div><button id="pw-add" type="button" class="btn outline full">+ Добавить период</button></div>'+
   field('Средний заработок за день, ₽ (если известен)',input('dailyVacation',p.dailyVacation?raw(p.dailyVacation):'','inputmode="decimal" placeholder="Необязательно"'))+
   small('Без среднего заработка отпускные не будут выдумываться. Программа всё равно учтёт снижение зарплаты после отпуска. Историю 12 месяцев можно заполнить отдельно.');
  }else{
   desc='Предварительный прогноз на 90 дней. До включения фактические остатки и старые планы не меняются.';
   body='<div id="pw-preview" aria-live="polite"></div>'+
   (old.length?'<div class="pw-section"><h3>Прежние запланированные доходы</h3>'+small('Отметь те, которые новый расчёт должен заменить. Остальные доходы останутся.')+old.map((r,i)=>check('pause'+i,r.name+' · '+B.money(r.amount),p.replacedRules.includes(r.id))).join('')+check('reviewed','Оставшиеся доходы не дублируют зарплату и аванс',false)+'</div>':'')+
   small('Если уже полученная выплата осталась в прогнозе, не включай расчёт, пока не уточнишь старый план. Прогноз приблизительный. В лимит попадёт только надёжная часть дохода.');
   next=originallyEnabled?'Сохранить изменения':'Включить прогноз';
  }
  const progress=stage<4?'<div class="pw-progress" aria-label="Шаг '+stepNum+' из 4">'+Array.from({length:4},(_,i)=>'<span class="'+(i<=stage?'done':'')+'"></span>').join('')+'</div>'+small('Шаг '+stepNum+' из 4'):'';
  sheet(pwTitles[stage],progress+'<p class="sheet-description">'+e(desc)+'</p><form class="form pw-form">'+body+'<div class="error" role="alert"></div><div class="action-row">'+(stage?'<button type="button" class="btn outline" id="pw-back">Назад</button>':'')+'<span class="spacer"></span><button type="submit" class="btn primary">'+next+'</button></div>'+(!originallyEnabled&&stage===4?'<button type="button" id="pw-off" class="btn outline full">Сохранить без включения</button>':'')+'</form>',el=>{
   const f=el.querySelector('form'),err=f.querySelector('.error');let busy=false,counter=stage===0?p.allowances.length:p.leaves.length;
   const refreshSchedule=()=>{const v=f.elements.schedule?.value;if(v){for(const [id,on] of [['pw-cycle',v==='cycle'],['pw-week',v==='custom']]){const n=f.querySelector('#'+id);n.hidden=!on;for(const x of n.querySelectorAll('input'))x.disabled=!on;}}};
   if(stage===2){refreshSchedule();f.elements.schedule.addEventListener('change',refreshSchedule)}
   const preview=()=>{if(stage!==4)return;const box=f.querySelector('#pw-preview');try{const q=read(f,false),s=candidate(q),xs=B.instances(s,today(),B.add(today(),90),false).filter(i=>i.ruleId.startsWith('payroll-'));box.innerHTML='<div class="pw-preview"><h3>Ожидаемые поступления</h3>'+ (xs.length?grouped(xs.slice(0,3).map(payRow).join(''))+(xs.length>3?pwDetails('Все остальные выплаты на 90 дней',grouped(xs.slice(3).map(payRow).join(''))):''):empty('На этот период выплат пока нет.'))+'</div>'+(q.leaves.some(l=>l.to>=today()&&!P.vacationQuote(q,l).gross)?'<p class="note">Отпускные пока не рассчитаны: укажи средний заработок. Снижение зарплаты учитывается.</p>':'');}catch(ex){box.textContent=ex.message||'Не удалось рассчитать прогноз'}};
   if(stage===4){f.addEventListener('change',preview);preview()}
   f.addEventListener('click',ev=>{
    const target=ev.target.closest('button');if(!target)return;
    if(target.id==='pw-add'){
     const list=f.querySelector('#pw-items');if(list.children.length>=(stage===0?20:100)){err.textContent='Достигнут предел записей';return}
     list.insertAdjacentHTML('beforeend',stage===0?allowanceRow({},counter++,false):leaveRow({},counter++));
    }else if(target.hasAttribute('data-pw-remove')){target.closest('.pw-item').remove()}
    else if(target.id==='pw-back'){
     // Back is navigation, not a save. Keep valid changes from this step.
     try{if(f.checkValidity())draft=read(f,false)}catch{}
     stage--;show();
    }else if(target.id==='pw-off'){
     try{const q=read(f,false);edit(s=>{s.settings.payroll={...q,enabled:false}},'Настройки сохранены. Расчёт выключен');payrollSheet()}catch(ex){err.textContent=ex.message}
    }
   });
   f.addEventListener('submit',ev=>{ev.preventDefault();if(busy||!f.isConnected)return;try{const q=read(f);if(stage<4){draft=q;stage++;show()}else{busy=true;candidate(q);edit(s=>{s.settings.payroll={...q,enabled:true}},'Зарплата включена в прогноз');payrollSheet()}}catch(ex){busy=false;err.textContent=ex.message||'Проверь настройки'}});
  });
 }
 show();
}
function payrollForm(enable=false){
 const p=payrollConfig(), old=state.rules.filter(r=>r.enabled!==false&&r.kind==='income'&&!r.id.startsWith('payroll-'));
 form('Настройки зарплаты',field('На какой счёт поступает',select('account',accounts(),p.account))+
 field('Оклад в месяц, ₽',input('salary',raw(p.salary),'inputmode="decimal" required'))+
 check('enabled','Включить рассчитанные выплаты в бюджет',p.enabled||enable)+
 field('С какой даты',input('start',p.start,'type="date" required'))+
 field('Аванс: число месяца',input('advanceDay',p.advanceDay,'type="number" min="1" max="31" required'))+
 field('Аванс: за какой месяц',select('advanceOffset',offsetOptions.slice(0,4),p.advanceOffset))+
 field('Аванс: оплаченные часы до числа включительно',input('advanceCut',p.advanceCut,'type="number" min="1" max="31" required'))+
 field('Зарплата: число месяца',input('salaryDay',p.salaryDay,'type="number" min="1" max="31" required'))+
 field('Зарплата: за какой месяц',select('salaryOffset',offsetOptions.slice(0,4),p.salaryOffset))+
 field('Премия: за какой месяц (в составе зарплаты)',select('premiumOffset',offsetOptions,p.premiumOffset))+
 field('НДФЛ, % (оценка)',percentInput('tax',p.tax))+field('Другие удержания, %',percentInput('dues',p.dues))+
 check('includeBase','Учитывать рассчитанный основной доход в дневном лимите',p.includeBase)+small('Премии, отпускные и неопределённые выплаты остаются в ожидаемом прогнозе, но не увеличивают безопасный лимит до подтверждения.')+
 check('online','Автоматически обновлять календарь через интернет',p.online)+
 (old.length?heading('Какие старые правила временно заменить')+old.map((r,i)=>check('pause'+i,r.name+' · '+B.money(r.amount),p.replacedRules?.includes(r.id))).join('')+check('reviewed','Я проверил другие доходы, двойного учёта нет',false):''),
 d=>edit(s=>{
  if(d.enabled&&old.some((r,i)=>(r.salary||/зарплат|аванс|преми/i.test(r.name+' '+r.category))&&!d['pause'+i])&&!d.reviewed)throw Error('Выбери прежние правила для паузы или подтверди, что оставшиеся доходы не дублируют зарплату.');
  s.settings.payroll={...p,account:d.account,salary:amt(d.salary,true),enabled:!!d.enabled,start:d.start,advanceDay:+d.advanceDay,salaryDay:+d.salaryDay,advanceCut:+d.advanceCut,advanceOffset:+d.advanceOffset,salaryOffset:+d.salaryOffset,premiumOffset:+d.premiumOffset,tax:pctVal(d.tax),dues:pctVal(d.dues),includeBase:!!d.includeBase,online:!!d.online,replacedRules:old.filter((r,i)=>d['pause'+i]).map(r=>r.id)};
 },'Настройки расчёта сохранены'),{description:'Расчёт после удержаний приблизительный; прошлые операции не изменяются. Если выплаты ранее были введены вручную, выбери дату начала после них.'});
}
function payrollAllowances(){
 const p=payrollConfig();if(!p.salary){toast('Сначала введи оклад');return payrollForm()}
 const a=p.allowances;
 const allowance=(v,k)=>field('Вид надбавки',select('type'+k,[['percent','Процент от оклада'],['fixed','Фиксированная сумма']],v.type||'percent'))+field('Процент',percentInput('a'+k,v.percent||0))+field('Фиксированная сумма, ₽',input('f'+k,raw(v.amount||0),'inputmode="decimal"'))+check('pr'+k,'Пропорционально отработанным часам',v.prorate!==false)+check('adv'+k,'Учитывать при расчёте аванса (если пропорционально часам)',v.advance!==false)+check('b'+k,'Включить эту надбавку в базу премии',k!=='new'&&p.premiumBase.includes(+k));
 form('Надбавки и премия',a.map((v,i)=>field('Название надбавки',input('n'+i,v.name,'maxlength="80"'))+allowance(v,String(i))).join('')+
 (a.length<20?heading('Добавить надбавку')+field('Название (необязательно)',input('newName','','maxlength="80"'))+allowance({percent:0},'new'):'')+
 field('Премия, % от оклада и выбранных надбавок',percentInput('premium',p.premium))+
 field('Доля премии для безопасного лимита, %',percentInput('premiumFloor',p.premiumFloor||0))+small('0% — не полагаться на премию до получения. Только выбирай больше, если поступление действительно предсказуемо.'),
 d=>edit(s=>{const next=[],base=[];const add=(name,k)=>{if(d['b'+k]||k==='new'&&d.newBase)base.push(next.length);next.push({name,type:d['type'+k],percent:pctVal(d['a'+k]||0),amount:nonnegative(d['f'+k]),prorate:!!d['pr'+k],advance:!!d['adv'+k]})};a.forEach((v,i)=>{if(d['n'+i].trim())add(d['n'+i],String(i))});if(d.newName?.trim())add(d.newName,'new');s.settings.payroll={...p,allowances:next,premiumBase:base,premium:pctVal(d.premium),premiumFloor:pctVal(d.premiumFloor)}},'Надбавки сохранены'),{description:'Пустое название удалит надбавку. Независимые от часов надбавки начисляются полностью при окончательной зарплате.'});
}
function payrollBreakdown(){
 const p=payrollConfig();if(!p.salary)return payrollForm();
 const cal={...P.bundled,...state.settings.payrollCalendar};
 sheet('Расшифровка начислений',field('Месяц',input('payroll-month',today().slice(0,7),'type="month"'))+'<div id="payroll-breakdown"></div>',el=>{
  const draw=()=>{const m=el.querySelector('[name=payroll-month]').value;if(!/^20\d\d-\d\d$/.test(m))return;
   const v=P.month(p,m,cal);el.querySelector('#payroll-breakdown').innerHTML=grouped(row('Часы','Отработано / норма',e(v.actual/60)+' / '+e(v.norm/60))+row('Оклад по часам','',RUB(v.base))+p.allowances.map((a,i)=>row(e(a.name),'',RUB(v.extras[i]))).join('')+v.extraItems.map(x=>row(e(x.name),x.premium?'В базе премии':'Разовое начисление',RUB(x.amount))).join('')+row('Начислено без премии','',RUB(v.gross))+row('На руки без премии','Оценка',RUB(v.net))+row('Аванс',v.advanceKnown?'Оценка':'Уточните часы первой половины месяца',RUB(v.advance))+row('Премия за этот месяц','Начисление до удержаний',RUB(v.premium))+row('Премия на руки','Выплата в выбранном месяце',RUB(v.netPremium)))+(v.known?'':small('Календарь предварительный.'));
  };el.querySelector('[name=payroll-month]').onchange=draw;draw();
 });
}
function payrollHours(){
 const p=payrollConfig();if(!p.salary)return payrollForm();
 const names=['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'];
 form('Рабочие часы',check('cycle','Сменный график по циклу',!!p.cycle)+field('Первый рабочий день цикла',input('cycleStart',p.cycle?.start||today(),'type="date" required'))+field('Рабочих смен подряд',input('cycleOn',p.cycle?.on||2,'type="number" min="1" max="31" required'))+field('Выходных подряд',input('cycleOff',p.cycle?.off||2,'type="number" min="1" max="31" required'))+field('Часов за смену',input('cycleHours',(p.cycle?.minutes||720)/60,'type="number" step="0.01" min="0.01" max="24" required'))+heading('Обычный недельный график (если цикл выключен)')+names.map((n,i)=>field(n+' (часов)',input('w'+i,p.week[i]/60,'type="number" step="0.01" min="0" max="24" required'))).join('')+
 heading('Поправка фактических часов')+small('Фактические часы можно поправить для любого дня. Если есть месячный итог из расчётного листка, его можно указать ниже. Доплаты за ночь и сверхурочные вноси отдельно в разовых начислениях.')+
 field('Дата',input('day','','type="date"'))+field('Отработано часов',input('actual','','type="number" step="0.01" min="0" max="24"'))+
 heading('Поправка нормы или оклада за месяц')+field('Месяц',input('month','','type="month"'))+field('Норма часов',input('norm','','type="number" min="0.01" step="0.01"'))+field('Оклад за месяц, ₽',input('rate','','inputmode="decimal"'))+
 field('Отработано часов за месяц (необязательно)',input('actualMonth','','type="number" min="0" step="0.01"'))+field('Часов за первую половину (необязательно)',input('firstMonth','','type="number" min="0" step="0.01"'))+small('Итог из квитка заменяет расчёт по дням только за выбранный месяц. Без часов первой половины аванс остаётся оценочным.')+
 grouped(Object.entries(p.monthlyTotals||{}).map(([m,t])=>row(e(m),'Всего: '+(t.actual==null?'по дням':e(t.actual/60))+' · аванс: '+(t.first==null?'по дням':e(t.first/60)),'',btn('payroll-remove-month-total','Удалить','smallbtn outline',m))).join(''))+
 grouped(Object.entries(p.hours).slice(-20).map(([k,v])=>row(formatDate(k,true),e(v/60)+' ч.','',btn('payroll-remove-hour','Удалить','smallbtn outline',k))).join('')),
 d=>edit(s=>{const q={...p,week:names.map((_,i)=>Math.round(+d['w'+i]*60)),hours:{...p.hours},norms:{...p.norms},rates:{...p.rates}};if(d.cycle)q.cycle={start:d.cycleStart,on:+d.cycleOn,off:+d.cycleOff,minutes:Math.round(+d.cycleHours*60)};else delete q.cycle;if(d.day&&d.actual!=='')q.hours[d.day]=Math.round(+d.actual*60);if(d.month&&d.norm!=='')q.norms[d.month]=Math.round(+d.norm*60);if(d.month&&d.rate!=='')q.rates[d.month]=amt(d.rate,true);if(d.actualMonth!==''||d.firstMonth!==''){if(!d.month)throw Error('Выбери месяц для фактических часов');const totals={...(p.monthlyTotals||{})},v={...totals[d.month]};if(d.actualMonth!=='')v.actual=Math.round(+d.actualMonth*60);if(d.firstMonth!=='')v.first=Math.round(+d.firstMonth*60);totals[d.month]=v;q.monthlyTotals=totals;}s.settings.payroll=q},'График сохранён'));
}
function payrollExtras(){
 const p=payrollConfig();if(!p.salary)return payrollForm();
 const rows=(p.monthlyExtras||[]).slice().sort((a,b)=>b.month.localeCompare(a.month)).map(x=>row(e(x.name),e(x.month)+(x.premium?' · входит в базу премии':''),RUB(x.amount),btn('payroll-extra','Изменить','smallbtn outline',x.id))).join('');
 sheet('Разовые начисления',small('Укажи начисление до удержаний за тот месяц, когда оно заработано. Оно попадёт в ожидаемый окончательный расчёт, но не увеличит безопасный лимит до получения. Не добавляй повторно сумму, уже включённую в обычные надбавки.')+(rows?grouped(rows):empty('Разовых начислений нет.'))+btn('payroll-extra','Добавить начисление','primary full'));
}
function payrollExtra(id){
 const p=payrollConfig(),x=(p.monthlyExtras||[]).find(v=>v.id===id);
 form(x?'Изменить начисление':'Добавить разовое начисление',field('Месяц начисления',input('month',x?.month||today().slice(0,7),'type="month" required'))+field('Название',input('name',x?.name||'','maxlength="80" required'))+field('Сумма до удержаний, ₽',input('amount',raw(x?.amount||0),'inputmode="decimal" required'))+check('premium','Учитывать это начисление в базе ежемесячной премии',!!x?.premium),d=>edit(s=>{s.settings.payroll={...p,monthlyExtras:[...(p.monthlyExtras||[]).filter(v=>v.id!==id),{id:id||B.uid(),month:d.month,name:val(d.name,'Название'),amount:amt(d.amount,true),premium:!!d.premium}]}},'Начисление сохранено'),{other:x?btn('payroll-remove-extra','Удалить','danger',x.id):''});
}
function payrollTaxReserve(){
 const p=payrollConfig();if(!p.salary)return payrollForm();
 const rows=Object.entries(p.taxReserve||{}).sort().map(([year,base])=>{const t=P.russianTax(base);return row(e(year),RUB(base)+' · налог '+RUB(t.tax),e(t.rate/100)+'%',btn('payroll-remove-tax-reserve','Удалить','smallbtn outline',year))}).join('');
 form('Резерв НДФЛ',field('Год фактической выплаты',input('year',today().slice(0,4),'type="number" min="2025" max="2099" required'))+field('Ожидаемая налогооблагаемая сумма за весь год, ₽',input('base','','inputmode="decimal" required'))+small('Для обычных доходов налоговых резидентов РФ по шкале с 2025 года. Повышенная ставка применяется только к превышению порога. В безопасном лимите используем максимальную ставку этого диапазона; это консервативный резерв, не расчёт удержания бухгалтерией. Ожидаемые выплаты продолжают использовать ставку из общих настроек. При изменении закона уточни правила. Для особых ставок используй общие настройки.')+(rows?grouped(rows):empty('Резерв не настроен.')),
 d=>edit(s=>{s.settings.payroll={...p,taxReserve:{...p.taxReserve,[d.year]:nonnegative(d.base)}}},'Резерв НДФЛ сохранён'));
}
function payrollVacationHistory(){
 const p=payrollConfig();if(!p.salary)return payrollForm();
 const rows=Object.entries(p.vacationHistory||{}).sort(([a],[b])=>b.localeCompare(a)).map(([m,v])=>row(monthName(m),'Исключено '+v.excluded+' календ. дн.',RUB(v.gross),btn('payroll-vacation-month','Изменить','smallbtn outline',m))).join('');
 sheet('Средний заработок для отпуска',small('Для каждого будущего отпуска берутся 12 календарных месяцев перед месяцем его начала. Вноси только начисления, учитываемые при расчёте среднего (без отпускных, больничных, матпомощи и других исключаемых сумм). Если записи неполные, используется ручное среднее из настроек отпуска. Неизвестные месяцы не заменяются нулём.')+grouped(p.leaves.map(l=>{const v=P.vacationAverage(p,l.from,1);return row(formatDate(l.from,true),v.complete?'Заполнены 12 месяцев':'Не заполнено '+v.missing.length+' мес.',RUB(v.average)+(v.complete?' / день':' · ручное'))}).join(''))+(rows?grouped(rows):empty('История начислений пока пуста.'))+btn('payroll-vacation-month','Добавить месяц','primary full')+btn('payroll-leave-settings','Настройки среднего','outline full'));
}
function payrollVacationMonth(id){
 const p=payrollConfig(),v=(p.vacationHistory||{})[id];
 form(v?'Изменить месяц':'Добавить месяц для отпускных',field('Месяц',input('month',id||P.shift(today().slice(0,7),-1),'type="month" required'))+field('Учтённый заработок до удержаний, ₽',input('gross',v?raw(v.gross):'','inputmode="decimal" required'))+field('Календарные дни вне расчёта',input('excluded',v?.excluded||0,'type="number" min="0" max="31" required'))+small('В полном месяце исключённых дней 0. Для неполного месяца указываются календарные дни исключаемого периода, не рабочие.'),d=>edit(s=>{const h={...p.vacationHistory};if(id&&id!==d.month)delete h[id];h[d.month]={gross:nonnegative(d.gross),excluded:+d.excluded};s.settings.payroll={...p,vacationHistory:h}},'Месяц сохранён'),{other:v?btn('payroll-remove-vacation-month','Удалить','danger',id):''});
}
function payrollLeaveSettings(){
 const p=payrollConfig();if(!p.salary)return payrollForm();
 form('Отпускные и матпомощь',field('Основных дней отпуска',input('vacationDays',p.vacationDays,'type="number" min="0" max="366" required'))+field('Дополнительных дней',input('extraDays',p.extraDays,'type="number" min="0" max="366" required'))+check('vacationAuto','Рассчитывать средний заработок по введённым 12 месяцам',p.vacationAuto)+field('Средний дневной заработок вручную, ₽ (резервный вариант)',input('dailyVacation',raw(p.dailyVacation),'inputmode="decimal" required'))+field('Материальная помощь, % оклада',percentInput('aidPercent',p.aidPercent))+check('aidIncluded','Удерживать другие взносы с матпомощи',p.aidIncluded),
 d=>edit(s=>{s.settings.payroll={...p,vacationDays:+d.vacationDays,extraDays:+d.extraDays,vacationAuto:!!d.vacationAuto,dailyVacation:nonnegative(d.dailyVacation),aidPercent:pctVal(d.aidPercent),aidIncluded:!!d.aidIncluded}},'Настройки отпуска сохранены'),{description:'При неполной истории используется введённое вручную среднее; если оно неизвестно, отпускные не будут выдумываться. Налоговая оценка настраивается в зарплате.'});
}
function payrollLeaves(){
 const p=payrollConfig();if(!p.salary)return payrollForm();const cal={...P.bundled,...state.settings.payrollCalendar};
 sheet('Периоды отпуска',grouped(p.leaves.map(l=>{const q=P.vacationQuote(p,l);return row(formatDate(l.from,true)+' – '+formatDate(l.to,true),'Выплата '+formatDate(l.pay,true)+(l.aid?' · матпомощь':'')+' · '+q.days+' дн.'+(p.vacationAuto&&!q.complete?' · неполная история':'')+(l.pay>P.vacationPayDate(l.from,cal)?' · уточни срок выплаты':''),RUB(q.gross),btn('payroll-leave','Изменить','smallbtn outline',l.id))}).join(''))+btn('payroll-leave','Добавить часть отпуска','primary full'));
}
function payrollLeave(id){
 const p=payrollConfig(),l=p.leaves.find(x=>x.id===id),cal={...P.bundled,...state.settings.payrollCalendar};
 form(l?'Изменить отпуск':'Добавить отпуск',field('Начало',input('from',l?.from||today(),'type="date" required'))+field('Последний день',input('to',l?.to||today(),'type="date" required'))+field('Дата выплаты отпускных',input('pay',l?.pay||P.vacationPayDate(today(),cal),'type="date" required'))+check('aid','Получить материальную помощь с этой частью',l?.aid)+field('Дата матпомощи (если отличается от отпускных)',input('aidPay',l?.aidPay||'','type="date"')),
 d=>edit(s=>{s.settings.payroll={...p,leaves:[...p.leaves.filter(x=>x.id!==id),{id:id||B.uid(),from:d.from,to:d.to,pay:d.pay,aid:!!d.aid,aidPay:d.aidPay||d.pay}]}},'Отпуск сохранён'),{description:'Дата выплаты предлагается за 3 календарных дня до начала, с переносом на предыдущий рабочий день. Если работодатель платит раньше или дата уже известна, укажи её вручную.',other:l?btn('payroll-delete-leave','Удалить','danger',id):''});
 if(!l){const f=$('#modal form'),from=f.querySelector('[name=from]'),pay=f.querySelector('[name=pay]');let manual=false;pay.addEventListener('input',()=>{manual=true});from.addEventListener('change',()=>{if(from.value&&!manual)pay.value=P.vacationPayDate(from.value,cal)});}
}
function payrollDates(){
 const p=payrollConfig();if(!p.salary)return payrollForm();
 form('Особые даты выплат',field('Вид выплаты',select('kind',[['s','Зарплата и премия'],['a','Аванс']],'s'))+field('Месяц по обычному графику',input('period',today().slice(0,7),'type="month" required'))+field('Новая дата перечисления',input('actual',today(),'type="date" required'))+
 grouped(Object.entries(p.payDates||{}).sort().map(([k,v])=>row((k[0]==='a'?'Аванс':'Зарплата')+' · '+monthName(k.slice(2)),formatDate(v,true),'',btn('payroll-remove-date','Удалить','smallbtn outline',k))).join('')),
 d=>edit(s=>{if(d.actual<today())throw Error('Если деньги уже поступили раньше, подтверди обычный план фактической датой в календаре.');s.settings.payroll={...p,payDates:{...p.payDates,[d.kind+':'+d.period]:d.actual}}},'Дата выплаты изменена'),{description:'Выбери месяц, когда по обычному графику ожидается выплата. Досрочная зарплата не становится новой операцией за другой месяц. Подтверди её один раз после получения.'});
}
function payrollAdvance(){
 const p=payrollConfig();if(!p.salary)return payrollForm();
 form('Уже полученный аванс',field('Месяц начисления',input('month',today().slice(0,7),'type="month" required'))+field('Получено на руки, ₽',input('amount','','inputmode="decimal" required'))+
 grouped(Object.entries(p.actualAdvance).map(([k,v])=>row(monthName(k),'Учтено при расчёте зарплаты',RUB(v),btn('payroll-remove-advance','Удалить','smallbtn outline',k))).join('')),
 d=>edit(s=>{s.settings.payroll={...p,actualAdvance:{...p.actualAdvance,[d.month]:nonnegative(d.amount)}}},'Аванс учтён'),{description:'Не создаёт операцию и не изменяет баланс: внеси фактическое поступление в операции, если его там ещё нет. Если аванс уже подтверждён в календаре, фактическая сумма используется автоматически.'});
}

function settings(){
 let lock=false;try{lock=!!proto?.pinStatus?.()}catch{}
 const current=state.settings.theme||'system';
 let out=accountsCard()+card('Расчёт бюджета',grouped(row('Неприкосновенный остаток','Не расходуется в прогнозе','<b>'+RUB(state.settings.buffer)+'</b>',btn('buffer','Изменить','smallbtn outline')))+heading('Запас на задержку доходов')+delayOptions(state.settings.delayGuard)+small('0 дней: по графику доходов. При 3 или 7 днях лимит включает запас. Дневной лимит проверяется на 90 дней. Резерв платежей и подушка защищены в любом режиме, если план позволяет.'));
 out+=payrollCard();
 out+=card('Категории',grouped(row('Категории доходов и расходов','Отдельные списки, можно добавлять и менять','',btn('categories','Открыть','smallbtn outline'))));
 out+=card('Уведомления',empty('Для правила выбери, за сколько дней напоминать. Уведомления приходят на этот телефон.'),btn('notification','Разрешить','smallbtn outline'));
 out+=card('Оформление','<div class="chips">'+[['system','Как на телефоне'],['light','Светлое'],['dark','Тёмное']].map(([k,v])=>chip('theme',v,k,current===k)).join('')+'</div>');
 out+=card('Защита',grouped(row('Блокировка по PIN',lock?'Включена':'Выключена','',btn('pin','Настроить','smallbtn outline')))+small('PIN ограничивает открытие приложения. Для пароля на файл выбери защищённую резервную копию.'));
 out+=card('Резервная копия и импорт','<div class="g2">'+btn('export-json','Сохранить JSON','','','')+btn('import-json','Восстановить JSON','outline')+btn('export-fbk','Защищённая копия','outline')+btn('import-fbk','Открыть защищённую','outline')+btn('export-csv','Экспорт CSV')+btn('import-csv','Импорт CSV','outline')+'</div><p class="empty">JSON и защищённая копия сохраняют все данные. Защищённый файл открывается только с его паролем; восстановить забытый пароль нельзя. CSV переносит операции.</p>');
 out+=rulesCard()+goalsCard()+loansCard()+card('О приложении',empty('Версия 1.3.0-beta.2 (отдельная тестовая установка). Учёт без аккаунта и рекламы. Интернет используется только для обновления производственного календаря, если включено. Расчёт основан на внесённых данных, а не на остатках из банка.')+btn('wizard','Мастер настройки','outline full')+(state.accounts.some(a=>a.id.startsWith('demo-'))?btn('clear-demo','Удалить демоданные','danger full'):''));
 return out;
}
function accountForm(a){
 if(a){
  const current=B.calc(state,today()).balances[a.id];
  form('Изменить счёт',
   field('Название',input('name',a.name,'required maxlength="100"'))+
   '<section class="note"><b>Сейчас по данным приложения</b>'+RUB(current)+(B.lastCheckedDate(state,a.id)?small('Последняя сверка: '+formatDate(B.lastCheckedDate(state,a.id),true)):small('Последняя сверка не отмечена'))+(a.needsReview?small('После исправления старых данных требуется повторная сверка.'):'' )+'</section>'+
   field('Фактический остаток сейчас, ₽',input('balance',raw(current),'inputmode="decimal" required'))+
   check('spendable','Включать в доступные деньги',a.spendable!==false)+
   btn('adjustment-history','История сверок','outline full',a.id)+
   btn('opening-balance','Начальный остаток (дополнительно)','outline full',a.id),
   d=>{
    const name=val(d.name,'Название'),spendable=!!d.spendable,target=amt(d.balance);
    const onlySettings=(name!==a.name||spendable!==a.spendable)&&target===current;
    return edit(s=>{
     const account=find(s.accounts,a.id);account.name=name;account.spendable=spendable;
     if(!onlySettings)B.reconcile(s,a.id,target,today());
    },onlySettings?'Настройки счёта сохранены, новой сверки нет':'Счёт сохранён, остаток сверён',true);
   },
   {description:'Введи текущий остаток из банка. Разница сохранится отдельной корректировкой. Если меняешь только название или участие счёта, новая сверка не отмечается.',saveLabel:'Сверить остаток',other:btn('delete-account','Удалить','danger',a.id)});
  return;
 }
 form('Добавить счёт',
 field('Название',input('name','','required maxlength="100" placeholder="Например, основная карта"'))+
 '<div class="g2">'+field('Остаток на начало',input('opening','0','inputmode="decimal" required'))+field('Дата остатка',input('asOf',today(),'type="date" required'))+'</div>'+
 check('spendable','Включать в доступные деньги',true),
 d=>edit(s=>{
  if(d.asOf>today())throw Error('Дата начального остатка не должна быть в будущем');
  s.accounts.push({id:B.uid(),name:val(d.name,'Название'),opening:amt(d.opening),asOf:d.asOf,spendable:!!d.spendable});
 },'Счёт сохранён',true),{description:'Начальный остаток — сумма до записанных операций выбранной даты. При последующей сверке используй фактический остаток.'});
}
function openingBalanceForm(a){
 if(!a)return;
 form('Начальный остаток (дополнительно)',
 '<div class="g2">'+field('Остаток на начало',input('opening',raw(a.opening),'inputmode="decimal" required'))+field('Дата остатка',input('asOf',a.asOf,'type="date" required'))+'</div>',
 d=>edit(s=>{
  if(d.asOf>today())throw Error('Дата начального остатка не должна быть в будущем');
  const account=find(s.accounts,a.id);account.opening=amt(d.opening);account.asOf=d.asOf;delete account.checkedOn;account.needsReview=true;
 },'Начальный остаток изменён',true),{description:'Исправляй только исходную сумму до операций. Если нужно сравнять баланс с банком, используй «Сверить остаток» в карточке счёта.'});
}
function adjustmentHistory(a){
 if(!a)return;
 const corrections=(state.adjustments||[]).filter(x=>x.account===a.id).slice().reverse();
 const dates=new Set(a.zeroChecks||[]);
 if(a.checkedOn&&!corrections.some(x=>x.date===a.checkedOn&&x.reason!=='historyEdit'))dates.add(a.checkedOn);
 const list=[...Array.from(dates,date=>({date,amount:0,verified:true})),...corrections].sort((x,y)=>y.date.localeCompare(x.date));
 sheet('История сверок · '+a.name,'<p class="sheet-description">Сверка подтверждает остаток, даже если разница 0 ₽. Корректировки не считаются доходами или расходами.</p>'+
 (list.length?grouped(list.map(x=>row(x.verified?'Остаток подтверждён':x.reason==='historyEdit'?'Сохранение сверенного остатка':'Корректировка',formatDate(x.date,true)+(x.date<a.asOf?' · До начального остатка':''),'<b class="nums">'+(x.amount>0?'+':'')+RUB(x.amount)+'</b>',x.verified?'':btn('remove-adjustment','Удалить','smallbtn outline',x.id))).join('')):empty('Сверок пока не было.'))+
 btn('account','Назад к счёту','outline full',a.id));
}
function txForm(kind='expense',t=null,d0=today(),initialAccount=null){
 if(!mustAccount())return;
 if(kind==='transfer'&&state.accounts.length<2){toast('Для перевода нужны два собственных счёта');return}
 if(d0>today()&&!t)d0=today();
 const title=t?'Изменить операцию':kindName[kind]||'Операция';
 const body=field('Сумма, ₽',input('amount',t?raw(t.amount):'','inputmode="decimal" class="amount" required placeholder="0,00"'))+
 '<div class="g2">'+field(kind==='transfer'?'Со счёта':kind==='income'?'Куда поступили деньги':'Счёт списания',t?.occurrence?e(accName(t.account)):select('account',accounts(),t?.account||initialAccount||state.accounts[0].id))+field('Дата',input('date',t?.date||d0,'type="date" max="'+today()+'" required'))+'</div>'+
 (kind==='transfer'?field('На счёт',t?.occurrence?e(accName(t.to)):select('to',accounts(),t?.to||state.accounts[1].id)):field(kind==='income'?'Категория дохода':'Категория расхода',select('category',catOpts(kind),categoryDefault(t,kind==='income'?'Зарплата':'Продукты',kind))))+
 field('Комментарий',input('note',t?.note||'','maxlength="300" placeholder="Необязательно"'))+
 '<div id="same-day-check-note" class="empty" hidden>Сегодня счёт уже сверяли. Новую операцию запиши как обычно. Если она уже была в сверенном остатке, отметь это ниже.</div>'+
 check('historical',kind==='transfer'?'Перевод уже учтён на обоих счетах (балансы не менять)':'Уже учтено в начальном остатке или сверке (баланс не менять)',t?.historical)+
 field('Если сумма пересекается со сверкой',select('reconcileHandling',[['','Выбери при необходимости'],['preserve','Сохранить сверенные остатки'],['change','Изменить остаток — операция не была учтена']],'') );
 form(title,body,(d,f)=>edit(s=>{
   const a=find(s.accounts,d.account||t?.account);
   if(d.date>today())throw Error('Для будущей даты создай план в календаре');
   if(t?.occurrence&&t.kind!==kind)throw Error('Тип связанной операции изменить нельзя');
   if(kind==='transfer'&&(d.to||t?.to)===a.id)throw Error('Выбери два разных счёта');
   const rec={id:t?.id||B.uid(),date:d.date,kind,account:a.id,amount:amt(d.amount,true),category:d.category||'',note:d.note||'',historical:!!d.historical||d.date<a.asOf&&(kind!=='transfer'||d.date<find(s.accounts,d.to||t?.to).asOf)};
   if(kind==='transfer')rec.to=d.to||t?.to;
   if(t?.sourceId)rec.sourceId=t.sourceId;
   if(t?.purpose){rec.purpose=t.purpose;rec.name=t.name;}
   if(t?.occurrence){rec.occurrence=t.occurrence;rec.name=t.name;}
   const handling=!t&&d.date===today()&&!rec.historical?(d.reconcileHandling==='preserve'?'preserve':'new'):d.reconcileHandling||'';
   if(handling!=='new'&&B.transactionAnchors(s,t,rec).length)f.elements.namedItem('reconcileHandling').closest('label').hidden=false;
   B.changeTransaction(s,rec,t?.id||null,handling);
 },t?'Операция изменена':'Операция добавлена',true),{description:t?.occurrence?'Операция связана с планом и учитывается один раз.':'',other:t?btn('delete-tx','Удалить','danger',t.id)+(t.occurrence?btn('unlink-tx','Отвязать от плана','outline',t.id):''):'',autoFocus:!t});
 const tf=$('#modal form');const h=tf.elements.namedItem('reconcileHandling'),notice=tf.querySelector('#same-day-check-note');
 const update=()=>{
  const date=tf.elements.namedItem('date').value,account=tf.elements.namedItem('account')?.value||t?.account,to=tf.elements.namedItem('to')?.value||t?.to;
  const included=tf.elements.namedItem('historical').checked;
  const overlap=B.reconciliationOverlap(state,{date,account,to,kind});
  notice.hidden=!!t||date!==today()||!overlap.length;
  const optionalTransfer=!t&&kind==='transfer'&&date===today()&&!included&&overlap.length===1;
  h.closest('label').hidden=!optionalTransfer&&!(t&&B.reconciliationOverlap(state,t).length);
  h.options[0].textContent=optionalTransfer?'Новый перевод — изменить оба счёта':'Выбери при необходимости';
  h.options[1].textContent=optionalTransfer?'Уже учтён на сверенном счёте — изменить другой':'Сохранить сверенные остатки';
  h.options[2].hidden=optionalTransfer;
 };
 for(const name of ['date','account','to','historical'])tf.elements.namedItem(name)?.addEventListener('change',()=>{h.value='';update();});
 update();
}
function ruleForm(initialKind='expense',r,preset=null){
 if(!mustAccount())return;
 const initial=r?.kind||initialKind;
 form(r?'Изменить правило':'Новая запланированная операция',
 field('Название',input('name',r?.name||preset?.name||'','required maxlength="100" placeholder="Ипотека, зарплата, связь…"'))+
 '<div class="g2">'+field('Тип',select('kind',[['expense','Расход'],['income','Доход']],initial))+field('Сумма, ₽',input('amount',r?raw(r.amount):preset?.amount?raw(preset.amount):'','inputmode="decimal" required placeholder="0,00"'))+'</div>'+
 '<div class="g2">'+field('Счёт',select('account',accounts(),r?.account||preset?.account||state.accounts[0].id))+field('Категория',select('category',catOpts(initial),categoryDefault(r,initial==='income'?'Зарплата':'Прочее',initial)))+'</div>'+
 '<div class="g2">'+field('Первая дата',input('start',r?.start||preset?.start||selected,'type="date" required'))+field('Повтор',select('frequency',[['once','Разово'],['daily','Ежедневно'],['weekly','Еженедельно'],['monthly','Ежемесячно'],['yearly','Ежегодно'],['custom','Пользовательский'] ],r?.frequency||preset?.frequency||'monthly'))+'</div>'+
 field('Минимум дохода для расчёта, ₽ (необязательно)',input('minimum',r?.minimum!=null?raw(r.minimum):'','inputmode="decimal" placeholder="Пусто — вся сумма; 0 — до получения не учитывать"'))+
 field('Перевод на свой счёт (не расход)',select('to',[['','Нет — обычная операция'],...state.accounts.map(a=>[a.id,a.name])],r?.to||preset?.to||''))+small('Запланированный перевод сначала проверяется на исходном счёте. Между счетами бюджета общая сумма не меняется. На счёт вне расчёта — защищает взнос в накопления. Подтверждение создаёт перевод, не расход.')+
 field('Порядок перевода в тот же день (необязательно)',input('transferOrder',r?.transferOrder||'','type="number" min="1" max="999" step="1" placeholder="По порядку добавления"'))+
 '<div class="g2">'+field('Шаг (в днях, неделях, месяцах или годах)',input('interval',r?.interval||1,'type="number" min="1" max="366" step="1" required'))+field('Если выходной',select('weekend',[['none','Не переносить'],['prev','На пятницу'],['next','На понедельник']],r?.weekend||'none'))+'</div>'+
 field('Последняя дата по графику (необязательно)',input('end',r?.end||'','type="date"'))+small('После этой даты новых повторов не будет; перенос с выходного применяется к исходной дате.')+
 field('Напоминание',select('remind',[['0','Нет'],['1','За 1 день'],['2','За 2 дня'],['3','За 3 дня'],['7','За неделю'],['14','За две недели'],['30','За 30 дней']],r?.remind||0))+
 field('Комментарий',input('note',r?.note||'','maxlength="300" placeholder="Необязательно"'))+
 check('salary','Это зарплата (не аванс)',r?.salary)+check('enabled','Учитывать в прогнозе',r?.enabled!==false),
 d=>edit(s=>{
  const obj={id:r?.id||B.uid(),name:val(d.name,'Название'),kind:d.kind,amount:amt(d.amount,true),...(d.kind==='income'&&String(d.minimum??'').trim()?{minimum:nonnegative(d.minimum)}:{}),account:d.account,...(d.to?{to:d.to,...(d.transferOrder?{transferOrder:Number(d.transferOrder)}:{})}:{}),category:d.category,note:d.note||'',start:d.start,...(d.end?{end:d.end}:{}),frequency:d.frequency,interval:Number(d.interval),weekend:d.weekend,salary:d.kind==='income'&&!!d.salary,remind:Number(d.remind),enabled:!!d.enabled};
  if(r&&s.tx.some(t=>t.occurrence?.slice(0,-11)===r.id)&&(obj.kind!==r.kind||!!obj.to!==!!r.to))throw Error('Для правила с подтверждёнными операциями нельзя менять тип. Создай новое правило, старое останови.');
  if(r)s.rules=s.rules.map(x=>x.id===r.id?obj:x);else s.rules.push(obj);
 },'План сохранён',true),{description:'План меняет прогноз. Минимум дохода — сумма, на которую рассчитываешь; пустое поле означает весь ожидаемый доход, 0 — только после фактического получения. Переводы одного дня выполняются по указанному порядку. При изменении расписания старые исключения, даты которых больше не повторяются, не действуют.',other:r?btn('delete-rule','Удалить','danger',r.id):''});
 const rf=$('#modal form');const updateRule=()=>{const inc=rf.elements.namedItem('kind').value==='income';rf.elements.namedItem('minimum').closest('label').hidden=!inc;rf.elements.namedItem('transferOrder').closest('label').hidden=!rf.elements.namedItem('to').value;};rf.elements.namedItem('kind').addEventListener('change',updateRule);rf.elements.namedItem('to').addEventListener('change',updateRule);updateRule();
}
function resolveOcc(id){
 const t=state.tx.find(x=>x.occurrence===id);
 return {t,o:B.findOccurrence(state,id)};
}
function occSheet(id){
 const {t,o}=resolveOcc(id);
 if(t){txForm(t.kind,t);return}
 if(!o){toast('Запись уже недоступна');return}
 const closed=['paid','received','skipped'].includes(o.status);
 const subtitle=e(statusText(o))+' · '+formatDate(o.date,true)+' · '+RUB(o.amount)+' · '+e(accName(o.account));
 const details='<p class="sheet-description">'+subtitle+(o.note?'<br>'+e(o.note):'')+'</p>';
 sheet(o.name,details+'<div class="action-row">'+
 (closed?btn('restore-occ','Вернуть в план','outline',id):btn('confirm-occ',o.to?'Подтвердить перевод':o.kind==='income'?'Подтвердить доход':'Подтвердить оплату','primary',id)+btn('edit-occ','Изменить этот платёж','outline',id)+(existingFor(o).length?btn('link-occ','Выбрать записанную операцию','outline',id):'')+btn('skip-occ','Пропустить','outline',id))+'</div>');
}
function existingFor(o){return B.candidates(state,o)}
function linkOcc(id){const {o}=resolveOcc(id);if(!o)return;const list=existingFor(o);if(!list.length){toast('Подходящих операций нет');return}
 const options=[['','Выбери запись'],...list.map(t=>[t.id,t.date+' · '+B.money(t.amount)+' · '+(t.name||t.note||t.category||'Операция')+(t.occurrence?' · план '+(B.findOccurrence(state,t.occurrence)?.date||t.occurrence.slice(-10)):'')])];
 form('Выбрать записанную операцию',field('Запись',select('txid',options,'')),d=>{
  const t=list.find(t=>t.id===d.txid);if(!t)throw Error('Сначала выбери операцию');
  if(t.occurrence){
   const old=B.findOccurrence(state,t.occurrence)?.date||t.occurrence.slice(-10);
   // The old bill reopens; the bank transaction and balance stay unchanged.
   setTimeout(()=>confirmDialog('Перенести привязку?', 'Запись будет относиться к платежу на '+o.date+'. Платёж на '+old+' снова будет ожидать оплаты. Нового списания не будет.',()=>edit(s=>B.link(s,o,t.id,true),'Привязка исправлена, баланс не изменился',true),'Перенести'),0);
  }else edit(s=>B.link(s,o,t.id),'Платёж привязан, баланс не изменился',true)
 },{description:'Платёж по плану: '+o.name+' на '+o.date+'. Если запись связана с другим месяцем этой серии, привязку можно перенести.',saveLabel:'Связать'});
}
function confirmOcc(id,history=false){
 const {o}=resolveOcc(id);if(!o){toast('Запись недоступна');return}
 const chosen=history&&o.date<=today()?o.date:today(), list=existingFor(o);
 const match=(d,n)=>list.some(t=>t.amount===n&&Math.abs(B.diff(t.date,d))<=3);
 const marked=history||state.accounts.some(a=>a.id===o.account&&chosen<a.asOf)&&(!o.to||state.accounts.some(a=>a.id===o.to&&chosen<a.asOf));
 form(o.name+' · '+(o.to?'перевод':o.kind==='income'?'поступление':'оплата'),
 '<div class="g2">'+field('Фактическая сумма, ₽',input('amount',raw(o.amount),'inputmode="decimal" required'))+field('Фактическая дата',input('date',chosen,'type="date" max="'+today()+'" required'))+'</div>'+
 (list.length?btn('link-occ','Уже записано? Выбрать операцию','outline full',id):'')+
 check('historical','Уже учтено в начальном остатке или сверке',marked)+
 check('allow-reconcile','Нет, эта операция ещё не учтена в сверке; изменить баланс',false)+
 check('allow-match','Это отдельная операция, не запись из списка',false)+
 check('allow-date','Подтверждаю дату: закрываю именно платёж на '+o.date,false),
 (d,f)=>{const n=amt(d.amount,true);
  // The form's names are hyphenated; FormData retains those exact keys.
  const duplicate=match(d.date,n),far=Math.abs(B.diff(o.date,d.date))>14;
  const duplicateInput=f.elements.namedItem('allow-match'),dateInput=f.elements.namedItem('allow-date');
  const reconcileInput=f.elements.namedItem('allow-reconcile'),hasReconcile=B.reconciliationOverlap(state,{account:o.account,to:o.to,kind:o.to?'transfer':o.kind,date:d.date}).length>0;
  reconcileInput.closest('label').hidden=!hasReconcile||!!d.historical;
  duplicateInput.closest('label').hidden=!duplicate;dateInput.closest('label').hidden=!far;
  if(duplicate&&!d['allow-match'])throw Error('Похожая запись уже есть. Выбери её, чтобы не учитывать деньги дважды.');
  if(far&&!d['allow-date'])throw Error('Фактическая дата отличается от плана больше чем на две недели.');
  edit(s=>B.confirm(s,o,d.date,n,!!d.historical,!!d['allow-reconcile']),o.to?'Перевод подтверждён':o.kind==='expense'?'Платёж отмечен оплаченным':'Поступление подтверждено',true)
 },
 {description:'Платёж по плану: '+o.date+' · '+accName(o.account)+(o.to?' → '+accName(o.to)+'. При сверке отметь «уже учтено» только если сумма отражена на обоих счетах':'')+'. Закроется только эта дата; остальные платежи серии не изменятся.',saveLabel:o.to?'Подтвердить перевод':o.kind==='income'?'Подтвердить поступление':'Подтвердить оплату'});
 const f=$('#modal form');
 const overrides=['allow-match','allow-date','allow-reconcile'].map(name=>f.elements.namedItem(name));
 for(const toggle of overrides)toggle.closest('label').hidden=true;
 f.elements.namedItem('historical').addEventListener('change',()=>{const t=f.elements.namedItem('allow-reconcile');t.checked=false;t.closest('label').hidden=true;});
 for(const name of ['amount','date'])f.elements.namedItem(name).addEventListener('input',()=>{
  for(const toggle of overrides){toggle.checked=false;toggle.closest('label').hidden=true;}
  f.querySelector('.error').textContent='';
 });
}
function adjustOcc(id){
 const {o}=resolveOcc(id);if(!o){toast('Запись недоступна');return}
 form('Перенести или изменить платёж','<div class="g2">'+field('Новая дата',input('date',o.date,'type="date" required'))+field('Новая сумма, ₽',input('amount',raw(o.amount),'inputmode="decimal" required'))+'</div>'+(o.kind==='income'?field('Минимум этого поступления для расчёта, ₽',input('minimum',o.minimum!=null?raw(o.minimum):'','inputmode="decimal" placeholder="Пусто — как в правиле"')):''),
 d=>edit(s=>{s.overrides[id]={...s.overrides[id],date:d.date,amount:amt(d.amount,true)};if(o.kind==='income'){if(String(d.minimum??'').trim())s.overrides[id].minimum=nonnegative(d.minimum);else delete s.overrides[id].minimum;}},'Изменён только этот платёж',true),
 {description:'Остальные платежи серии останутся прежними.'});
}
function goalForm(g){
 form(g?'Изменить цель':'Новая цель',
 field('На что копим',input('name',g?.name||'','required maxlength="100"'))+
 '<div class="g2">'+field('Цель, ₽',input('target',g?raw(g.target):'','inputmode="decimal" required'))+field('Накоплено, ₽',input('saved',g?raw(g.saved):'0','inputmode="decimal"'))+'</div>'+
 field('Взнос в месяц, ₽',input('monthly',g?raw(g.monthly):'0','inputmode="decimal"'))+
 field('Дата достижения (необязательно)',input('deadline',g?.deadline||'','type="date"'))+
 field('Защищённый счёт',select('reserveAccount',[['','Нет — информационная цель'],...state.accounts.filter(a=>!a.spendable&&!state.goals.some(x=>x.id!==g?.id&&x.reserveAccount===a.id)).map(a=>[a.id,a.name])],g?.reserveAccount||''))+small('Если выбран счёт, накопленная сумма берётся из его фактического остатка. Деньги уже исключены из дневного лимита; повторно не вычитаются.'),
 d=>edit(s=>{const x={id:g?.id||B.uid(),name:val(d.name,'На что копим'),target:amt(d.target,true),saved:nonnegative(d.saved),monthly:nonnegative(d.monthly),...(d.deadline?{deadline:d.deadline}:{}),...(d.reserveAccount?{reserveAccount:d.reserveAccount}:{})};if(g)s.goals=s.goals.map(j=>j.id===g.id?x:j);else s.goals.push(x)},'Цель сохранена',true),
 {description:'Выбери отдельный счёт вне расчёта для защищённой цели или оставь обычный ориентир. Для будущего взноса создай план; факт подтверждается как перевод.',other:g?btn('delete-goal','Удалить','danger',g.id):''});
}
function loanForm(l){
 form(l?'Изменить кредит':'Новый кредит',
 field('Название',input('name',l?.name||'','required maxlength="100"'))+
 '<div class="g2">'+field('Остаток долга, ₽',input('principal',l?raw(l.principal):'','inputmode="decimal" required'))+field('Ставка годовых, %',input('rate',l?.rate||'0','inputmode="decimal" required'))+'</div>'+
 '<div class="g2">'+field('Ежемесячный платёж, ₽',input('payment',l?raw(l.payment):'','inputmode="decimal" required'))+field('Следующий платёж',input('date',l?.date||today(),'type="date" required'))+'</div>'+
 field('Договорная дата закрытия',input('end',l?.end||'','type="date"')),
 d=>edit(s=>{const x={id:l?.id||B.uid(),name:val(d.name,'Название'),principal:nonnegative(d.principal),rate:d.rate,payment:amt(d.payment,true),date:d.date,end:d.end||'',extras:l?.extras||[]};if(l)s.loans=s.loans.map(j=>j.id===l.id?x:j);else s.loans.push(x)},'Кредит сохранён',true),
 {description:'Внеси актуальный остаток. Для резервирования платежей заведи отдельный повторяющийся расход в календаре.',other:l?btn('delete-loan','Удалить','danger',l.id):''});
}
function loanDetail(l){
 if(!l)return;
 const d=today(),v=B.loan(state,l), bills=B.instances(state,d,B.add(d,30),false,d).filter(o=>o.kind==='expense'&&!o.to&&o.amount===l.payment);
 const matches=bills.filter(o=>o.name.trim().toLowerCase()===l.name.trim().toLowerCase());
 const chosen=matches[0]||null, funding=state.accounts.filter(a=>a.spendable&&a.asOf<=d);
 let body='<p class="sheet-description">Введи сумму досрочного взноса, чтобы увидеть, как изменится дневной лимит. Деньги не списываются.</p>';
 body+='<form class="form" id="loan-scenario">'+
 field('Сколько хочешь внести, ₽',input('extra','','inputmode="decimal" autocomplete="off" placeholder="Например, 5 000"'))+
 '<div id="loan-result" aria-live="polite"></div>'+
 '<details '+(!chosen||!funding.length?'open':'')+'><summary>Настройки расчёта</summary>'+
 field('С какого счёта списать',select('account',funding.length?funding.map(a=>[a.id,a.name]):[['','Нет доступных счетов']],chosen?.account||funding[0]?.id))+
 field('Этот кредит в календаре',select('bill',[['','Выбери ближайший платёж'],...bills.map(x=>[x.id,x.name+' · '+x.date.split('-').reverse().join('.')])],chosen?.id||''))+
 (!bills.length?empty('Нет платежа с такой суммой в календаре на ближайшие 30 дней. Добавь его или сверь ежемесячный платёж в карточке кредита.'):'')+
 check('income','Учитывать ожидаемые поступления',true)+'</details></form>';
 body+='<details style="margin-top:16px"><summary>Долг, проценты и история</summary><p class="sheet-description">При фиксированной ставке и неизменном ежемесячном платеже; банковский график может отличаться.</p><div class="metric-grid">'+metric('Остаток долга',RUB(l.principal))+metric('Срок по расчёту',v.months==null?'—':e(v.months)+' мес.')+metric('Без досрочного',formatDate(v.finish,true))+metric('Осталось процентов',v.interest==null?'—':RUB(v.interest))+'</div>';
 body+='<div class="action-row" style="margin:10px 0">'+btn('loan','Изменить','outline',l.id)+btn('loan-extra','Записать досрочное','outline',l.id)+'</div>';
 body+=heading('История досрочных')+(l.extras?.length?grouped(l.extras.map((x,i)=>row(formatDate(x.date),'<b>'+RUB(x.amount)+'</b>'+small(x.txId?'Связано со списанием':'Только запись истории'),'',btn('delete-extra','Удалить','smallbtn outline',l.id+'@'+i))).join('')):empty('Записей пока нет.'))+'</details>';
 sheet(l.name,body,el=>{
  const f=el.querySelector('form'),p=f.querySelector('#loan-result');
  let delay;
  const calculate=()=>{try{
   const data=new FormData(f),extra=nonnegative(data.get('extra')),income=data.has('income');
   const q=B.loanPlan(state,l,extra,0,data.get('account'),data.get('bill'),!income,d);
   p.innerHTML='<div class="metric-grid">'+metric('Лимит сегодня без взноса',RUB(q.before))+metric('Лимит сегодня после взноса',RUB(q.after))+'</div>'+
    (!q.within?'<p class="note danger"><b>После взноса может не хватить на платежи или подушку.</b>'+
      (q.shortfall?' Первый дефицит: '+formatDate(q.shortfall.date)+', '+RUB(q.shortfall.amount)+'.':'')+'</p>':'')+
    '<p class="small">'+(income?'С учётом ожидаемых поступлений.':'Без ожидаемых поступлений.')+' Используется тот же расчёт, что на главной. Проверены платежи и подушка до '+formatDate(q.through,true)+' включительно.</p>'+
    (extra>0&&q.estimate.saving!=null?'<p class="small">Если банк сократит срок при том же платеже: экономия около '+RUB(q.estimate.saving)+', закрытие '+formatDate(q.estimate.finish,true)+'.</p>':'');
  }catch(err){p.textContent=err.message}};
  f.addEventListener('input',()=>{ clearTimeout(delay);p.textContent='';delay=setTimeout(calculate,160); });
  f.addEventListener('change',()=>{ clearTimeout(delay);calculate(); });
  f.addEventListener('submit',ev=>{ev.preventDefault();clearTimeout(delay);calculate();});
  calculate();
 });
}
function loanExtra(l){
 const linked=new Set(state.loans.flatMap(x=>(x.extras||[]).map(e=>e.txId).filter(Boolean)));
 const existing=state.tx.filter(t=>t.kind==='expense'&&!t.occurrence&&!linked.has(t.id)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,100);
 form('Записать досрочное погашение','<div class="g2">'+field('Дата',input('date',today(),'type="date" max="'+today()+'" required'))+field('Сумма, ₽',input('amount','','inputmode="decimal" required'))+'</div>'+
 field('Как учесть списание',select('mode',[['','Выбери способ'],['new','Новое списание со счёта'],['existing','Связать существующий расход'],['history','Только история кредита']],''))
 +field('Счёт нового списания',select('account',accounts(),state.accounts[0]?.id))
 +field('Существующий расход',select('txId',[['','Выбери операцию'],...existing.map(t=>[t.id,formatDate(t.date,true)+' · '+RUB(t.amount)+' · '+accName(t.account)+' · '+(t.name||t.category||'Расход')])],''))
 +check('historical','Новое списание уже включено в остаток',false)
 +check('reconcileAcknowledged','После сверки: это списание ещё не включено в остаток',false)
 +field('Новый остаток долга по банку, ₽ (необязательно)',input('principal','','inputmode="decimal" placeholder="Не менять, если не знаешь"')),
 d=>edit(s=>B.recordLoanExtra(s,l.id,{date:d.date,amount:amt(d.amount,true),mode:d.mode,account:d.account,txId:d.txId,principal:String(d.principal||'').trim()?nonnegative(d.principal):null,historical:!!d.historical,reconcileAcknowledged:!!d.reconcileAcknowledged}),'Досрочное погашение записано',true),
 {description:'Не переводи деньги повторно. Если расход уже записан, свяжи его. Если в приложении ещё нет списания, выбери новое. Остаток долга вводится только по факту из банка.'});
 const f=$('#modal form');const update=()=>{const mode=f.elements.namedItem('mode').value;for(const name of ['account','historical','reconcileAcknowledged'])f.elements.namedItem(name).closest('label').hidden=mode!=='new';f.elements.namedItem('txId').closest('label').hidden=mode!=='existing';};f.elements.namedItem('mode').addEventListener('change',update);update();
}
const wizardTitles=['Счета и остатки','Зарплата и аванс','Обязательные платежи','Что уже оплачено','Повседневные траты','Финансовая подушка','Цели'];
const wizardInfo=[
 'Добавь счета и наличные, которыми пользуешься. Остатки на выбранную дату должны совпадать с фактическими суммами.',
 'Добавь аванс и зарплату двумя отдельными правилами. Пособие и другие доходы тоже можно добавить; разовый доход не будет повторяться.',
 'Запланируй ипотеку, кредиты, связь и другие обязательства. Деньги на них должны быть зарезервированы заранее.',
 'Если сегодняшние остатки уже уменьшились после оплаты, привяжи фактическую операцию к плану и отметь, что она уже включена в остаток.',
 'Обычные покупки не нужно планировать. На обзоре есть кнопка «Расход»: сумма и категория, без лишних полей.',
 'Укажи минимум, который нельзя расходовать. Если по прогнозу баланс опустится ниже него, приложение предупредит.',
 'Добавь накопительную цель и примерный ежемесячный взнос. Цель не изменяет фактические деньги сама по себе.'
];
function wizard(){
 const i=Math.min(step,wizardTitles.length-1);
 let body='<section class="card wizard"><div class="eyebrow">Шаг '+(i+1)+' из '+wizardTitles.length+'</div><div class="bartrack wizard-progress"><span style="width:'+Math.floor((i+1)*100/wizardTitles.length)+'%"></span></div><h2>'+wizardTitles[i]+'</h2><p>'+wizardInfo[i]+'</p><div class="wizard-actions">'+(i>0?btn('wizard-prev','Назад','outline'):'')+btn('wizard-next',i===wizardTitles.length-1?'Открыть Обзор':'Продолжить','primary')+'</div></section>';
 if(i===0){body+=card('Есть бюджет из версии 1.0?',empty('Восстанови JSON. Старое приложение и его записи не изменятся.'),btn('import-json','Перенести данные','smallbtn primary'));body+=accountsCard();}
 if(i===1||i===2)body+=rulesCard(i===1?'income':'expense');
 if(i===3){const date=today(), list=B.instances(state,monthStart(date.slice(0,7)),B.add(date,1),true).filter(o=>o.kind==='expense');body+=card('Платежи этого месяца',list.length?grouped(list.map(o=>row(e(o.name),formatDate(o.date)+' · '+e(statusText(o)),'<b>'+RUB(o.amount)+'</b>', ['paid','received','skipped'].includes(o.status)?btn('occ','Детали','smallbtn outline',o.id):btn('confirm-hist','Уже оплачено','smallbtn outline',o.id))).join('')):empty('За этот месяц нет платежей для подтверждения.'));}
 if(i===4)body+=actionRow();
 if(i===5)body+=card('Подушка',row('Текущий минимум','','<b>'+RUB(state.settings.buffer)+'</b>',btn('buffer','Изменить','smallbtn outline')));
 if(i===6)body+=goalsCard();
 if(!state.accounts.length&&!state.tx.length&&!state.rules.length)body+=card('Можно начать с примера',empty('Демонстрационные суммы вымышлены. Удалишь пример в настройках или начнёшь с пустого бюджета.'),btn('demo','Открыть демо','smallbtn outline'));
 body+=btn('wizard-finish','Пропустить настройку','outline full');
 return body;
}
function schedule(){
 try{if(proto?.scheduleReminders){const list=B.instances(state,today(),B.add(today(),42),false).filter(o=>o.remind>0).map(({id,date,name,remind})=>({id,date,name,remind}));proto.scheduleReminders(JSON.stringify(list));}}catch{}
}
function render(){
 shownDate=today();
 document.documentElement.dataset.theme=state.settings.theme||'system';
 const requestedTheme=document.documentElement.dataset.theme;
 if(requestedTheme!==lastNativeTheme){
  lastNativeTheme=requestedTheme;
  // Never invoke a native window update synchronously inside a WebView render.
  setTimeout(()=>{if(lastNativeTheme===requestedTheme&&proto&&typeof proto.setTheme==='function')proto.setTheme(requestedTheme);},0);
 }
 const isWizard=!state.settings.done||page==='wizard';
 $('#top').innerHTML='<div><h1>'+e(isWizard?'Настройка бюджета':tabs[page]?.[0]||'Обзор')+'</h1><p class="sub">'+(isWizard?'Бюджет · ТЕСТ · отдельные данные':page==='overview'?'Бюджет · ТЕСТ · '+formatDate(today()):'Бюджет · ТЕСТ')+'</p></div>'+(isWizard?'':iconBtn('new-expense','Быстрый расход','plus'));
 $('#nav').hidden=isWizard;
 $('#nav').innerHTML=isWizard?'':navMarkup();
 let html='';
 if(bootError){html='<section class="note danger"><b>Нужна проверка данных</b>'+e(bootError)+'</section>'+(rawRecovery?btn('export-recovery','Сохранить исходный архив','outline full'):'')+small('Сначала сохрани исходный архив. Затем можно явно восстановить рабочую копию.')+btn('import-json','Восстановить рабочий JSON','outline full')+btn('import-fbk','Открыть защищённую копию','outline full');$('#nav').hidden=true;}
 else try {html=isWizard?wizard():({overview,ops:operations,calendar,analytics,settings})[page]();}catch(err){console.error(err);html='<section class="note danger"><b>Не удалось отобразить экран</b>'+e(err.message)+'</section>'}
 $('#main').innerHTML=html;
}
function confirmDialog(title,message,yes,t='Подтвердить'){
 sheet(title,'<p class="sheet-description">'+e(message)+'</p><div class="action-row">'+btn('close','Отмена','outline')+'<span class="spacer"></span><button type="button" class="btn danger" id="confirm-yes">'+e(t)+'</button></div>',el=>{const b=el.querySelector('#confirm-yes');let busy=false;b.onclick=()=>{if(busy||!b.isConnected)return;busy=true;b.disabled=true;try{yes();close()}catch(err){busy=false;b.disabled=false;toast(err.message)}}});
}
function saveFile(kind,data){
 if(proto){proto.exportFile(kind,data);return}
 const a=document.createElement('a'), url=URL.createObjectURL(new Blob([data],{type:kind==='json'?'application/json':kind==='fbk'?'application/octet-stream':'text/csv;charset=utf-8'}));
 a.href=url;a.download='family-budget-'+today()+'.'+kind;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function runExport(kind){
 // The native database saves compact JSON. Export the same bytes rather
 // than adding whitespace that can make a valid ledger exceed file limits.
 const data=kind==='recovery'?rawRecovery:kind==='json'?JSON.stringify(state):B.csv(state);
 if(kind==='recovery')kind='json';saveFile(kind,data);
}
function passwordSheet(envelope=null){
 const importing=envelope!==null;
 sheet(importing?'Открыть защищённую копию':'Защищённая копия','<p class="sheet-description">'+(importing?'Введи пароль именно этого файла. Существующий бюджет не изменится, пока не подтвердишь восстановление.':'Файл шифруется на телефоне. Запомни пароль: без него копию восстановить невозможно. Используй длинную фразу, не PIN.')+'</p>'+
 '<form class="form" id="backup-password">'+field('Пароль',input('password','','type="password" autocomplete="off" minlength="12" maxlength="128" required'))+
 (importing?'':field('Повтори пароль',input('repeat','','type="password" autocomplete="off" minlength="12" maxlength="128" required')))+
 '<div class="error" aria-live="polite"></div><button class="btn primary full" type="submit">'+(importing?'Открыть':'Зашифровать и сохранить')+'</button></form>',el=>{
 const f=el.querySelector('form'),button=f.querySelector('button'),error=f.querySelector('.error');
 f.addEventListener('submit',async ev=>{
  ev.preventDefault();if(button.disabled)return;const password=f.elements.namedItem('password').value;
  if(password.length<12||password.length>128){error.textContent='Пароль: от 12 до 128 символов';return}
  if(!importing&&password!==f.elements.namedItem('repeat').value){error.textContent='Пароли не совпадают';return}
  button.disabled=true;error.textContent=importing?'Проверяю пароль и целостность…':'Шифрую копию…';
  // Give the UI time to display progress before a native cryptographic call.
  await new Promise(resolve=>setTimeout(resolve,30));
  if(!f.isConnected)return;
  try{
   if(importing){
    const raw=proto?.decryptBackup?proto.decryptBackup(password,envelope):await BackupFile.decrypt(password,envelope);
    if(!raw)throw Error('Пароль неверный или архив повреждён');B.validate(JSON.parse(raw));
    if(!f.isConnected)return;f.elements.namedItem('password').value='';window.receiveFile('json',raw);
   }else{
    const raw=JSON.stringify(state),encrypted=proto?.encryptBackup?proto.encryptBackup(password,raw):await BackupFile.encrypt(password,raw);
    if(!encrypted?.startsWith('FBENC1.'))throw Error('Не удалось зашифровать копию');if(!f.isConnected)return;
    f.elements.namedItem('password').value='';f.elements.namedItem('repeat').value='';close();saveFile('fbk',encrypted);
   }
  }catch(err){if(!f.isConnected)return;error.textContent=err.message||'Не удалось обработать файл';button.disabled=false;f.elements.namedItem('password').value='';if(!importing)f.elements.namedItem('repeat').value='';}
 });
 });
}
function pickFile(kind){
 if(kind==='csv'&&!mustAccount())return;
 if(proto){proto.importFile(kind);return}
 const f=document.createElement('input');f.type='file';f.accept=kind==='json'?'.json,application/json':kind==='fbk'?'.fbk,application/octet-stream':'.csv,text/csv';
 f.onchange=async()=>{if(f.files.length)window.receiveFile(kind,await f.files[0].text());};f.click();
}
window.receiveFile=(kind,text)=>{
 try{
 if(kind==='fbk'||kind==='json'&&String(text).startsWith('FBENC1.')){passwordSheet(text);return;}
 if(kind==='json'){
  const candidate=B.validate(JSON.parse(text));
  confirmDialog('Восстановить резервную копию?','Архив содержит '+candidate.accounts.length+' сч., '+candidate.tx.length+' операций, '+candidate.rules.length+' правил платежей. Будут заменены только данные этого приложения. Старое приложение не меняется.',()=>{save(candidate,true);toast('Резервная копия восстановлена')},'Восстановить');
 }else if(kind==='csv'){
  let target=state.accounts[0].id, candidate;
  sheet('Предпросмотр импорта CSV','<p class="sheet-description">Из наших новых CSV счета определяются по ID. Из старых файлов — по уникальным названиям. Неизвестные счета попадут в выбранный счёт; неоднозначные строки не импортируются. Даты и суммы сначала проверь. Планы и связи считаются надежно только в JSON-копии.</p><div class="form">'+field('Счёт по умолчанию',select('import-account',accounts(),target))+check('import-history','Все эти операции уже включены в остатки',false)+check('import-reconcile','Я проверил: эти операции ещё не включены в сверенный остаток',false)+'<div id="import-preview"></div><button type="button" class="btn primary" id="do-import">Импортировать операции</button></div>',el=>{
    const preview=el.querySelector('#import-preview'), imp=el.querySelector('#do-import');
    const refresh=()=>{
      try{candidate=B.importCsv(state,text,el.querySelector('[name=import-account]').value,el.querySelector('[name=import-history]').checked,el.querySelector('[name=import-reconcile]').checked);preview.innerHTML=row('Будет добавлено',e(candidate.skipped)+' строк пропущено или не распознано','<b>'+e(candidate.count)+'</b>')+(candidate.conflicts?'<p class="note danger">Совпали ID, но различаются данные: '+candidate.conflicts+'. Не импортированы. Проверь выписку.</p>':'')+(candidate.ambiguous?'<p class="note danger">Неоднозначные названия счетов: '+candidate.ambiguous+' строк. Не импортированы. Уточни названия счетов или используй CSV с ID.</p>':'')+grouped(candidate.preview.map(t=>row(formatDate(t.date),e(t.category||kindName[t.kind]),'<b>'+RUB(t.amount)+'</b>')).join(''));imp.disabled=!candidate.count;}catch(err){candidate=null;preview.textContent=err.message;imp.disabled=true}
    };
    el.querySelector('select').addEventListener('change',refresh);el.querySelector('[name=import-history]').addEventListener('change',refresh);el.querySelector('[name=import-reconcile]').addEventListener('change',refresh);refresh();
    imp.onclick=()=>{if(!candidate?.count)return;try{const before=clone(state);save(candidate.state);close();toast('Импортировано '+candidate.count,()=>{save(before);toast('Импорт отменён')})}catch(err){toast(err.message)}};
  });
 }
 }catch(err){toast('Импорт не выполнен: '+err.message)}
};
window.fileStatus=msg=>{if(msg)toast(String(msg))}
window.pinChanged=()=>render();
window.onAndroidBack=()=>{if(!$('#modal').hidden){close();return true}if(page!=='overview'&&state.settings.done){page='overview';render();window.scrollTo(0,0);return true}return false;};
function action(a,id){
 switch(a){
 case 'close':return close();
 case 'tab':if(tabs[id]){page=id;render();window.scrollTo(0,0)}return;
 case 'chart-days':chartDays=Number(id);render();return;
 case 'chart-pace':chartPace=id==='history'?'history':'limit';render();return;
 case 'why-limit':return whyLimit();
 case 'export-recovery':return runExport('recovery');
 case 'year-plan':return yearPlan();
 case 'purchase-plan':return purchasePlan();
 case 'delay-guard':{const n=Number(id);if(![0,3,7].includes(n))return;const wasOpen=!$('#modal').hidden;edit(s=>{s.settings.delayGuard=n},'Запас на задержку сохранён');if(wasOpen)whyLimit();return;}
 case 'open-plan':close();return confirmOcc(id);
 case 'theme':return edit(s=>{s.settings.theme=id},'');
 case 'buffer':return form('Неприкосновенный остаток',field('Минимум, ₽',input('amount',raw(state.settings.buffer),'inputmode="decimal" required')),d=>edit(s=>{s.settings.buffer=nonnegative(d.amount)},'Подушка сохранена',true),{description:'Если прогноз уйдёт ниже этой суммы, появится предупреждение.'});
 case 'categories':return categorySheet();
 case 'category-kind':return categorySheet(id);
 case 'category-add':return categoryForm();
 case 'category-edit':return categoryForm(id);
 case 'account':return accountForm(find(state.accounts,id));
 case 'opening-balance':return openingBalanceForm(find(state.accounts,id));
 case 'adjustment-history':return adjustmentHistory(find(state.accounts,id));
 case 'remove-adjustment':return confirmDialog('Удалить корректировку?','Фактический остаток пересчитается на сумму этой сверки. Операции и планы не изменятся.',()=>edit(s=>{const a=s.adjustments.find(x=>x.id===id);if(a){const account=find(s.accounts,a.account);if(account){delete account.checkedOn;account.needsReview=true;}}s.adjustments=s.adjustments.filter(x=>x.id!==id)},'Корректировка удалена',true),'Удалить');
 case 'delete-account':if(state.settings.payroll?.account===id||state.tx.some(t=>t.account===id||t.to===id)||state.rules.some(r=>r.account===id||r.to===id)||state.goals.some(g=>g.reserveAccount===id)||(state.adjustments||[]).some(a=>a.account===id)){toast('Счёт используется в операциях, планах или сверках. Удаление недоступно.');return}return confirmDialog('Удалить счёт?','Остаток счёта исчезнет из бюджета.',()=>edit(s=>{s.accounts=s.accounts.filter(x=>x.id!==id)},'Счёт удалён',true),'Удалить');
 case 'new-expense':return txForm();
 case 'new-tx':return txForm(id);
 case 'new-tx-here':return id>today()?ruleForm('expense'):txForm('expense',null,id);
 case 'tx':{const t=find(state.tx,id);if(t)return txForm(t.kind,t);return}
 case 'unlink-tx':return confirmDialog('Отвязать операцию от плана?','Фактическая сумма на счетах останется, платёж снова будет ожидать подтверждения. Можно связать другую запись.',()=>edit(s=>{const t=find(s.tx,id);if(t)delete t.occurrence},'Связь снята',true),'Отвязать');
 case 'delete-tx':{const t=find(state.tx,id);if(state.loans.some(l=>l.extras?.some(e=>e.txId===id))){toast('Сначала удали связь в истории кредита');return}if(B.transactionAnchors(state,t,null).length)return form('Удалить операцию после сверки',field('Что делать с остатком',select('handling',[['','Выбери'],['preserve','Сохранить сверенные остатки'],['change','Удалить и пересчитать баланс']],'Х')) ,d=>edit(s=>B.changeTransaction(s,null,id,d.handling),'Операция удалена',true),{description:'Удаление записи после сверки может изменить фактический остаток. Связанный платёж, если есть, снова станет ожидаемым.',saveLabel:'Удалить'});return confirmDialog('Удалить операцию?',t?.occurrence?'Связанный платёж снова станет неоплаченным и вернётся в резерв.':'Операция исчезнет, остаток будет пересчитан.',()=>edit(s=>{s.tx=s.tx.filter(x=>x.id!==id)},'Операция удалена',true),'Удалить')}
 case 'payroll':return payrollSheet();
 case 'payroll-wizard':return payrollWizard();
 case 'payroll-config':return payrollForm();
 case 'payroll-enable':return payrollForm(true);
 case 'payroll-allowances':return payrollAllowances();
 case 'payroll-breakdown':return payrollBreakdown();
 case 'payroll-disable':return confirmDialog('Отключить расчёт зарплаты?','Прежние правила доходов вернутся в прогноз, кроме уже полученных через расчёт выплат за тот же месяц. Фактические операции сохранятся.',()=>edit(s=>{s.settings.payroll.enabled=false},'Автоматический расчёт выключен'));
 case 'payroll-hours':return payrollHours();
 case 'payroll-extras':return payrollExtras();
 case 'payroll-extra':return payrollExtra(id);
 case 'payroll-remove-extra':return confirmDialog('Удалить начисление?','Будущий прогноз пересчитается. Подтверждённые операции сохранятся.',()=>edit(s=>{s.settings.payroll.monthlyExtras=s.settings.payroll.monthlyExtras.filter(x=>x.id!==id)},'Начисление удалено'));
 case 'payroll-remove-month-total':edit(s=>{delete s.settings.payroll.monthlyTotals[id]},'Поправка удалена');return close();
 case 'payroll-tax-reserve':return payrollTaxReserve();
 case 'payroll-remove-tax-reserve':edit(s=>{delete s.settings.payroll.taxReserve[id]},'Резерв НДФЛ удалён');return close();
 case 'payroll-vacation-history':return payrollVacationHistory();
 case 'payroll-vacation-month':return payrollVacationMonth(id);
 case 'payroll-remove-vacation-month':edit(s=>{delete s.settings.payroll.vacationHistory[id]},'Месяц удалён');return close();
 case 'payroll-leave-settings':return payrollLeaveSettings();
 case 'payroll-leaves':return payrollLeaves();
 case 'payroll-leave':return payrollLeave(id);
 case 'payroll-advance':return payrollAdvance();
 case 'payroll-dates':return payrollDates();
 case 'payroll-remove-date':edit(s=>{delete s.settings.payroll.payDates[id]},'Особая дата удалена');return close();
 case 'payroll-delete-leave':return confirmDialog('Удалить отпуск?','Будущие расчёты будут пересчитаны.',()=>edit(s=>{s.settings.payroll.leaves=s.settings.payroll.leaves.filter(l=>l.id!==id)},'Отпуск удалён'));
 case 'payroll-remove-hour':edit(s=>{delete s.settings.payroll.hours[id]},'Поправка удалена');return close();
 case 'payroll-remove-advance':edit(s=>{delete s.settings.payroll.actualAdvance[id]},'Поправка удалена');return close();
 case 'payroll-calendar':return updatePayrollCalendar(true);
 case 'new-rule':return ruleForm(id||'expense');
 case 'rule':if(id?.startsWith('payroll-'))return payrollSheet();return ruleForm('expense',find(state.rules,id));
 case 'delete-rule':return confirmDialog('Удалить правило?','Будущие платежи уйдут из прогноза. Уже подтверждённые операции останутся в истории.',()=>edit(s=>{s.rules=s.rules.filter(x=>x.id!==id)},'Правило удалено',true),'Удалить');
 case 'occ':return occSheet(id);
 case 'confirm-occ':return confirmOcc(id);
 case 'link-occ':return linkOcc(id);
 case 'confirm-hist':return confirmOcc(id,true);
 case 'edit-occ':return adjustOcc(id);
 case 'restore-occ':edit(s=>{if(s.overrides[id]){delete s.overrides[id].skip;delete s.overrides[id].historical}},'Возвращено в план',true);return close();
 case 'skip-occ':return confirmDialog('Пропустить этот платёж?','Он не попадёт в прогноз, остальные даты серии останутся прежними.',()=>edit(s=>{s.overrides[id]={...s.overrides[id],skip:true}},'Платёж пропущен',true),'Пропустить');
 case 'select-day':selected=id;render();return;
 case 'month-prev':case 'month-next':month=mshift(month,a==='month-prev'?-1:1);selected=month+'-01';render();return;
 case 'cal-filter':calFilter=id||'';render();return;
 case 'goal':return goalForm(find(state.goals,id));
 case 'goal-contribute':{const g=find(state.goals,id),source=state.accounts.find(a=>a.spendable);if(!g?.reserveAccount||!source){toast('Нужны счёт расходов и защищённый счёт');return}const q=B.goalProgress(state,g);if(!q.unplanned)return;return ruleForm('expense',null,{name:'Накопления: '+g.name,account:source.id,to:g.reserveAccount,amount:Math.min(q.unplanned,q.nextContribution||g.monthly||q.unplanned),start:B.add(today(),1),frequency:'once'});}

 case 'delete-goal':return confirmDialog('Удалить цель?','Счета, операции и запланированные переводы останутся. При необходимости удали планы отдельно.',()=>edit(s=>{s.goals=s.goals.filter(x=>x.id!==id)},'Цель удалена',true),'Удалить');
 case 'loan':return loanForm(find(state.loans,id));
 case 'loan-detail':return loanDetail(find(state.loans,id));
 case 'loan-extra':{const l=find(state.loans,id);if(l)return loanExtra(l);return}
 case 'delete-loan':return confirmDialog('Удалить данные кредита?','Операции и планы в бюджете не изменятся.',()=>edit(s=>{s.loans=s.loans.filter(x=>x.id!==id)},'Кредит удалён',true),'Удалить');
 case 'delete-extra':{const [key,index]=id.split('@');return confirmDialog('Удалить запись о досрочном?', 'Остаток счёта и кредита не изменится.',()=>edit(s=>{find(s.loans,key).extras.splice(Number(index),1)},'Запись удалена',true),'Удалить')}
 case 'wizard':step=0;page='wizard';render();window.scrollTo(0,0);return;
 case 'wizard-prev':step=Math.max(0,step-1);render();window.scrollTo(0,0);return;
 case 'wizard-next':if(step<wizardTitles.length-1){step++;render();window.scrollTo(0,0);return}return action('wizard-finish');
 case 'wizard-finish':page='overview';step=0;edit(s=>{s.settings.done=true},'');window.scrollTo(0,0);return;
 case 'demo':page='overview';save(B.demo());toast('Вымышленный пример. Его можно удалить в настройках.');window.scrollTo(0,0);return;
 case 'clear-demo':return confirmDialog('Удалить демонстрационный пример?','Демонстрационные счета, планы и привязанные операции будут удалены.',()=>{
   const ids=new Set(state.accounts.filter(x=>x.id.startsWith('demo-')).map(x=>x.id));
   edit(s=>{if(ids.has(s.settings.payroll?.account))delete s.settings.payroll;s.accounts=s.accounts.filter(x=>!ids.has(x.id));s.rules=s.rules.filter(x=>!ids.has(x.account)&&!x.id.startsWith('demo-'));s.tx=s.tx.filter(x=>!ids.has(x.account)&&!ids.has(x.to));s.adjustments=s.adjustments.filter(x=>!ids.has(x.account));s.goals=s.goals.filter(x=>!x.id.startsWith('demo-'));s.loans=s.loans.filter(x=>!x.id.startsWith('demo-'));if(!s.accounts.length){s.settings.done=false;s.settings.buffer=0;page='overview';step=0}},'Демо удалено',true)
 },'Удалить пример');
 case 'pin':if(proto?.configurePin){proto.configurePin();return}return toast('PIN доступен в Android-приложении');
 case 'notification':if(proto?.requestNotifications){proto.requestNotifications();schedule();return}return toast('Уведомления доступны в Android-приложении');
 case 'export-json':return runExport('json');
 case 'export-fbk':return passwordSheet();
 case 'import-fbk':return pickFile('fbk');
 case 'export-csv':return runExport('csv');
 case 'import-json':return pickFile('json');
 case 'import-csv':return pickFile('csv');
 }
}
document.addEventListener('click',ev=>{
 const a=ev.target.closest?.('[data-act]');if(a){try{action(a.dataset.act,a.dataset.id)}catch(err){console.error(err);toast(err.message||'Ошибка')}return}
 if(ev.target===$('#modal'))close();
});
document.addEventListener('input',ev=>{
 const t=ev.target;
 if(t.id==='search'){filterText=t.value;$('#op-list').innerHTML=opList()}
 if(t.id==='chart-slider'&&graphPoints.length){
  const i=Number(t.value),p=graphPoints[i];if(!p)return;
  const nums=graphPoints.map(x=>x.balance), ds=graphPoints.map(x=>x.delayed),min=Math.min(0,...nums,...ds),max=Math.max(min+1,chartBuffer,...nums,...ds),circle=$('#graph-point');
  circle.setAttribute('cx',13+i*314/Math.max(1,nums.length-1));circle.setAttribute('cy',108-(p.balance-min)/(max-min)*95);
  $('#chart-date').innerHTML=formatDate(p.date);$('#chart-value').innerHTML=RUB(p.balance);$('#chart-delayed').innerHTML=RUB(p.delayed);
 }
});
document.addEventListener('change',ev=>{if(ev.target.id==='filter-kind'){filterKind=ev.target.value;$('#op-list').innerHTML=opList()}
 if(ev.target.name==='kind'&&ev.target.closest('#modal')){const cat=ev.target.form?.querySelector('[name=category]');if(cat){const prior=cat.value,kind=ev.target.value;const options=catOpts(kind);cat.innerHTML=options.map(([k,v])=>'<option value="'+e(k)+'">'+e(v)+'</option>').join('');cat.value=options.some(([k])=>k===prior)?prior:categoryDefault(null,kind==='income'?'Зарплата':'Прочее',kind);}}
});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&!$('#modal').hidden){close();ev.preventDefault()}});
function checkDay(){if(state&&shownDate!==today()&&$('#modal').hidden){const previous=shownDate;if(state.settings.payroll?.enabled){try{save(clone(state))}catch(err){toast(err.message)}}if(selected===previous){selected=today();month=selected.slice(0,7);}render();schedule();}}
window.onAndroidResume=()=>{checkDay();schedule();if(state?.settings.payroll?.enabled&&state.settings.payroll?.online)updatePayrollCalendar(false);};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)window.onAndroidResume();});
setInterval(checkDay,30000);
state=load();render();schedule();if(state.settings.payroll?.enabled&&state.settings.payroll?.online)setTimeout(()=>updatePayrollCalendar(false),1000);
})();
