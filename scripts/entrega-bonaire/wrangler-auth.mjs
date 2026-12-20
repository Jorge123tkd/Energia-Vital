// Only accept the documented structured Wrangler output. Never include raw input in errors.
export const validBearer = value => typeof value==='string' && value.length>=20 && value.length<=8192 && /^[A-Za-z0-9._~+\/-]+=*$/.test(value);
export function parseWranglerToken(raw){
 let value;try{value=JSON.parse(raw)}catch{throw Error('Respuesta de autenticacion no es JSON')}
 if(!value||!['oauth','api_token'].includes(value.type)||!validBearer(value.token))throw Error('Tipo de credencial no compatible');
 return value.token;
}
