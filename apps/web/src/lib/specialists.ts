import {apiRequest} from './api';
export const professionalRoles={manager:'Gestor',marketing:'Marketing',designer:'Diseñador',engineer:'Ingeniero',worker:'Operario'} as const;
export type ProfessionalRole=keyof typeof professionalRoles;
export type TeamRole='admin'|'operator'|ProfessionalRole;
export const teamRoles={admin:'Administrador',operator:'Moderador',...professionalRoles};
export const workLabels={manager:'Gestión de solicitudes y citas',marketing:'Productos y contenido · borradores',designer:'Diseño · propuestas y entregables',engineer:'Ingeniería · tareas técnicas',worker:'Montajes y operaciones'} as const;
export const isProfessional=(v:string):v is ProfessionalRole=>Object.hasOwn(professionalRoles,v);
export const specialistApi=(token:string,path:string,method='GET',body?:unknown)=>apiRequest('/api/specialists'+path,{method,headers:{Authorization:token?'Bearer '+token:''},...(body===undefined?{}:{body:JSON.stringify(body)})});
export const taskStates:Record<string,string>={pending:'Pendiente',in_progress:'En curso',submitted:'Entregada',reviewed:'Revisada'};
