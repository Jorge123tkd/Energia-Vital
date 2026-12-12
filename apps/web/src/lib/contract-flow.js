// Pure validation for each visible form step. Server authorization and validation remain authoritative.
export function contractStepIssues(step,v){
 const bad=[];
 const check=(key,label,min=3,max=1200)=>{const x=v.terms?.[key];if(typeof x!=='string'||x.trim().length<min||x.length>max)bad.push(label+' ('+min+'–'+max+' caracteres)')};
 if(step===0){
  if(v.modelId?!v.allowedModels.includes(v.modelId):!v.legacy)bad.push('Selecciona el modelo permitido para el cliente');
 }
 if(step===1){
  if(typeof v.reference!=='string'||v.reference.trim().length<3||v.reference.length>80)bad.push('Referencia contractual');
  check('subject','Asunto',3,180);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v.terms?.document_date||''))bad.push('Fecha del contrato');
 }
 if(step>=1&&step<=3)for(const [k,label] of v.groups[step-1].fields)check(k,label,3,k==='supplier'||k==='customer'?(v.modelId?2000:500):1200);
 if(step===4&&v.modelId){
  for(const [k,label] of v.modelFields)check(k,label,3,800);
  if(v.modelId==='marco-empresarial-v1'){
   const values=v.costFields.map(([k])=>v.costs[k]);
   if(values.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>9999999999))bad.push('Importes de cada categoría del anexo 4 (incluye cero si no aplica)');
   else if(values.reduce((sum,n)=>sum+Math.round(n*100),0)!==v.total)bad.push('La suma del anexo 4 debe coincidir con el presupuesto aprobado');
  }
 }
 return bad;
}
