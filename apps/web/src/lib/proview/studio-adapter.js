import {decodeProject,encodeProject} from './project-package.js';
import {validateProject,prepareProjectWrite,confirmedWrite} from '../studio-v2-editor.js';
// Pure QA adapter. Caller must authorize scope server-side; does not perform network writes.
export function readStudioProView(result,scope,schema){
 const r=validateProject(result,scope.dossier,scope.project,scope.generation);
 const site=r.project.sites.find(s=>s.id===scope.site);
 if(!site)throw Error('Instalación no disponible');
 const saved=site.proview;
 if(saved===undefined||saved===null)return {revision:r.revision,design:null};
 if(typeof saved!=='string')throw Error('Formato ProView no admitido');
 return {revision:r.revision,design:decodeProject(saved,schema)};
}
export function prepareStudioProViewWrite({result,scope,expected,raw,schema,uuid}){
 const current=readStudioProView(result,scope,schema);
 if(current.revision!==expected)throw Object.assign(Error('Revisión desactualizada'),{status:409});
 const decoded=decodeProject(raw,schema),canonical=encodeProject(decoded.scene,decoded.library);
 const next=structuredClone(result.project),site=next.sites.find(s=>s.id===scope.site);
 site.proview=canonical;
 return prepareProjectWrite(next,scope.dossier,expected,uuid);
}
export function confirmStudioProViewWrite(receipt,payload){
 return confirmedWrite(receipt,payload);
}
