// Nominal mechanical examples only. Power alone cannot identify a module.
// No electrical ratings from another module are carried across.
const references=[
 [300,1.65,.992,.035,10],[320,1.7,1,.035,10],
 [500,1.953,1.134,.030,20,'JAM60D40-500/LB','fujian/2024/1120/14e1709863845c.pdf'],
 [600,2.333,1.134,.030,24,'JAM72D40 600/LB','fujian/2024/0801/5d4e1a1d10ec0.pdf'],
 [620,2.465,1.134,.035,24,'JAM72D42-620/LB','2023/0628/20230628040509768.pdf']
];
export function moduleExample(w){
 if(!Number.isInteger(w)||w<10||w>1500)throw Error('Indica de 10 a 1500 W enteros por módulo');
 const near=references.reduce((best,r)=>Math.abs(r[0]-w)<Math.abs(best[0]-w)?r:best);
 const upper=references.find(r=>r[0]>=w),lower=references.filter(r=>r[0]<=w).at(-1);
 const measure=i=>Math.round(1000*(lower===upper?near[i]:!lower||!upper?near[i]*Math.sqrt(w/near[0]):
   lower[i]+(upper[i]-lower[i])*(w-lower[0])/(upper[0]-lower[0])))/1000;
 const exact=near[0]===w&&near[5],cellColumns=near[4],cellRows=6;
 return {id:'ev.proview.solar.orientativo.w'+w,revision:1,name:'Panel FV '+w+' W · '+(exact||'estimación'),
  category:'solar',discipline:'electrical',geometry:'pvModule',unit:'ud',technicalStatus:'illustrative',
  source:exact?'Referencia dimensional JA Solar '+exact+' https://www.jasolar.com/uploadfile/'+near[6]:'Medidas y retícula ilustrativas. Verificar fabricante y modelo.',
  dimensions:{lengthM:measure(1),widthM:measure(2),heightM:near[3]},
  appearance:{color:'#1e4468',detail:{style:'pv',frameWidthM:.021,cellRows,cellColumns}},
  pv:{stcPowerW:w,vmpV:null,impA:null,vocV:null,iscA:null,tempCoeffPmaxPctPerC:null,tempCoeffVocPctPerC:null,tempCoeffIscPctPerC:null,maxSystemVoltageV:null,bifaciality:null}};
}
export function sizePack(w){
 return {format:'ev-proview-materials',schemaVersion:1,packageId:'ev.proview.solar.medidas',revision:1,title:'Medidas de referencia FV',license:'CC0-1.0',materials:[moduleExample(w)]};
}
