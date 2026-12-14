import type {CatalogState} from '../studio-v2-catalog.js';
export type SharedKind='proview-material'|'proview-assembly';
export type SharedReference={id:string;name:string;kind:SharedKind;raw:string};
export function createSharedCatalogSession(input:{generation:string;schema:unknown;request:(path:string,options:{method:string;body?:string})=>Promise<any>;newId?:()=>string}):{status():CatalogState;close():void;list():SharedReference[];load():Promise<SharedReference[]>;add(input:{kind:SharedKind;raw:string;name?:string}):Promise<SharedReference[]>;retry():Promise<SharedReference[]>};
