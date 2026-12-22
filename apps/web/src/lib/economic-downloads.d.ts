export type Report={pdf:()=>Uint8Array;excel:()=>Uint8Array};
export function inventory(products:any[],categories:any[],cards?:Map<string,any>):Report;
export function closing(rows:any[],costs:Record<string,number[]>,year:string):Report;
export function budget(quote:any):Report;
export function saveReport(kind:string,name:string,report:Report):void;
