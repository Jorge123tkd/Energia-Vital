// Private contract delivery: no upload, public URL, account creation or background messaging.
export function internationalPhone(raw){
 if(typeof raw!=='string'||raw.length>40||!/^\+?[0-9 ()-]+$/.test(raw.trim()))return '';
 const trimmed=raw.trim(),digits=trimmed.replace(/\D/g,'');
 // Bonaire operates in Cuba. Only an unprefixed eight-digit local number
 // is interpreted as Cuban. Other numbers require an international prefix.
 const n=trimmed.startsWith('+')?digits:digits.startsWith('00')?digits.slice(2):digits.length===8?'53'+digits:digits.length===10&&digits.startsWith('53')?digits:'';
 return /^[1-9]\d{7,14}$/.test(n)?n:'';
}
export function requestPhone(rows,requestId){
 if(!Array.isArray(rows)||typeof requestId!=='string')return '';
 const row=rows.find(r=>r?.id===requestId);if(!row)return '';
 if(row.customer_id)return internationalPhone(row.phone);
 if(typeof row.description!=='string'||!/^\[Contacto (?:directo desde EV Pro Studio|por WhatsApp) - sin cuenta\]\r?\n/.test(row.description))return '';
 const match=row.description.match(/^\[Contacto (?:directo desde EV Pro Studio|por WhatsApp) - sin cuenta\]\r?\nNombre: [^\r\n]+\r?\nTeléfono: ([^\r\n]{1,40})(?:\r?\n|$)/);
 return internationalPhone(match?.[1]);
}
export function deliveryLink(channel,phone){
 const n=internationalPhone(phone);
 if(!n)throw Error('Confirma el teléfono con código de país.');
 if(channel==='whatsapp')return 'https://wa.me/'+n;
 if(channel==='telegram')return 'https://t.me/+'+n;
 throw Error('Canal inválido');
}
export function contractPdfName(reference,revision){
 const ref=String(reference||'contrato').replace(/[^A-Za-z0-9_-]/g,'-').slice(0,80);
 if(!Number.isSafeInteger(revision)||revision<1)throw Error('Revisión inválida');
 return 'Contrato-'+ref+'-R'+revision+'.pdf';
}
export function validPdfBytes(bytes){
 return bytes instanceof Uint8Array&&bytes.length>=8&&bytes.length<=8*1024*1024&&bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70&&bytes[4]===45;
}

// A single explicitly reviewed address. Reject separators and header injection.
export function contractEmail(raw){
 if(typeof raw!=='string')return '';
 const value=raw.trim();
 if(value.length>254||!/^[-a-zA-Z0-9.!#$%&'*+/=?^_`{|}~]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(value))return '';
 const [local,domain]=value.split('@');
 if(local.length>64||local.startsWith('.')||local.endsWith('.')||local.includes('..')||domain.split('.').some(s=>s.length>63||s.startsWith('-')||s.endsWith('-')))return '';
 return value;
}
export function contractEmailLink(email,reference,revision){
 const recipient=contractEmail(email);if(!recipient)throw Error('Confirma un único correo válido del cliente.');
 const file=contractPdfName(reference,revision);
 const address=encodeURIComponent(recipient).replace('%40','@');
 const subject=encodeURIComponent('Energía Vital · '+file.replace(/\.pdf$/,''));
 const body=encodeURIComponent('Estimado cliente:\n\nLe remitimos el contrato indicado para su revisión.\n\nSaludos,\nEnergía Vital / Bonaire');
 return 'mailto:'+address+'?subject='+subject+'&body='+body;
}
