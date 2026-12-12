export type CatalogKind='library'|'templates';
export type CatalogRow={id:string;name?:string;[key:string]:unknown};
export type CatalogValue={library:CatalogRow[];templates:CatalogRow[]};
export type CatalogOperation={expected:string;revision:string;operationId:string;value:CatalogValue};
export type CatalogState={generation:string;revision:string|null;value:CatalogValue|null;dirty:boolean;pendingOperation:CatalogOperation|null;busy:boolean;blocked:boolean;closed:boolean};
export function createCatalogSession(options:{generation:string;request:(path:string,options:{method:string;body?:string})=>Promise<any>;newId?:()=>string}):{load():Promise<CatalogState>;edit(kind:CatalogKind,action:'create'|'update'|'delete',rowOrId:CatalogRow|string):CatalogState;replaceCollection(kind:CatalogKind,rows:CatalogRow[]):CatalogState;restorePending(operation:CatalogOperation):CatalogState;prepare():CatalogOperation|null;send():Promise<CatalogState>;inspect():CatalogState;close():void};
