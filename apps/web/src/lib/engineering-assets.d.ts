export type AttachmentCache={values:Map<string,string>;bytes:number};
export function createCache():AttachmentCache;
export function transport(request:(method:string,suffix:string,payload?:unknown)=>Promise<any>,options?:{cache?:AttachmentCache|null;onProgress?:(done:number,total:number)=>void}):(method:string,payload?:any)=>Promise<any>;
export function pack(snapshot:unknown):Promise<{snapshot:unknown;assets:Map<string,string>}>;
export function unpack(snapshot:unknown,load:(hash:string)=>Promise<string>,onProgress?:(done:number,total:number)=>void):Promise<unknown>;
