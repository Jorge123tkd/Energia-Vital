const byId=id=>document.getElementById(id);
const button=byId('test'),copy=byId('copy'),report=byId('report'),notice=byId('notice');
async function check(url,valid){
 const start=performance.now(),controller=new AbortController();let timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('timeout'));},12000)});
 try{
  return await Promise.race([deadline,(async()=>{
   const r=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
   const data=await r.json().catch(()=>null);
   return (r.ok&&valid(data)?'Responde correctamente':'Respuesta no confirmada: HTTP '+r.status)+' · '+Math.round(performance.now()-start)+' ms';
  })()]);
 }catch{return 'No responde o no se puede verificar · '+Math.round(performance.now()-start)+' ms';}
 finally{clearTimeout(timer);}
}
button.onclick=async()=>{
 button.disabled=true;copy.disabled=true;notice.textContent='';
 byId('gateway').textContent='Comprobando…';byId('direct').textContent='Comprobando…';
 const gateway=check('/api/conexion',d=>d?.pages===true&&d?.api===true);
 const direct=check('https://energia-vital-api.astrustrus.workers.dev/health',d=>d?.status==='ok'&&d?.service==='energia-vital-api');
 const [g,d]=await Promise.all([gateway,direct]);
 byId('gateway').textContent=g;byId('direct').textContent=d;
 report.hidden=false;report.textContent='Bonaire — diagnóstico de conexión\nFecha UTC: '+new Date().toISOString()+'\nPágina estática: cargada\nServicio en el dominio web: '+g+'\nDirección anterior: '+d;
 button.disabled=false;copy.disabled=false;
};
copy.onclick=async()=>{try{await navigator.clipboard.writeText(report.textContent);notice.textContent='Resultado copiado.';}catch{notice.textContent='Selecciona y copia el resultado mostrado.';}};
