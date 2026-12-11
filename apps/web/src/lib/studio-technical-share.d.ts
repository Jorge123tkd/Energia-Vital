export interface EngineeringShareProject {id:string;name:string}
export interface EngineeringShareRow {
 id:string;site:string;kind:string;
 body:{title?:string;name?:string;quantity?:number;unit?:string;status?:string;dueDate?:string;productId?:null};
}
export interface EngineeringShareSkip {site:string;kind:string;reason:string}
export function savedProjects(manifest:unknown):EngineeringShareProject[];
export function previewTechnicalRows(manifest:unknown,projectId:string):Promise<{rows:EngineeringShareRow[];skipped:EngineeringShareSkip[]}>;

export interface TeamChange {id:string;kind:string;site:string;revision:number;before:Record<string,string|number>;incoming:Record<string,string|number>}
export function reviewTeamChanges(manifest:unknown,projectId:string,records:unknown[]):Promise<{changes:TeamChange[];ignored:string[]}>;
export function applyTeamChanges(manifest:unknown,projectId:string,approved:TeamChange[]):Promise<{snapshot:any;applied:string[]}>;

export function v2ShareSource(project:unknown):{projects:any[]};
export function scopedTeamEdits(project:unknown,records:unknown[],approved:TeamChange[]):Promise<{site:string;key:string;value:any}[]>;
