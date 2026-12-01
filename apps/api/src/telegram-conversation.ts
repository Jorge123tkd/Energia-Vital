/**
 * Interfaz conversacional de Telegram para Bonaire.
 * La clasificación es una sugerencia de intención, NO una autorización.
 * Todas las consultas internas deben comprobar el vínculo staff en el servidor.
 */
import type { SolarStage } from './solar-guidance';

export type TelegramMenuView = 'normal'|'requests'|'catalog'|'account'|'more'|'team'|'reminders';
export type TelegramMenuAction = 'menu-main'|'menu-requests'|'menu-catalog'|'menu-account'|'menu-more'|'menu-team';
export type TelegramAction = TelegramMenuAction | 'resume-request' | 'resume-appointment'
  | 'welcome' | 'help' | 'new-chat' | 'history' | 'erase-history'
  | 'link-help' | 'unlink' | 'agenda-today' | 'agenda-tomorrow' | 'pending'
  | 'reminders-enable' | 'reminders-disable' | 'reminders-info'
  | 'customer-account' | 'customer-requests' | 'customer-appointments' | 'solar' | 'products' | 'services' | 'request-service' | 'human' | 'business-services' | 'business-partner' | null;

const normalize=(input:string)=>input.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g,'')
  .replace(/[^\p{L}\p{N}\s]/gu,' ')
  .replace(/\s+/g,' ').trim();

export function classifyTelegramMessage(input:string):TelegramAction {
  const s=normalize(input);
  if(!s)return null;
  if(/^(?:menu|menu principal|volver al menu|volver al menu principal|inicio|atras)$/.test(s))return 'menu-main';
  if(s==='solicitudes y citas')return 'menu-requests';
  if(s==='productos y servicios')return 'menu-catalog';
  if(s==='mi cuenta y seguimiento')return 'menu-account';
  if(s==='mas opciones')return 'menu-more';
  if(s==='equipo bonaire')return 'menu-team';
  if(s==='continuar solicitud')return 'resume-request';
  if(s==='continuar cita')return 'resume-appointment';
  if(/^(?:start|iniciar|hola|holaa|hola bonaire|buenos dias|buenas tardes|buenas noches|saludos)$/.test(s))
    return 'welcome';
  if(/^(?:ayuda|help|opciones|que puedes hacer|que sabes hacer|como funcionas|como funciona esto)$/.test(s))
    return 'help';
  if(/^(?:nuevo|nueva|new|nuevo chat|nueva conversacion|empezar de nuevo|comenzar de nuevo|otro chat|reiniciar conversacion)$/.test(s))
    return 'new-chat';
  if(/^(?:borrarhistorial|borrar historial|borra mi historial|eliminar historial|elimina mis mensajes|borra nuestros mensajes)$/.test(s))
    return 'erase-history';
  if(/^(?:historial|ver historial|mi historial|que hemos hablado|de que hemos hablado|mis mensajes anteriores|conversaciones anteriores)$/.test(s))
    return 'history';
  if(/^(?:desvincular|desvincular equipo|desvincular mi cuenta|quitar vinculo del equipo|desconectar mi telegram del equipo)$/.test(s))
    return 'unlink';
  if(/^(?:vincular equipo|vincular cuenta de personal|soy del equipo|soy trabajador de bonaire|soy administrador de bonaire|trabajo en bonaire|acceso del personal|acceso al equipo)$/.test(s))
    return 'link-help';

  // Las preferencias de recordatorios son cambios de estado: exigir intención explícita.
  if(/^(?:avisos no|recordatorios no|desactivar recordatorios|desactivar avisos|pausar recordatorios|no quiero recordatorios|no me envies avisos|deja de enviarme avisos|cancelar recordatorios|silenciar recordatorios|desactiva mis recordatorios|desactiva los avisos diarios)$/.test(s))
    return 'reminders-disable';
  if(/^(?:avisos si|recordatorios si|activar recordatorios|activa recordatorios|activar avisos|activar avisos diarios|activa los avisos diarios|quiero recibir avisos diarios|quiero recibir recordatorios|enviame recordatorios diarios|recuerdame los trabajos todos los dias|avisame todos los dias a las 7|activa mis recordatorios de las 7)$/.test(s))
    return 'reminders-enable';
  if(/^(?:recordatorios|mis avisos|avisos diarios|recordatorios diarios|configurar avisos|configurar recordatorios|quiero configurar los recordatorios)$/.test(s) ||
      /(?:puedes|podrias) (?:recordar(?:me)?|avisar(?:me)?) (?:las citas|los trabajos|la agenda)/.test(s) ||
      /^(?:como activo los recordatorios|como activo el recordatorio de las 7|como recibir avisos diarios|como activo los avisos)$/.test(s))
    return 'reminders-info';

  if(/^(?:hoy|agenda hoy|agenda de hoy|trabajos hoy|trabajos de hoy|citas de hoy|agenda del equipo hoy|mi agenda de hoy)$/.test(s))
    return 'agenda-today';
  if(/^(?:manana|agenda manana|agenda de manana|trabajos manana|trabajos de manana|citas de manana|agenda del equipo manana|mi agenda de manana)$/.test(s))
    return 'agenda-tomorrow';
  // No confundir «quiero reservar una cita mañana» con una consulta privada del equipo.
  const askingAboutTeam=/(?:que|cuales|cuantos|ver|mostrar|muestra|muestrame|consultar|revisar|lista|listar|hay|tenemos|tengo|tienen|nos tocan|nos toca|equipo|programados|agendados)/.test(s);
  const schedulingRequest=/(?:quiero|quisiera|necesito) (?:reservar|pedir|agendar|solicitar|programar|hacer una) cita|(?:reservar|solicitar|pedir) (?:una )?cita/.test(s);
  if(!schedulingRequest && /\b(?:agenda|citas?|trabajos?|visitas?)\b/.test(s) && askingAboutTeam){
    if(/\bmanana\b/.test(s))return 'agenda-tomorrow';
    if(/\bhoy\b/.test(s))return 'agenda-today';
    if(/\bagenda\b/.test(s)&&/\b(?:mi|nuestra|del equipo)\b/.test(s))return 'agenda-today';
  }
  if(/^(?:mis solicitudes(?: pendientes)?|mis expedientes|estado de mi solicitud|estado de mi expediente|mis proyectos)$/.test(s))return 'customer-requests';
  if(/^(?:mis citas|consultar mis citas)$/.test(s))return 'customer-appointments';
  if(/^(?:pendientes|tickets pendientes|solicitudes pendientes|solicitudes por atender|pedidos pendientes|cuantas solicitudes hay pendientes|cuantos tickets tenemos pendientes)$/.test(s) ||
      /\b(?:solicitudes|tickets)\b.*\b(?:pendientes|por atender|por gestionar|quedan|faltan|abiertas)\b/.test(s) ||
      /\b(?:pendientes|por atender)\b.*\b(?:solicitudes|tickets)\b/.test(s))
    return 'pending';

  if(/^(?:crear cuenta|mi cuenta|registrarme|vincular|vincular mi cuenta|vincular cuenta|vincular cuenta existente|registro de cliente)$/.test(s))return 'customer-account';
  if(/^(?:mis solicitudes|mis expedientes|estado de mi solicitud|estado de mi expediente|mis proyectos)$/.test(s))return 'customer-requests';
  if(/^(?:mis citas|consultar mis citas)$/.test(s))return 'customer-appointments';
  if(/^(?:atencion estatal|atencion privada|empresa|empresas|negocio|negocios|atencion a empresas|empresas y negocios|proyecto empresarial|servicios para empresas|soy una empresa|somos una mipyme|somos una empresa estatal)$/.test(s))
    return 'business-services';
  if(/^(?:proveedores|proveedor|proveedores y alianzas|alianzas|alianza comercial|ser proveedor|quiero ser proveedor|distribuidor|distribucion en cuba|colaboracion comercial)$/.test(s))
    return 'business-partner';
  if(/^(?:asesor|asesoria solar|asesoramiento solar|quiero asesoramiento solar|quiero asesoria solar|quiero que me asesores|necesito asesoramiento solar|necesito un sistema solar|ayudame a calcular un sistema solar|quiero calcular mi sistema solar|orientame sobre un sistema solar|necesito energia para mi nevera y dos aires acondicionados)$/.test(s))
    return 'solar';
  if(/^(?:productos|ver productos|ver catalogo|catalogo|catalogo solar|que productos tienen|que equipos venden|quiero ver el catalogo)$/.test(s))
    return 'products';
  if(/^(?:servicios|ver servicios|que servicios ofrecen|que servicios tienen)$/.test(s))
    return 'services';
  if(/^(?:atencion residencial|solicitar servicio|quiero solicitar servicio|pedir servicio|necesito una reparacion|registrar solicitud)$/.test(s))
    return 'request-service';
  if(/^(?:(?:quiero|quisiera|deseo|necesito|me gustaria) )?(?:hablar con una persona|hablar con asesor|hablar con un asesor|hablar con alguien|hablar con humano|hablar con un gestor|hablar con gestor|hablar con un comercial|hablar con ventas|contactar con un gestor|contactar al equipo|necesito atencion humana|atencion humana|atencion al cliente|contacto|gestor comercial|whatsapp de los gestores)$/.test(s))
    return 'human';
  return null;
}

/** Evita presentar el estudio solar como una secuencia de órdenes numéricas.
 * Las preguntas abiertas y los cálculos siguen siendo los del asesor solar web.
 */
export function presentTelegramReply(reply:string,stage?:SolarStage|null):string {
  if(!stage)return reply;
  return reply
    .replace(/(^|\n)([123])\.\s/g,'$1• ')
    .replace(/Responde 1 o 2\./g,'Puedes tocar una opción o responderme con tus palabras.')
    .replace(/Responde 1, 2 o 3\./g,'Puedes tocar una opción o responderme con tus palabras.')
    .replace(/Responde 1 o 2 para continuar\./g,'Puedes elegir una opción o decírmelo.');
}

export type TelegramReplyMarkup =
  | {keyboard:{text:string}[][];resize_keyboard:true;one_time_keyboard:true;input_field_placeholder:string}
  | {remove_keyboard:true}
  | {inline_keyboard:({text:string;url:string}|{text:string;web_app:{url:string}}|{text:string;callback_data:string})[][]};

const keyboard=(labels:string[][]):TelegramReplyMarkup=>({
  keyboard:labels.map(row=>row.map(text=>({text}))),
  resize_keyboard:true,one_time_keyboard:true,
  input_field_placeholder:'Escríbeme lo que necesitas…'
});

export function telegramMenuView(action:TelegramAction):TelegramMenuView|null{
  switch(action){case 'menu-main':return 'normal';case 'menu-requests':return 'requests';case 'menu-catalog':return 'catalog';case 'menu-account':return 'account';case 'menu-more':return 'more';case 'menu-team':return 'team';default:return null;}
}

export function telegramReplyKeyboard(
  staff:boolean,
  solarStage?:SolarStage|null,
  view:TelegramMenuView='normal',
  customerLinked=false
):TelegramReplyMarkup {
  const back=['↩ Menú principal'];
  if(view==='requests')return keyboard([
    ['🏠 Atención residencial','🏢 Atención estatal'],
    ['🏪 Atención privada','🏢 Empresas y negocios'],
    ['🤝 Proveedores y alianzas'],
    ['🧾 Solicitar servicio','Solicitar cita'],
    back
  ]);
  if(view==='catalog')return keyboard([['🛍️ Ver productos','🛠️ Servicios'],['Diagnosticar avería','Planificar mantenimiento'],back]);
  if(view==='account')return keyboard([
    ...(!customerLinked?[['Crear cuenta','Vincular cuenta']]:[]),
    ['👤 Mi cuenta','📂 Mis solicitudes'],
    ['📅 Mis citas','📄 Mis cotizaciones'],
    ['Seguimiento de proyectos'],
    ['🔔 Mis notificaciones','Configurar notificaciones'],
    back
  ]);
  if(view==='more')return keyboard([
    ['✏️ Nuevo chat','Historial'],
    ['Borrar historial','Ayuda'],
    ...(staff?[['Equipo Bonaire']]:[['Acceso del personal']]),
    back
  ]);
  // Menus are suggestions only; staff authorization is rechecked by the route.
  if(view==='team'||view==='reminders'){
    if(!staff)return keyboard([['Acceso del personal'],back]);
    if(view==='reminders')return keyboard([
      ['✅ Activar avisos diarios','🔕 Desactivar avisos'],
      ['📅 Agenda del equipo hoy','📆 Agenda del equipo mañana'],
      back
    ]);
    return keyboard([
      ['📅 Agenda del equipo hoy','📆 Agenda del equipo mañana'],
      ['📋 Solicitudes pendientes','🔔 Recordatorios'],
      ['Desvincular equipo'],back
    ]);
  }
  if(solarStage){
    const choices:Partial<Record<SolarStage,string[][]>>={
      ownership:[['No, necesito un sistema nuevo','Sí, tengo inversor']],
      sector:[['🏠 Vivienda','🏪 Negocio privado','🏢 Centro estatal']],
      level:[['Guía sencilla','Modo técnico']],
      phase:[['Monofásica','Dos líneas / 220 V','Trifásica']],
      origin:[['Ya sumé los vatios','Medí voltaje y amperios']],
      essential:[['Solo esenciales','Todos los equipos']]
    };
    return choices[solarStage]?keyboard(choices[solarStage]!):{remove_keyboard:true};
  }
  return keyboard([
    ['📋 Solicitudes y citas','🛍️ Productos y servicios'],
    ['☀️ Asesoría solar','👤 Mi cuenta y seguimiento'],
    ['💬 Hablar con una persona','☰ Más opciones'],
    ...(staff?[['Equipo Bonaire']]:[])
  ]);
}
