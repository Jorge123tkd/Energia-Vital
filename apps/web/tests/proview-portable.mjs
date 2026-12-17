// Package the same local editor, without Studio context, requests or a build dependency.
import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve,basename,extname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {exampleWorkshop} from './proview-workshop-example.mjs';
export function portableEditor(){
 const root=fileURLToPath(new URL('..',import.meta.url));
 const source=join(root,'proview','index.html'),imports={},known=new Map();
 function convert(js,file){
  return js.replace(/(\bfrom\s*['"])(\.{1,2}\/[^'"\s]+)(['"])/g,(_,prefix,relative,end)=>{
   const path=resolve(dirname(file),relative);
   if(!known.has(path)){
    const key='evpro/'+basename(path);
    if([...known.values()].includes(key))throw Error('Duplicated filename '+key);
    known.set(path,key);
    const text=readFileSync(path,'utf8');
    const code=extname(path)==='.json'?'export default '+text:convert(text,path);
    imports[key]='data:text/javascript;base64,'+Buffer.from(code).toString('base64');
   }
   return prefix+known.get(path)+end;
  });
 }
 const html=readFileSync(source,'utf8');
 const [start,rest]=html.split('<script type="module">');
 const [src,tail]=rest.split('</script>');
 const script=convert(src,source).replace('const localScope=parseLocalScope(location.hash);','const localScope=null;')
  .replaceAll('import.meta.env.VITE_PROVIEW_PRODUCTION_ENABLED',"'false'");
 if(!script.includes('const localScope=null;')||script.includes('import.meta.env'))throw Error('Verifica el aislamiento de Studio');
 const policy='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' data:; style-src \'unsafe-inline\'; img-src data: blob:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">';
 const demo=JSON.stringify(exampleWorkshop()).replaceAll('<','\\u003c');
 const setup=`
 const defaultMaterials=library.list().length;
 $('workshopDemo').onclick=async()=>{
  if(!canLeave()||materialBase)return;
  if((history.read().objects.length||history.status().undo||history.status().redo||library.list().length!==defaultMaterials||history.read().id!=='laboratorio-p1')&&!await askEditor('¿Sustituir la escena y la biblioteca por el ejemplo? Exporta el proyecto antes si quieres conservarlo.'))return;
  const p=decodeProject(${demo},materialSchema);
  clearFilters();switchMode('object');restoreLocalDesign(p);
  status('Haz clic en una capa para aislarla. Selecciona una pieza y pulsa ••• para editarla.');
 };`;
 return start.replace('<button id="fullscreenToggle"','<button type="button" id="workshopDemo">Abrir ejemplo</button><button id="fullscreenToggle"').replace('<title>',policy+'<title>').replace('Laboratorio · modelo local · sin conexión a producción','Prueba local · guarda una copia desde Archivo')+
  '<script type="importmap">'+JSON.stringify({imports})+'</script><script type="module">'+script+setup+'</script>'+tail;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv[2])throw Error('Especifica el HTML de salida');
 writeFileSync(process.argv[2],portableEditor());
}
