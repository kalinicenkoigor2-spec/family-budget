/* Federal calendar: 2026 decree 1466 and 2027 decree 1187. Date facts only.
   https://www.consultant.ru/law/ref/calendar/proizvodstvennye/2026/
   https://www.consultant.ru/law/ref/calendar/proizvodstvennye/2027/ */
(function(root){
 const data={2026:{off:['01-09','03-09','05-11','12-31'],short:['04-30','05-08','06-11','11-03'],work:{}},2027:{off:['02-22','05-03','05-10','06-14','11-05','12-31'],short:['02-20','04-30','06-11','11-03'],work:{'02-20':1}}};
 if(typeof module!=='undefined'&&module.exports)module.exports=data;else root.PayrollCalendar=data;
})(this);
