import {createHash} from 'node:crypto';
// In-memory test double, including R2 checksums and conditional writes.
export function privateStore(){
 const data=new Map();
 let index=0;
 return {
  data,
  async get(key){
   const obj=data.get(key);
   return !obj?null:{...obj,body:obj.bytes,json:async()=>JSON.parse(obj.bytes.toString())}
  },
  async list({prefix}){
   return {objects:[...data.values()].filter(o=>o.key.startsWith(prefix))}
  },
  async delete(keys){for(const k of [keys].flat())data.delete(k)},
  async put(key,input,opts={}){
   const bytes=Buffer.from(await new Response(input).arrayBuffer());
   const old=data.get(key),cond=opts.onlyIf;
   if((cond?.get?.('If-None-Match')==='*'&&old)||(cond?.etagMatches&&cond.etagMatches!==old?.etag))return null;
   if(opts.sha256&&createHash('sha256').update(bytes).digest('hex')!==opts.sha256)throw Error('Checksum');
   const item={key,bytes,etag:String(++index),size:bytes.length,customMetadata:opts.customMetadata||{}};
   data.set(key,item);return item
  }
 }
}
export function environment(){
 return {VIDCUT_PRIVATE:privateStore(),ADMIN_SESSION_API:{fetch:async req=>{
  if(new URL(req.url).pathname!=='/api/auth/admin/me')throw Error('unexpected path');
  const who=req.headers.get('Authorization').split('.')[1];
  if(who==='expired')return Response.json({},{status:401});
  return Response.json({user:{id:who,role:who==='client'?'customer':who==='mod'?'operator':'admin'}})
 }}}
}
