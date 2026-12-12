export interface DirectoryProject {id:string;name:string;status:string}
export interface DirectoryEntry {id:string;name:string;type:string;projects:DirectoryProject[]}
export function buildDirectory(snapshot:unknown):DirectoryEntry[];
export function directoryPage(rows:DirectoryEntry[],query?:string,offset?:number,limit?:number):{total:number;items:DirectoryEntry[]};
