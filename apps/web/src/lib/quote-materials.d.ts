export type ProjectMaterialChoice={id:string;site:string;description:string;quantity:number|null;source:string;quantityNote?:string};
export function projectMaterialChoices(project:unknown):ProjectMaterialChoice[];
export function selectedQuoteMaterials(rows:ProjectMaterialChoice[],ids:string[],limit:number):{description:string;quantity:number}[];
export function civilTakeoffStale(site:unknown,row:unknown):boolean;
