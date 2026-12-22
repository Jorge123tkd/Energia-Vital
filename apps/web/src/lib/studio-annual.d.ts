export type AnnualRow={lines?:{productId?:string;quoteId?:string;lineIndex?:number;label:string;amount:number;selected:boolean;sale?:number;quantity?:number}[];version?:number;id:string;client:string;project:string;dossier:string;request:string;status:string;budget:number|null;approved:number|null;received:number;pending:number};
export type Costs=Record<string,number[]>;
export const fields:string[];
export function cents(value:string):number;
export function loadYear(request:(path:string,method?:string,payload?:unknown,signal?:AbortSignal)=>Promise<any>,year:string,generation:string,signal:AbortSignal,progress:(message:string)=>void):Promise<AnnualRow[]>;
export function totals(rows:AnnualRow[],costs:Costs):{assembly:number;classified:number;budget:number;approved:number;received:number;pending:number;expenses:number[];missing:number;unlinked:number;count:number;incomplete:number;balance:number|null};
export function restoreCosts(file:unknown,rows:AnnualRow[],year:string,generation:string):Costs;
export function fileCosts(rows:AnnualRow[],costs:Costs,year:string,generation:string):string;
export function workbook(rows:AnnualRow[],costs:Costs,year:string):Uint8Array;

export function readSnapshot(input:unknown,owner:string,generation:string,year:string):{rows:AnnualRow[];date:string;costs:Costs};
export function installation(row:AnnualRow):number|null;
export function classification(rows:AnnualRow[]):unknown[];
export function classified(rows:AnnualRow[],saved:unknown):AnnualRow[];
