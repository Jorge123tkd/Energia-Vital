export function internationalPhone(raw:unknown):string;
export function requestPhone(rows:unknown,requestId:unknown):string;
export function deliveryLink(channel:'whatsapp'|'telegram',phone:string):string;
export function contractPdfName(reference:unknown,revision:number):string;
export function validPdfBytes(bytes:unknown):boolean;
export function contractEmail(raw:unknown):string;
export function contractEmailLink(email:string,reference:unknown,revision:number):string;
