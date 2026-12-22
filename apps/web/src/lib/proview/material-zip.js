// Portable single-manifest package. Never extract paths or load code from an archive.
import {MAX_PACKAGE_BYTES} from './material-library.js';
const name=new TextEncoder().encode('materiales.evp-materials.json');
export const ZIP_MAX_BYTES=MAX_PACKAGE_BYTES+8192;
function crc32(bytes){
 let state=-1;
 for(const b of bytes){
  state^=b;
  for(let n=0;n<8;n++)state=(state>>>1)^((state&1)?0xedb88320:0);
 }
 return (state^-1)>>>0
}
const fail=()=>{throw Error('Se requiere un ZIP con una sola ficha de paquete .evp-materials.json en la raíz, sin cifrar y de hasta 1 MiB.')};
export function encodeMaterialZip(text){
 const raw=new TextEncoder().encode(text),n=raw.length;
 if(!n||n>MAX_PACKAGE_BYTES)fail();
 const directory=30+name.length+n,end=directory+46+name.length;
 const result=new Uint8Array(end+22),view=new DataView(result.buffer);
 const w=(i,x)=>view.setUint16(i,x,true),l=(i,x)=>view.setUint32(i,x,true);
 l(0,0x04034b50);w(4,20);w(12,33);l(14,crc32(raw));l(18,n);l(22,n);w(26,name.length);
 result.set(name,30);result.set(raw,30+name.length);
 l(directory,0x02014b50);w(directory+4,20);
 result.set(result.subarray(4,30),directory+6);result.set(name,directory+46);
 l(end,0x06054b50);w(end+8,1);w(end+10,1);l(end+12,end-directory);l(end+16,directory);
 return result
}
async function inflate(bytes,size){
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 const reader=stream.getReader(),output=new Uint8Array(size);let i=0;
 try{
  while(true){
   const {value,done}=await reader.read();if(done)break;
   if(i+value.length>size)fail();
   output.set(value,i);i+=value.length;
  }
  if(i!==size)fail();return output
 }finally{await reader.cancel().catch(()=>{})}
}
export async function readMaterialFile(bytes){
 if(bytes[0]!==80||bytes[1]!==75){if(bytes.length>MAX_PACKAGE_BYTES)fail();return bytes}
 try{
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),w=i=>v.getUint16(i,true),l=i=>v.getUint32(i,true);
  const end=bytes.length-22,dir=l(end+16);
  if(bytes.length>ZIP_MAX_BYTES||l(end)!==0x06054b50||w(end+20)||l(end+4)||w(end+8)!==1||w(end+10)!==1||
    dir+l(end+12)!==end||l(dir)!==0x02014b50||l(0)!==0x04034b50||l(dir+42)||w(dir+34))fail();
  const flags=w(6),method=w(8),size=l(22),compressed=l(18),len=w(26),start=30+len+w(28);
  if((flags&~0x800)||![0,8].includes(method)||size<1||size>MAX_PACKAGE_BYTES||start+compressed!==dir||
    dir+46+len+w(dir+30)+w(dir+32)!==end||w(dir+28)!==len||w(dir+8)!==flags||w(dir+10)!==method||
    l(dir+16)!==l(14)||l(dir+20)!==compressed||l(dir+24)!==size||len>160)fail();
  const path=bytes.subarray(30,30+len);
  if(!/^[a-z0-9_-][a-z0-9_.-]*\.evp-materials\.json$/i.test(new TextDecoder().decode(path))||path.some((b,i)=>b!==bytes[dir+46+i]))fail();
  const data=bytes.subarray(start,dir),raw=method===8?await inflate(data,size):data;
  if(raw.length!==size||crc32(raw)!==l(14))fail();
  return raw
 }catch{fail()}
}
