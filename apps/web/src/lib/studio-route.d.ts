export type StudioRoute={kind:'directory'}|{kind:'engineering';route:string}|{kind:'business';section:string;project:string};
export function engineeringHash(value:unknown):string|null;
export function parseStudioRoute(hash:unknown):StudioRoute|null;
export function studioHash(route:StudioRoute):string|null;
