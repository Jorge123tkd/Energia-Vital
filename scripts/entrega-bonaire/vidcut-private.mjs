const bucket='evpro-vidcut-private';
export async function checkStorage(account,token,provision=false,fetcher=fetch){
 const root='https://api.cloudflare.com/client/v4/accounts/'+account+'/r2/buckets';
 async function call(path,create=false){
  const res=await fetcher(root+path,{method:create?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:create?JSON.stringify({name:bucket}):undefined,redirect:'error',signal:AbortSignal.timeout(25000)});
  if(!create&&path==='/'+bucket&&res.status===404)return null;
  if(!res.ok)throw Error('No se pudo verificar R2, HTTP '+res.status+'. Comprueba los permisos de Cloudflare.');
  const r=await res.json();
  if(!r.success||!r.result)throw Error('Cloudflare no confirmó el estado de R2.');
  return r.result
 }
 let status=await call('/'+bucket);
 if(!status){
  if(!provision)return false;
  console.log('Creando exclusivamente '+bucket+' en R2.');
  await call('',true);
  status=await call('/'+bucket)
 }
 if(status?.name!==bucket)throw Error('Contenedor R2 inesperado.');
 const [managed,custom]=await Promise.all(['managed','custom'].map(k=>call('/'+bucket+'/domains/'+k)));
 if(managed.enabled!==false||!Array.isArray(custom.domains)||custom.domains.length)throw Error('No se verificó un contenedor privado sin dominios. No se publicará.');
 return true
}
