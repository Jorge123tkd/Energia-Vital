export interface LocalScope { dossier:string; project:string; generation:string; site:string }
export interface DecodedLocalDesign { scene:unknown; library:unknown }
export function validateLocalScope(scope:unknown):LocalScope;
export function parseLocalScope(fragment:string):LocalScope|null;
export function encodeScopedLocalProject(scene:unknown,library:unknown,scope:LocalScope|null):string;
export function decodeScopedLocalProject(raw:string|Uint8Array,schema:unknown,scope:LocalScope|null):DecodedLocalDesign;
