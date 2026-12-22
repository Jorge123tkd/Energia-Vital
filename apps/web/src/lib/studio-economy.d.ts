export const defaultTerms:string[][];
export function fillDefaults(current:Record<string,string>,defaults:unknown):Record<string,string>;
export function pages(request:(path:string,method?:string,payload?:unknown,signal?:AbortSignal)=>Promise<any>,path:string,field?:string,signal?:AbortSignal):Promise<any[]>;
export function priceIndex(tariffs:any[],products:any[],cards:any[],approved?:any[]):Map<string,any>;
export function estimate(lines:unknown[]|undefined,index:Map<string,any>):{amounts:(number|null)[];missing:number;items:{label:string;amount:number|null;source?:string;revision?:number;group?:number}[]};
