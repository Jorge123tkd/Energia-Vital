export type ProjectMaterialChoice={id:string;site:string;description:string;quantity:number|null;source:string};
export function projectMaterialChoices(project:unknown):ProjectMaterialChoice[];
export function selectedQuoteMaterials(rows:ProjectMaterialChoice[],ids:string[],limit:number):{description:string;quantity:number}[];
