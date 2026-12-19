export const fields:Record<string,{label:string;min:number;max:number;integer?:boolean}>;
export function dossierPath(dossier:string,generation:string):string;
export function projectPath(dossier:string,project:string,generation:string):string;
export function validateProject(result:any,dossier:string,project:string,generation:string):any;
export function prepareProjectWrite(project:any,dossier:string,expected:string,uuid?:()=>string):any;
export function indexPath(options?:{generation?:string;after?:string;q?:string;dossier?:string;indexRevision?:number|null}):string;
export function validatePage(result:any,options?:{generation?:string;projects?:boolean}):any;
export function validateDossier(result:any,dossier:string,generation:string):any;
export const scopedSiteKeys:string[];
export function applyScopedEdits(project:any,changes:unknown):any;
export function prepareScopedAssetEdits(project:any,changes:unknown):Promise<{project:any;assets:Map<string,string>;mappings:{site:string;key:string;index:number;hash:string;field?:'thumbnail'}[]}>;
export function updateSite(snapshot:any,project:string,site:string,key:string,value:string):any;
export function attachmentRefs(value:unknown):string[];
export function loadAttachment(snapshot:any,h:string,request:(path:string)=>Promise<any>):Promise<unknown>;
export function prepareWrite(snapshot:any,expected:string,uuid?:()=>string):any;
export function confirmedWrite(receipt:any,payload:any):{revision:string;conflict:boolean};
export function mutationPath(dossier:string,generation:string):string;
export function prepareMutation(options:{action:'create'|'update'|'delete';expected:string;original:any;snapshot:any},uuid?:()=>string):any;
export function newDossier(name:string,type:string,uuid?:()=>string):any;
export function newScopedProject(dossier:string,name:string,uuid?:()=>string):any;
export function copyTechnicalProject(source:any,dossier:string,name:string,alternative?:boolean,uuid?:()=>string):any;
export function copyTechnicalDossier(source:any,name:string,type:string,uuid?:()=>string):any;
export function historyPath(dossier:string|null,generation:string,options?:{revision?:string;after?:string;indexRevision?:number}):string;
export function prepareRestore(expected:string,sourceRevision:string,added:string[],uuid?:()=>string):any;

export function prepareScopedAlternative(original:any,dossier:string,project:string,name:string,expected:string,uuid?:()=>string):{id:string;payload:any};
export function validateScopedHistory(value:any,generation:string):{currentRevision:string;deleted:boolean;items:{revision:string;expected:string;action:string}[];next:string|null};
export function privateProjectZip(json:Uint8Array):Uint8Array;
export function privateDisciplineReport(project:any,revision:string,filter:string):{html:string;bytes:Uint8Array;count:number};

export function supplierRequestDraft(project:any,revision:string,siteIds:string[]):{count:number;html:string;xlsx:Uint8Array;bytes:Uint8Array};
export function dossierOutput(snapshot:any,selected:string[],opts:{kind:'rfq'|'summary';code:string;recipient:string;group:boolean}):{html:string;xlsx?:Uint8Array;bytes:Uint8Array;count:number;missing:number};
export function dossierBackupZip(bytes:Uint8Array):Uint8Array;

export function annualWorkbook(table:(string|number)[][]):Uint8Array;
