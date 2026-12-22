<script lang="ts">
 import {askEditor as askStudioDialog} from './lib/proview/dialog.js';
 const askStudio=(text:string)=>askStudioDialog(text,{titleText:'Bonaire · Confirmación',accept:'Confirmar'});
  import { onMount } from 'svelte';
  import { api, apiRequest, ADMIN_TOKEN_KEY, clearAdminSession, logoutCurrentSession, onAdminTokenUpdated, loginAdminBrowser, restoreAdminBrowserAccess, browserAdminAvailable } from './lib/api';
  import {adminPaths,studioGatedTabForPath,type AdminTab} from './lib/admin-navigation';
  import {modal as requestDialog} from './lib/shop';
  import ShopAdmin from './components/ShopAdmin.svelte';
  import AdminContent from './components/AdminContent.svelte';
  import CatalogPage from './CatalogPage.svelte';
  import ServicesPage from './ServicesPage.svelte';
  import GalleryPage from './GalleryPage.svelte';
  import Pagination from './components/Pagination.svelte';
  import AdminCustomers from './components/AdminCustomers.svelte';
  import AdminAssistantUsage from './components/AdminAssistantUsage.svelte';
  import AdminStaff from './components/AdminStaff.svelte';
  import AdminBrigades from './components/AdminBrigades.svelte';
  import DossierPanel from './components/DossierPanel.svelte';
  import AdminNotifications from './components/AdminNotifications.svelte';
  import AdminRequestCategories from './components/AdminRequestCategories.svelte';
  import RequestPhotoGallery from './components/RequestPhotoGallery.svelte';
  import StaffCalendar from './components/StaffCalendar.svelte';
  import StudioEntrance from './components/StudioEntrance.svelte';
  import StudioTariffs from './components/StudioTariffs.svelte';
  // Studio UI remains dark unless deliberately enabled at build time.
  // Pages bridge can be deployed separately without opening unfinished admin flows.
  const studioUiEnabled = import.meta.env.VITE_STUDIO_UI_ENABLED === 'true';
  function safeAdminTab(path:string,role:'admin'|'operator'='admin'):AdminTab{
    return studioGatedTabForPath(path,role,studioUiEnabled);
  }
  let token = $state('');
  let staffRole = $state<'admin' | 'operator'>('admin');
  let hireCustomer=$state('');
  let ownId = $state('');
  let email = $state('');
  let password = $state('');
  let remember = $state(false);
  let loading = $state(false);
  let checking = $state(true);
  let error = $state('');
  let message = $state('');
  let tab = $state<AdminTab>(safeAdminTab(window.location.pathname));
  function showResult(node:HTMLDialogElement){node.showModal();return {destroy(){node.close()}}}
  let mobileMenu = $state(false);
  let accountMenu = $state(false);
  let calendarOpen = $state(false);
  let syncBusy = $state(false);
  let requestPhotosOpen = $state('');
  let brigadeRequestId = $state('');
  let dossierCustomerId = $state(''), dossierRequestId = $state('');
  function openDossier(customerId:string,requestId=''){
    dossierCustomerId=customerId;dossierRequestId=requestId;
  }
  function closeDossier(){dossierCustomerId='';dossierRequestId='';}
  let requestEditor: {
    id:string; title:string; description:string; location:string; preferred_date:string;
    expected_updated_at:string; customer_name:string;
  } | null = $state(null);
  let requestActionBusy = $state(false);
  let requestQuery = $state('');
  let appointmentQuery = $state('');
  let appointmentCreateOpen=$state(false),appointmentCreateBusy=$state(false),appointmentCreateError=$state('');
  let appointmentCustomerSearch=$state(''),appointmentCustomerResults:any[]=$state([]);
  let appointmentCustomerSelected:any=$state(null),appointmentCustomerBusy=$state(false);
  let appointmentTitle=$state(''),appointmentStart=$state(''),appointmentEnd=$state('');
  let appointmentCreateStatus:'pending'|'confirmed'=$state('confirmed');
  async function findAppointmentCustomer(){
    if(appointmentCustomerSearch.trim().length<2){appointmentCreateError='Escribe al menos dos caracteres para buscar clientes.';return;}
    appointmentCustomerBusy=true;appointmentCreateError='';appointmentCustomerSelected=null;
    try{
      const result=await api.adminCustomers(token,appointmentCustomerSearch.trim(),1,12);
      appointmentCustomerResults=(result.customers||[]).filter((customer:any)=>Boolean(customer.is_active));
      if(!appointmentCustomerResults.length)appointmentCreateError='No encontramos cuentas activas con esa búsqueda.';
    }catch(e){appointmentCreateError=e instanceof Error?e.message:'No se pudo buscar clientes.';}
    finally{appointmentCustomerBusy=false;}
  }
  async function createStaffAppointment(event:SubmitEvent){
    event.preventDefault();
    if(appointmentCreateBusy)return;
    if(!appointmentCustomerSelected){appointmentCreateError='Selecciona una cuenta de cliente registrada.';return;}
    const start=new Date(appointmentStart),end=new Date(appointmentEnd);
    if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start){
      appointmentCreateError='Comprueba el horario de inicio y fin.';return;
    }
    appointmentCreateBusy=true;appointmentCreateError='';
    try{
      await api.createAdminAppointment(token,{
        customer_id:appointmentCustomerSelected.id,title:appointmentTitle.trim(),
        starts_at:start.toISOString(),ends_at:end.toISOString(),status:appointmentCreateStatus
      });
      appointmentCreateOpen=false;appointmentCustomerSearch='';appointmentCustomerResults=[];
      appointmentCustomerSelected=null;appointmentTitle='';appointmentStart='';appointmentEnd='';
      appointmentQuery='';await loadAppointmentPage(1);
      message='Cita registrada correctamente y vinculada al cliente.';
    }catch(e){appointmentCreateError=e instanceof Error?e.message:'No se pudo crear la cita.';}
    finally{appointmentCreateBusy=false;}
  }

  let requestPage = $state(1);
  let withdrawn=$state(false);
  let removal=$state<{id:string;title:string;version:string;hidden:boolean;related:{label:string;n:number}[];locked:{label:string;n:number}[];allowRemove:boolean}|null>(null);
  let confirmTitle=$state(''),removalError=$state('');
  let appointmentPage = $state(1);
  let requestTotal = $state(0);
  let pendingRequests = $state(0);
  let manualRequestOpen = $state(false);
  let manualRequestBusy = $state(false),manualRequestError = $state('');
  let manualRecipientMode:'guest'|'customer' = $state('guest');
  let manualCustomerQuery = $state(''),manualCustomers:any[]=$state([]);
  let manualSearchBusy=$state(false),manualSearchError=$state('');
  let manualSelectedCustomer:any=$state(null);
  let manualContactName=$state(''),manualContactPhone=$state('');
  let manualTitle=$state(''),manualDescription=$state(''),manualLocation=$state('');
  let manualType=$state('consultation'),manualStatus=$state('pending'),manualDate=$state('');
  let manualCustomerType=$state(''),manualBudget=$state(''),manualPaymentMethod=$state(''),manualPaymentCurrency=$state('');
  let manualSearchSequence=0;
  let manualSearchTimer:ReturnType<typeof setTimeout>|undefined;
  let telegramLinkOpen=$state(false),telegramLinkBusy=$state(false),telegramLinkError=$state('');
  let telegramStatus:{configured:boolean;linked:boolean;reminders_enabled:boolean}|null=$state(null);
  let telegramLinkCode=$state(''),telegramLinkExpiry=$state('');
  let telegramSetupBusy=$state(false),telegramSetupStatus=$state('');
  async function activateTelegramWebhook(){
    if(staffRole!=='admin'||telegramSetupBusy)return;
    if(!await askStudio('¿Activar o actualizar el webhook de Telegram? Hazlo después de aplicar las migraciones requeridas (incluida 024) y configurar los dos secretos privados de Telegram en Cloudflare.'))return;
    telegramSetupBusy=true;telegramLinkError='';telegramSetupStatus='';
    try{
      const r=await api.setupTelegramWebhook(token);
      if(!r.ok)throw new Error(r.description||'Telegram no confirmó la conexión.');
      telegramSetupStatus='Webhook registrado con Telegram (mensajes y botones de acción). Prueba /start y Crear cuenta en el bot y usa «Comprobar conexión».';
    }catch(e){telegramLinkError=e instanceof Error?e.message:'No se pudo activar el bot.';}
    finally{telegramSetupBusy=false;}
  }
  async function checkTelegramWebhook(){
    if(staffRole!=='admin'||telegramSetupBusy)return;
    telegramSetupBusy=true;telegramLinkError='';telegramSetupStatus='';
    try{
      const r=await api.getTelegramWebhookInfo(token);
      if(!r.ok)throw new Error('Telegram devolvió un error consultando el webhook.');
      const value=r.result||{};
      telegramSetupStatus=value.url
        ?'Webhook actual: '+value.url+'. Pendientes: '+(value.pending_update_count||0)+
          (value.last_error_message?'. Último error: '+String(value.last_error_message).slice(0,300):'')
        :'Telegram aún no tiene configurado un webhook.';
    }catch(e){telegramLinkError=e instanceof Error?e.message:'No se pudo comprobar el bot.';}
    finally{telegramSetupBusy=false;}
  }
  async function openTelegramLink(){
    telegramLinkOpen=true;telegramLinkError='';telegramLinkCode='';
    await refreshTelegramLink();
  }
  async function refreshTelegramLink(){
    telegramLinkBusy=true;telegramLinkError='';
    try{
      const status=await api.getTelegramStaffLink(token);
      telegramStatus={configured:Boolean(status.configured),linked:Boolean(status.linked),
        reminders_enabled:Boolean(status.reminders_enabled)};
    }catch(e){telegramLinkError=e instanceof Error?e.message:'No se pudo consultar la vinculación de Telegram.';}
    finally{telegramLinkBusy=false;}
  }
  async function generateTelegramCode(){
    telegramLinkBusy=true;telegramLinkError='';telegramLinkCode='';
    try{
      const info=await api.createTelegramStaffLinkCode(token);
      telegramLinkCode=info.code;telegramLinkExpiry=info.expires_at;
    }catch(e){telegramLinkError=e instanceof Error?e.message:'No se pudo generar el código.';}
    finally{telegramLinkBusy=false;}
  }
  async function unlinkTelegram(){
    if(!await askStudio('¿Desvincular tu Telegram de la cuenta de personal Bonaire?'))return;
    telegramLinkBusy=true;telegramLinkError='';
    try{await api.deleteTelegramStaffLink(token);telegramStatus={configured:true,linked:false,reminders_enabled:false};telegramLinkCode='';}
    catch(e){telegramLinkError=e instanceof Error?e.message:'No se pudo desvincular Telegram.';}
    finally{telegramLinkBusy=false;}
  }
  async function lookupManualCustomers(query:string) {
    const sequence=++manualSearchSequence;
    if(query.trim().length<2){manualCustomers=[];manualSearchBusy=false;return;}
    manualSearchBusy=true;manualSearchError='';
    try {
      const result=await api.adminCustomers(token,query.trim(),1,12);
      if(sequence!==manualSearchSequence)return;
      manualCustomers=(result.customers||[]).filter((c:any)=>Boolean(c.is_active));
    }catch(e){if(sequence===manualSearchSequence)manualSearchError=e instanceof Error?e.message:'No se pudo buscar el cliente.';}
    finally{if(sequence===manualSearchSequence)manualSearchBusy=false;}
  }
  function queueManualSearch(){
    manualCustomers=[];
    if(manualSearchTimer)clearTimeout(manualSearchTimer);
    manualSearchTimer=setTimeout(()=>{void lookupManualCustomers(manualCustomerQuery)},280);
  }
  function resetManualRequest() {
    manualRecipientMode='guest';manualSelectedCustomer=null;manualCustomerQuery='';manualCustomers=[];
    manualContactName='';manualContactPhone='';manualTitle='';manualDescription='';
    manualLocation='';manualType='consultation';manualStatus='pending';manualDate='';
    manualCustomerType='';manualBudget='';manualPaymentMethod='';manualPaymentCurrency='';
    manualRequestError='';
  }
  async function createManualRequest(e:SubmitEvent){
    e.preventDefault();
    if(manualRequestBusy)return;
    if(manualRecipientMode==='customer'&&!manualSelectedCustomer){
      manualRequestError='Busca y selecciona una cuenta de cliente.';return;
    }
    manualRequestBusy=true;manualRequestError='';error='';message='';
    try{
      await api.createAdminRequest(token,{
        ...(manualRecipientMode==='customer'?{customer_id:manualSelectedCustomer.id}:
          {contact_name:manualContactName.trim(),contact_phone:manualContactPhone.trim()}),
        type:manualType,title:manualTitle.trim(),description:manualDescription.trim(),
        status:manualStatus,location:manualLocation.trim(),preferred_date:manualDate||null,
        customer_type:manualCustomerType||undefined,available_budget_usd:manualBudget||undefined,
        payment_method:manualPaymentMethod||undefined,payment_currency:manualPaymentCurrency||undefined
      });
      manualRequestOpen=false;resetManualRequest();
      requestQuery='';await loadRequestPage(1);
      message='Solicitud registrada correctamente; aparece en el listado.';
    }catch(e){manualRequestError=e instanceof Error?e.message:'No se pudo crear la solicitud.';}
    finally{manualRequestBusy=false;}
  }
  let appointmentTotal = $state(0);
  let pagingBusy = $state(false);
  let copiedReference = $state('');
  const pageSize = 10;
  const requestStatusLabels: Record<string, string> = {
    pending: 'Pendiente', quoted: 'Presupuestada', approved: 'Aprobada',
    scheduled: 'Programada', completed: 'Completada', cancelled: 'Cancelada'
  };
  const appointmentStatusLabels: Record<string, string> = {
    pending: 'Pendiente', confirmed: 'Confirmada', in_progress: 'En proceso',
    completed: 'Completada', cancelled: 'Cancelada'
  };
  async function copyReference(id: string) {
    try { await navigator.clipboard.writeText(id); copiedReference = id; }
    catch { error = 'No se pudo copiar el ID. Selecciónalo manualmente.'; }
  }
  async function loadRequestPage(page = 1) {
    pagingBusy = true;error = '';
    try {
      const data = await api.adminRequests(token, requestQuery, page, pageSize,withdrawn);
      requests = data.requests ?? []; requestTotal = data.total ?? requests.length;
      pendingRequests = data.pending_count ?? 0;requestPage = page;
    } catch (e) { error = e instanceof Error ? e.message : 'No se pudieron buscar las solicitudes.'; }
    finally { pagingBusy = false; }
  }
  async function loadAppointmentPage(page = 1) {
    pagingBusy = true;error = '';
    try {
      const data = await api.adminAppointments(token, appointmentQuery, page, pageSize);
      appointments = data.appointments ?? []; appointmentTotal = data.total ?? appointments.length; appointmentPage = page;
    } catch (e) { error = e instanceof Error ? e.message : 'No se pudieron buscar las citas.'; }
    finally { pagingBusy = false; }
  }
  function searchRequest(event: SubmitEvent) { event.preventDefault(); void loadRequestPage(1); }
  function searchAppointment(event: SubmitEvent) { event.preventDefault(); void loadAppointmentPage(1); }
  let menuItems = $derived([
    { id: 'requests', title: 'Solicitudes' },
    { id: 'appointments', title: 'Citas' },
    { id: 'brigades', title: 'Brigadas' },
    { id: 'customers', title: 'Clientes' },
    ...(staffRole === 'admin' ? [
      { id: 'assistant-usage', title: 'Actividad del asistente' },
      { id: 'products', title: 'Productos' },
      { id: 'services', title: 'Servicios' },
      { id: 'gallery', title: 'Galería' },
      { id: 'site', title: 'Mi sitio web' },
      { id: 'payments', title: 'Pedidos y pagos' },
      { id: 'staff', title: 'Personal y permisos' },
    ] : []),
    ...(staffRole === 'operator' ? [{id:'products',title:'Productos publicados'},{id:'services',title:'Servicios publicados'},{id:'gallery',title:'Galería publicada'}] : []),
    ...(staffRole === 'admin' ? [{ id: 'notifications', title: 'Notificaciones a clientes' }] : [])
  ]);
  const menuGroups=[{title:'Operaciones',ids:['requests','appointments','brigades','customers']},{title:'Contenido y ventas',ids:['products','services','gallery','site']},{title:'Gestión',ids:['payments','assistant-usage','staff','notifications']}];
  let visibleMenuGroups=$derived(menuGroups.map(g=>({...g,items:menuItems.filter(item=>g.ids.includes(item.id))})).filter(g=>g.items.length));
  function chooseTab(next: AdminTab,mode:'push'|'replace'|'none'='push') {
    next=safeAdminTab(adminPaths[next],staffRole);
    tab = next;
    const path=adminPaths[next];
    if(window.location.pathname!==path){
      if(mode==='push')history.pushState(null,'',path);
      if(mode==='replace')history.replaceState(null,'',path);
    }
    if (next !== 'brigades') brigadeRequestId = '';
    if(next!=='staff')hireCustomer='';
    if(mode!=='replace'&&token){if(next==='requests')requestPage=1;if(next==='appointments')appointmentPage=1;void reload(token).catch(e=>{error=(e as Error).message;});}
    mobileMenu = false;
    accountMenu = false;
  }
  async function syncNow() {
    syncBusy = true;
    error = ''; message = '';
    try { await reload(); message = 'Datos sincronizados correctamente.'; }
    catch (e) { error = e instanceof Error ? e.message : 'No se pudieron sincronizar los datos.'; }
    finally { syncBusy = false; mobileMenu = false; accountMenu = false; }
  }
  let customerTotal=$state<number|null>(null);
  let customers: any[] = $state([]);
  let requests: any[] = $state([]);
  let appointments: any[] = $state([]);
  let products: any[] = $state([]);
  let services: any[] = $state([]);
  let categories: any[] = $state([]);


  let pendingCountBusy=false,viewGeneration=0;
  let loadedSections=$state<Record<string,boolean>>({}),sectionLoading=$state(false);let sectionRun=0;
  async function refreshPendingCount(){
    if(!token||pendingCountBusy)return;
    pendingCountBusy=true;const generation=viewGeneration;
    try{
      const data=await api.adminRequests(token,'',1,5);
      if(generation===viewGeneration&&token&&typeof data.pending_count==='number'){pendingRequests=data.pending_count;loadedSections={...loadedSections,requests:true};}
    }catch(e){if(generation===viewGeneration&&token&&(e as Error&{status?:number}).status===401){clearAdminSession();error='La sesión ha vencido. Vuelve a iniciar sesión.';}}
    finally{pendingCountBusy=false;}
  }
  onMount(() => {
    const unsubscribe = onAdminTokenUpdated(value => { token = value; if(!value)resetPrivateView(); });
    const pop=()=>{if(window.location.pathname==='/admin'||window.location.pathname.startsWith('/admin/'))chooseTab(safeAdminTab(window.location.pathname,staffRole),'none');};
    const visible=()=>{if(document.visibilityState==='visible'&&token)void refreshPendingCount();};
    const signedOut=(e:StorageEvent)=>{if(e.key==='energia_vital_admin_signed_out'&&e.newValue==='1'){clearAdminSession();resetPrivateView();}};
    window.addEventListener('popstate',pop);window.addEventListener('storage',signedOut);document.addEventListener('visibilitychange',visible);
    void restore();
    const interval=window.setInterval(()=>{void refreshPendingCount();},60000);
    return ()=>{ window.clearInterval(interval);unsubscribe();window.removeEventListener('popstate',pop);window.removeEventListener('storage',signedOut);document.removeEventListener('visibilitychange',visible); };
  });
  async function restore() {
    checking=true;error='';
    try{
      const saved=await restoreAdminBrowserAccess();
      if(saved){
        const info=await api.adminMe(saved);staffRole=info.user.role;ownId=info.user.id;
        token=sessionStorage.getItem(ADMIN_TOKEN_KEY)||saved;
        chooseTab(safeAdminTab(window.location.pathname,staffRole),'replace');
        checking=false;
        try{await reload(token);}catch(e){error=e instanceof Error?e.message:'No se pudieron cargar los datos.';}
      }
    }catch(e){
      const status=(e as Error&{status?:number}).status;
      if(status===401||status===403)clearAdminSession();
      else{token='';error='No se pudo comprobar la sesión. Usa Reintentar conexión antes de volver a identificarte.';}
    }finally{checking=false;}
  }
  async function login(event: SubmitEvent) {
    event.preventDefault(); loading = true; error = '';
    try {
      const data = await loginAdminBrowser({ email, password, remember });
      token = data.access_token;
      staffRole = data.user.role;
      ownId = data.user.id;
      password = '';
      chooseTab(safeAdminTab(window.location.pathname,staffRole),'replace');
      await reload(token);
    } catch (e) { error = e instanceof Error ? e.message : 'Error al iniciar sesión'; }
    finally { loading = false; }
  }
  function resetPrivateView(){
    withdrawn=false;removal=null;confirmTitle='';
    viewGeneration++;sectionRun++;sectionLoading=false;loadedSections={};ownId='';
    mobileMenu=false;accountMenu=false;calendarOpen=false;
    customers=[];customerTotal=null;requests=[];appointments=[];products=[];services=[];categories=[];
    closeDossier();pendingRequests=0;manualRequestOpen=false;requestEditor=null;appointmentCreateOpen=false;telegramLinkOpen=false;
  }
  async function logout() {
    token='';resetPrivateView();error='';
    try{await logoutCurrentSession('admin');}
    catch{error='Se cerró el acceso en este navegador, pero no se pudo confirmar la revocación remota. Revisa la conexión.';}
  }
  async function reload(t = token) {
    if(!t)return;
    const generation=viewGeneration,run=++sectionRun,selected=tab;
    const active=()=>generation===viewGeneration&&run===sectionRun&&!!token&&tab===selected;
    sectionLoading=true;
    try{
      if(selected==='requests'){
        const r=await api.adminRequests(t,requestQuery,requestPage,pageSize,withdrawn);
        if(active()){requests=r.requests??[];requestTotal=r.total??requests.length;pendingRequests=r.pending_count??0;loadedSections={...loadedSections,requests:true};}
      }else if(selected==='appointments'){
        const r=await api.adminAppointments(t,appointmentQuery,appointmentPage,pageSize);
        if(active()){appointments=r.appointments??[];appointmentTotal=r.total??appointments.length;loadedSections={...loadedSections,appointments:true};}
      }else if(selected==='customers'){
        const r=await api.adminCustomers(t,'',1,1);
        if(active()){customers=r.customers??[];customerTotal=r.total??null;loadedSections={...loadedSections,customers:true};}
      }else if(staffRole==='admin'&&['products','services','gallery','site'].includes(selected)){
        const [p,s,cat]=await Promise.all([api.getAdminProducts(t),api.getAdminServices(t),api.getAdminCategories(t)]);
        if(active()){products=p.products??[];services=s.services??[];categories=cat.categories??[];loadedSections={...loadedSections,products:true};}
      }
    }finally{if(active())sectionLoading=false;}
    if(active()&&selected!=='requests')void refreshPendingCount();
  }
  async function changeRequest(id: string, status: string) {
    error = ''; message = '';
    try { await api.updateAdminRequest(token, id, status); await loadRequestPage(requestPage); message = 'Solicitud actualizada.'; }
    catch (e) { error = e instanceof Error ? e.message : 'No se pudo actualizar'; }
  }
  function manualContactInfo(r:any):{name:string;phone:string;description:string}{
    const raw=String(r.description||'');
    const match=raw.match(/^\[Contacto por WhatsApp - sin cuenta\]\nNombre: ([^\n]+)\nTeléfono: ([^\n]+)\n\n/);
    return {name:r.customer_name||match?.[1]||'Cliente sin cuenta',
      phone:r.phone||match?.[2]||'',
      description:match?raw.slice(match[0].length):raw};
  }
  function openRequestEditor(r:any) {
    error=''; message='';
    requestEditor={
      id:r.id, title:String(r.title||''), description:manualContactInfo(r).description,
      location:String(r.location||''),preferred_date:String(r.preferred_date||'').slice(0,10),
      expected_updated_at:String(r.updated_at||''),customer_name:String(r.customer_name||'Cliente')
    };
  }
  async function saveRequestEditor(e:SubmitEvent) {
    e.preventDefault();
    if(!requestEditor||requestActionBusy)return;
    requestActionBusy=true;error='';message='';
    try {
      await api.updateAdminRequestDetails(token,requestEditor.id,{
        title:requestEditor.title,description:requestEditor.description,location:requestEditor.location,
        preferred_date:requestEditor.preferred_date||null,expected_updated_at:requestEditor.expected_updated_at
      });
      requestEditor=null;
      await loadRequestPage(requestPage);
      message='Los datos de la solicitud se actualizaron correctamente.';
    } catch(e){error=e instanceof Error?e.message:'No se pudo editar la solicitud.';}
    finally{requestActionBusy=false;}
  }
  const removalUrl=(id:string)=>'/api/admin-customers/requests/'+encodeURIComponent(id)+'/removal';
  async function removeRequest(r:any){
    if(requestActionBusy||staffRole!=='admin')return;
    requestActionBusy=true;error='';message='';confirmTitle='';removalError='';
    const session=token;
    try{
      const plan=await apiRequest(removalUrl(r.id),{headers:{Authorization:'Bearer '+session},cache:'no-store'});
      if(session!==token)return;
      if(!plan?.version||plan.hidden!==withdrawn||!Array.isArray(plan.related)||!Array.isArray(plan.locked))throw Error('Actualiza la lista y vuelve a revisar la solicitud.');
      removal={...plan,id:r.id};
    }catch(e){
      if((e as {status?:number}).status===404&&!withdrawn&&token===session){
        if(!await askStudio('La API actual solo puede eliminar solicitudes sin vínculos. ¿Eliminar definitivamente «'+r.title+'» y sus fotos? Si hay datos asociados se conservará la solicitud.'))return;
        try{await api.deleteAdminRequest(session,r.id);await loadRequestPage(1);message='Solicitud eliminada.'}
        catch(f){error=(f as Error).message+' La retirada con historial requiere actualizar la API.'}
      }else error=(e as Error).message;
    }finally{requestActionBusy=false}
  }
  async function applyRemoval(scope:'restore'|'hide'|'remove'|'cascade'){
    const plan=removal;if(!plan||requestActionBusy||staffRole!=='admin')return;
    if((scope==='remove'||scope==='cascade')&&confirmTitle!=='ELIMINAR')return;
    requestActionBusy=true;removalError='';
    try{
      const result=await apiRequest(removalUrl(plan.id),{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({version:plan.version,scope,confirm:true})});
      if(result.id!==plan.id||result.scope!==scope)throw Error('No se confirmó la operación. Actualiza la lista.');
      removal=null;confirmTitle='';requestPhotosOpen='';
      await loadRequestPage(requests.length===1&&requestPage>1?requestPage-1:requestPage);
      message=scope==='hide'?'Solicitud retirada de la bandeja. Puedes recuperarla en Retiradas.':scope==='restore'?'Solicitud devuelta a la bandeja.':'Solicitud eliminada.'+(result.pending?' La limpieza de archivos sigue pendiente.':'');
    }catch(e){removalError=(e as Error).message}
    finally{requestActionBusy=false}
  }
  async function changeAppointment(id: string, status: string) {
    error = ''; message = '';
    try { await api.updateAdminAppointment(token, id, status); await loadAppointmentPage(appointmentPage); message = 'Cita actualizada.'; }
    catch (e) { error = e instanceof Error ? e.message : 'No se pudo actualizar'; }
  }

</script>
{#if removal}
 <dialog use:requestDialog aria-label="Revisar solicitud" class="request-removal" oncancel={e=>{if(requestActionBusy)e.preventDefault();else removal=null}}>
  <h2 class="font-bold text-xl">{removal.hidden?'Recuperar solicitud':'Revisar antes de eliminar'}</h2>
  <strong>{removal.title}</strong>
  {#if removal.hidden}
   <p>La solicitud volverá a la bandeja con su historial y estado originales.</p>
   <button disabled={requestActionBusy} onclick={()=>void applyRemoval('restore')}>Recuperar</button>
  {:else}
   <p>Retirar la oculta en la bandeja de administración. Se conservan el historial, las citas y el acceso del cliente.</p>
   <button disabled={requestActionBusy} onclick={()=>void applyRemoval('hide')}>Retirar y conservar datos</button>
   {#if removal.related.length}<h3>Datos asociados</h3><ul>{#each removal.related as group}<li>{group.label} · {group.n}</li>{/each}</ul>{/if}
   {#if removal.locked.length}
    <h3>Historial protegido</h3>
    <ul>{#each removal.locked as group}<li>{group.label} · {group.n}</li>{/each}</ul>
    <p>Estos registros requieren conservar la solicitud. Puedes retirarla y recuperarla después.</p>
   {:else}
    <p>El borrado definitivo elimina la solicitud y los datos asociados indicados. Se conserva la cuenta del cliente. Esta operación es irreversible.</p>
    <label>Escribe ELIMINAR para confirmar<input autocomplete="off" bind:value={confirmTitle}/></label>
    <button class="danger" disabled={requestActionBusy||confirmTitle!=='ELIMINAR'} onclick={()=>void applyRemoval(removal?.allowRemove?'remove':'cascade')}>Eliminar solicitud{removal.related.length?' y datos asociados':''}</button>
   {/if}
  {/if}
  {#if removalError}<p role="alert" class="text-red-800">{removalError}</p>{/if}
  <button class="cancel" disabled={requestActionBusy} onclick={()=>removal=null}>Cancelar</button>
 </dialog>
{/if}


{#if token && ownId && tab === 'studio' && staffRole==='admin' && studioUiEnabled}
  {#key ownId}<StudioEntrance {token} onExit={()=>chooseTab('requests')} onLogout={logout}/>{/key}
{:else}
<div class="w-full min-w-0 max-w-none mx-auto px-3 sm:px-5 xl:px-8 py-5 xl:py-7 min-h-screen bg-slate-50">
  <header class="sticky top-0 z-[90] -mx-3 sm:-mx-5 xl:-mx-8 -mt-5 xl:-mt-7 mb-6 border-b border-slate-200 bg-white/95 backdrop-blur shadow-sm">
    <div class="w-full flex items-center gap-2 sm:gap-3 px-3 sm:px-5 xl:px-8 py-2.5 min-w-0">
      <button type="button" class="flex items-center gap-2.5 shrink-0 rounded-xl hover:bg-slate-50 pr-2" aria-label="Panel principal de Bonaire"
        onclick={() => chooseTab('requests')}>
        <span class="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center font-black text-xl">B</span>
        <span class="text-left leading-tight">
          <span class="block text-base sm:text-lg font-extrabold text-slate-900">Bonaire</span>
          <span class="block text-[10px] uppercase font-bold tracking-wider text-teal-700">Administración</span>
        </span>
      </button>

      <span class="flex-1"></span>

      <div class="flex items-center justify-end gap-2 ml-auto shrink-0">
        {#if token}
          <button type="button" onclick={() => {calendarOpen=true;accountMenu=false;mobileMenu=false;}}
            title="Calendario del equipo" aria-label="Abrir calendario de citas y solicitudes"
            class="flex items-center justify-center w-11 h-11 rounded-xl border border-teal-200 bg-teal-50 text-teal-800 text-xl hover:bg-teal-100">🗓️</button>
          <div class="hidden xl:block relative">
            <button type="button" class="flex items-center gap-2 rounded-xl border border-slate-200 text-slate-700 px-3 py-2.5 text-sm font-bold bg-white hover:bg-slate-50"
              aria-label="Abrir menú de mi cuenta" aria-expanded={accountMenu} onclick={() => accountMenu = !accountMenu}>
              <span class="w-6 h-6 rounded-full bg-teal-50 text-teal-800 flex items-center justify-center text-xs font-extrabold">{staffRole === 'admin' ? 'A' : 'M'}</span>
              Mi cuenta <span aria-hidden="true">▾</span>
            </button>
            {#if accountMenu}
              <div class="absolute right-0 top-full mt-2 bg-white w-60 border border-slate-200 rounded-2xl p-2 shadow-xl z-[110]">
                <p class="text-xs px-3 py-2 font-bold text-slate-400">{staffRole === 'admin' ? 'Administrador' : 'Moderador'}</p>
                <a href="/perfil" class="block px-3 py-2.5 rounded-lg text-sm text-slate-700 hover:bg-slate-50">Mi perfil</a>
                 <button type="button" onclick={() => {calendarOpen=true;accountMenu=false;}}
                   class="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-teal-800 hover:bg-teal-50">🗓️ Calendario del equipo</button>
                {#if staffRole==='admin'&&studioUiEnabled}<button type="button" onclick={() => chooseTab('studio')} class="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-bold text-teal-800 hover:bg-teal-50">EV Pro Studio</button>{/if}
          {#if staffRole==='admin'}<a href="/evpro/vidcut/"  class="block px-3 py-2.5 rounded-lg text-sm font-semibold text-teal-800 hover:bg-teal-50">EV Pro VidCut</a>{/if}
                <a href="/evpro/downloads.html" class="block px-3 py-2.5 rounded-lg text-sm font-semibold text-teal-800 hover:bg-teal-50">Descargas</a>
                <a href="/" class="block px-3 py-2.5 rounded-lg text-sm text-slate-700 hover:bg-slate-50">Ver sitio público</a>
                <button type="button" onclick={()=>{accountMenu=false;void openTelegramLink();}}
                  class="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-teal-800 hover:bg-teal-50">Vincular Telegram de equipo</button>
                <button type="button" disabled={syncBusy} onclick={syncNow} class="block w-full text-left px-3 py-2.5 rounded-lg text-sm text-slate-700 hover:bg-slate-50">{syncBusy ? 'Sincronizando…' : '↻ Sincronizar datos'}</button>
                <div class="border-t border-slate-100 my-1"></div>
                <button data-bn-action="back" type="button" onclick={logout} class="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50">Cerrar sesión</button>
              </div>
            {/if}
          </div>
          <button type="button" aria-label={mobileMenu ? 'Cerrar menú de administración' : 'Abrir menú de administración'} aria-expanded={mobileMenu}
            aria-controls="admin-mobile-menu" onclick={() => { mobileMenu = !mobileMenu; accountMenu = false; }}
            class="xl:hidden flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 text-slate-800 bg-white hover:bg-slate-50 text-xl font-bold">
            {mobileMenu ? '✕' : '☰'}
          </button>
        {:else}
          <a href="/" class="text-xs sm:text-sm font-semibold text-teal-800 rounded-lg border border-teal-200 px-3 py-2.5 hover:bg-teal-50">Ver sitio público</a>
        {/if}
      </div>
    </div>
    {#if token && mobileMenu}
      <nav id="admin-mobile-menu" aria-label="Menú móvil de administración" class="xl:hidden border-t border-slate-200 bg-white px-3 sm:px-5 py-3 shadow-md max-h-[75vh] overflow-y-auto">
        {#each visibleMenuGroups as group (group.title)}
        <p class="mt-3 mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{group.title}</p>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {#each group.items as item (item.id)}
            <button type="button" onclick={() => chooseTab(item.id as typeof tab)}
              aria-current={tab === item.id ? 'page' : undefined}
              class="text-left rounded-xl px-3 py-3 text-sm font-semibold {tab === item.id ? 'bg-teal-700 text-white' : 'bg-slate-50 text-slate-700 hover:bg-teal-50'}">{item.title}
              {#if item.id==='requests' && pendingRequests>0}<span class="ml-1.5 inline-flex min-w-5 justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{pendingRequests>99?'99+':pendingRequests}</span>{/if}</button>
          {/each}
        </div>
        {/each}
        <div class="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <a href="/perfil" class="rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-700 text-center">Mi perfil</a>
           <button type="button" onclick={() => {calendarOpen=true;mobileMenu=false;}}
             class="rounded-xl border border-teal-200 px-3 py-3 text-sm font-semibold text-teal-800">🗓️ Calendario</button>
          {#if staffRole==='admin'&&studioUiEnabled}<button type="button" onclick={() => chooseTab('studio')} class="rounded-xl border border-teal-200 px-3 py-3 text-sm font-bold text-teal-800">EV Pro Studio</button>{/if}
          {#if staffRole==='admin'}<a href="/evpro/vidcut/"  class="rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-teal-800 text-center">EV Pro VidCut</a>{/if}
          <a href="/evpro/downloads.html" class="rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-teal-800 text-center">Descargas</a>
          <a href="/" class="rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-700 text-center">Ver sitio público</a>
          <button type="button" onclick={()=>{mobileMenu=false;void openTelegramLink();}}
            class="rounded-xl border border-teal-200 px-3 py-3 text-sm font-semibold text-teal-800">Vincular Telegram</button>
          <button type="button" disabled={syncBusy} onclick={syncNow} class="rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-700">{syncBusy ? 'Actualizando…' : '↻ Sincronizar'}</button>
          <button data-bn-action="back" type="button" onclick={logout} class="rounded-xl bg-red-50 border border-red-100 px-3 py-3 text-sm font-semibold text-red-700">Cerrar sesión</button>
        </div>
      </nav>
    {/if}
  </header>
  {#if checking}
    <section class="max-w-lg mx-auto rounded-2xl bg-white border p-6 text-center space-y-3"><p role="status" class="font-semibold">Verificando acceso…</p><p class="text-sm text-slate-500">Si la red tarda, la comprobación terminará con una opción de reintento.</p><a href="/conectividad.html" class="text-sm font-semibold text-teal-800 underline">Comprobar conexión</a></section>
  {:else if !token}
    <form onsubmit={login} class="max-w-lg mx-auto bg-white border border-slate-200 rounded-3xl p-6 sm:p-9 space-y-5 shadow-xl shadow-slate-200/50">
      <span class="inline-flex items-center justify-center bg-teal-700 text-white rounded-xl w-12 h-12 font-black text-xl">B</span>
      <div><h2 class="text-2xl font-extrabold text-slate-900">Acceso al equipo Bonaire</h2>
        <p class="text-sm text-slate-500 mt-2">Administradores y moderadores pueden entrar con las credenciales asignadas.</p></div>
      <label class="block text-sm font-semibold text-slate-700">Correo electrónico
        <input required type="email" autocomplete="username" bind:value={email} class="block border border-slate-300 rounded-xl px-4 py-3 mt-2 w-full focus:outline-teal-600" />
      </label>
      <label class="block text-sm font-semibold text-slate-700">Contraseña
        <input required type="password" autocomplete="current-password" bind:value={password} class="block border border-slate-300 rounded-xl px-4 py-3 mt-2 w-full focus:outline-teal-600" />
      </label>
      {#if browserAdminAvailable()}<label class="flex gap-3 items-start text-sm text-slate-700"><input type="checkbox" bind:checked={remember} class="mt-1"/><span><strong>Mantener sesión iniciada</strong><span class="block text-xs text-slate-500">Hasta 7 días en este navegador. No marques esta opción en equipos compartidos. Sin marcar: hasta 8 horas en esta sesión del navegador.</span></span></label>{/if}
      {#if error}<button type="button" onclick={()=>restore()} class="text-sm font-semibold text-teal-800 underline">Reintentar conexión</button><a href="/conectividad.html" class="block text-sm font-semibold text-teal-800 underline">Comprobar conexión</a>{/if}
      {#if error}<p role="alert" class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>{/if}
      <button disabled={loading} class="w-full bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white py-3.5 px-5 rounded-xl font-bold">{loading ? 'Entrando…' : 'Entrar en administración'}</button>
      <a href="/admin/equipo" class="block text-center text-teal-800 font-semibold rounded-xl border border-teal-200 p-3">Acceso de gestores y profesionales</a>
    </form>
  {:else}
    <div class="grid grid-cols-1 xl:grid-cols-[232px_minmax(0,1fr)] gap-5 xl:gap-7 items-start">
      <aside class="hidden xl:block sticky top-24 self-start max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3" aria-label="Navegación administrativa">
        <nav aria-label="Secciones del panel" class="space-y-4">
          {#each visibleMenuGroups as group (group.title)}
            <div class="space-y-1">
              <p class="px-3 pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{group.title}</p>
              {#each group.items as item (item.id)}
                <button type="button" onclick={()=>chooseTab(item.id as AdminTab)} aria-current={tab===item.id?'page':undefined} class="w-full text-left rounded-lg px-3 py-2.5 text-sm font-semibold flex items-center justify-between gap-2 {tab===item.id?'bg-teal-50 text-teal-900 ring-1 ring-inset ring-teal-200':'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}">
                  <span>{item.title}</span>
                  {#if item.id==='requests'&&pendingRequests>0}<span class="shrink-0 rounded-full bg-red-50 text-red-700 px-2 py-0.5 text-xs font-bold" aria-label={pendingRequests+' solicitudes pendientes'}>{pendingRequests>99?'99+':pendingRequests}</span>{/if}
                </button>
              {/each}
            </div>
          {/each}
        </nav>
      </aside>
      <div class="min-w-0">
    <div class="mb-5 flex items-center gap-3 justify-between">
      <div>
        <p class="text-xs font-extrabold uppercase tracking-wider text-teal-700">Centro de operaciones</p>
        <h1 class="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">{tab === 'studio' ? 'EV Pro Studio' : menuItems.find(item => item.id === tab)?.title || 'Panel de gestión'}</h1>
      </div>
      <button type="button" disabled={syncBusy} onclick={syncNow}
        class="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-teal-700 hover:border-teal-300 disabled:opacity-50">
        {syncBusy ? 'Sincronizando…' : '↻ Sincronizar'}
      </button>
    </div>
    {#if tab==='requests'}<section class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6" aria-label="Resumen de operaciones">
      {#each [{label:'Solicitudes pendientes',count:loadedSections.requests?pendingRequests:'—',id:'requests'}, {label:'Citas',count:loadedSections.appointments?appointmentTotal:'—',id:'appointments'},
        {label:'Clientes',count:customerTotal??'—',id:'customers'}, {label:'Productos',count:loadedSections.products?products.length:'—',id:'products'}] as item}
        <button class="rounded-2xl text-left bg-white border border-slate-200 shadow-sm p-4 hover:border-teal-500" onclick={() => chooseTab(item.id as AdminTab)}>
          <span class="block text-slate-500 text-xs uppercase tracking-wide">{item.label}</span>
          <span class="block text-3xl font-bold mt-2 text-slate-900">{item.count}</span>
        </button>
      {/each}
    </section>{/if}
    {#if error}<p role="alert" class="rounded-xl border border-red-200 bg-red-50 text-red-800 p-3 mb-4 text-sm">{error}</p>{/if}
    {#if message}<dialog class="bonaire-modal" use:showResult aria-label="Resultado de la operación" onclose={()=>message=''}><h2>Bonaire</h2><p role="status">{message}</p><button class="shop-btn solid" onclick={()=>message=''}>Aceptar</button></dialog>{/if}
    {#if sectionLoading}<p role="status" class="mb-4 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600">Cargando la sección seleccionada…</p>{/if}
    {#if tab === 'customers'}
      <AdminCustomers {token} {customers} canManage={staffRole === 'admin'}
        onOpenDossier={(id:string)=>openDossier(id)} onHire={staffRole==='admin'?(id:string)=>{hireCustomer=id;chooseTab('staff')}:undefined} onRefresh={async () => { await reload(); }} />
    {:else if tab === 'requests'}
      <div class="space-y-5">
        {#if staffRole === 'admin'}<AdminRequestCategories {token}/>{/if}
        <section class="space-y-3">
          <div class="flex flex-wrap gap-3 items-center justify-between">
            <div><h2 class="text-xl font-extrabold text-slate-900">{withdrawn?'Solicitudes retiradas':'Solicitudes recibidas'} ({requestTotal})</h2>
              <p class="text-sm text-slate-600 mt-1"><span class="font-bold text-red-700">{pendingRequests}</span> pendiente(s) por atender</p></div>
            {#if staffRole==='admin'}<button type="button" class="rounded-xl border bg-white px-4 py-3 text-sm font-bold text-teal-800" disabled={pagingBusy||requestActionBusy||sectionLoading} onclick={()=>{withdrawn=!withdrawn;requestQuery='';requestPhotosOpen='';void loadRequestPage(1)}}>{withdrawn?'Volver a recibidas':'Retiradas'}</button>{/if}
            <button type="button" disabled={withdrawn} onclick={()=>{resetManualRequest();manualRequestOpen=true;}}
              class="rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold px-4 py-3">
              ＋ Crear solicitud
            </button>
          </div>
          <form class="flex flex-col sm:flex-row gap-2 bg-white border border-slate-200 rounded-2xl p-3" onsubmit={searchRequest}>
            <label class="flex-1 text-xs font-bold text-slate-600">Buscar por ID, cliente, asunto, teléfono o correo
              <input type="search" bind:value={requestQuery} class="block w-full rounded-xl border border-slate-300 mt-1.5 px-3 py-3 text-sm font-normal" placeholder="Pega el ID completo o busca un nombre…" />
            </label>
            <div class="flex items-end gap-2"><button type="submit" disabled={pagingBusy} class="rounded-xl bg-teal-700 px-5 py-3 text-white font-bold text-sm">Buscar</button>
              <button type="button" onclick={() => { requestQuery = ''; void loadRequestPage(1); }} class="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">Limpiar</button></div>
          </form>
          {#if !sectionLoading&&requests.length===0}<p class="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-500">Todavía no hay solicitudes.</p>{/if}
          <div class="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3">
            {#each requests as r (r.id)}
              <article class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm min-w-0">
                <div class="flex flex-wrap justify-between gap-2 items-start">
                  <div class="min-w-0">
                    <p class="text-xs font-extrabold text-teal-700 uppercase">{r.category_name || (String(r.title || '').startsWith('Servicio:') ? 'Servicio solicitado' : r.type)}</p>
                    <h3 class="text-base font-extrabold text-slate-900 mt-1 break-words">{r.title}</h3>
                    <p class="text-xs text-slate-500 mt-1">Ref. {r.id.slice(0,8).toUpperCase()} · {new Date(r.created_at).toLocaleString('es-CU')}</p>
                    <button type="button" onclick={() => copyReference(r.id)} title={r.id} class="text-[11px] text-teal-800 underline break-all text-left">
                      {copiedReference === r.id ? 'ID completo copiado ✓' : 'Copiar ID completo de solicitud'}
                    </button>
                  </div>
                  <select disabled={withdrawn} aria-label={'Estado de '+r.title} value={r.status}
                    onchange={e=>void changeRequest(r.id,e.currentTarget.value)}
                    class="border border-slate-300 bg-slate-50 rounded-xl text-xs px-2 py-2">
                    {#each ['pending','quoted','approved','scheduled','completed','cancelled'] as status}
                      <option value={status}>{requestStatusLabels[status] || status}</option>
                    {/each}
                  </select>
                </div>
                <div class="text-sm text-slate-600 space-y-1">
                  <p class="font-bold text-slate-800">{manualContactInfo(r).name}</p>
                  <p class="text-xs break-all">{manualContactInfo(r).phone||'Sin teléfono'} · {r.email||'Contacto por WhatsApp / sin cuenta'}</p>
                  {#if r.location}<p class="text-xs">{r.location}</p>{/if}
                  <p class="text-sm whitespace-pre-line line-clamp-4">{manualContactInfo(r).description}</p>
                  {#if r.available_budget_usd_cents!==null&&r.available_budget_usd_cents!==undefined}<p class="text-xs">Importe declarado: {(r.available_budget_usd_cents/100).toLocaleString('es-CU',{minimumFractionDigits:2,maximumFractionDigits:2})} USD</p>{/if}
                  {#if r.payment_method||r.payment_currency}<p class="text-xs">Pago propuesto: {[r.payment_method,r.payment_currency].filter(Boolean).join(' · ')}</p>{/if}
                  {#if r.customer_type}<p class="text-xs">Tipo declarado: {r.customer_type}</p>{/if}
                </div>
                <div class="flex gap-2 flex-wrap border-t border-slate-100 pt-3">
                  {#if withdrawn}
                   <button class="rounded-xl bg-teal-700 text-white font-bold text-xs px-3 py-2.5" disabled={requestActionBusy} onclick={()=>void removeRequest(r)}>Recuperar solicitud</button>
                  {:else}
                  {#if staffRole==='admin'}
                    <button type="button" disabled={requestActionBusy} onclick={()=>openRequestEditor(r)}
                      class="rounded-xl border border-teal-200 text-teal-800 font-bold text-xs px-3 py-2.5 hover:bg-teal-50 disabled:opacity-50">✎ Editar</button>
                    <button type="button" disabled={requestActionBusy} onclick={()=>void removeRequest(r)}
                      class="rounded-xl border border-red-200 text-red-700 font-bold text-xs px-3 py-2.5 hover:bg-red-50 disabled:opacity-50">Eliminar</button>
                  {/if}
                  {#if manualContactInfo(r).phone.replace(/\D/g,'').length>=8}
                    <a target="_blank" rel="noopener noreferrer"
                      href={'https://wa.me/'+manualContactInfo(r).phone.replace(/\D/g,'')+'?text='+encodeURIComponent('Hola '+manualContactInfo(r).name+', te escribimos desde Bonaire sobre tu solicitud «'+r.title+'» (Ref. '+r.id.slice(0,8).toUpperCase()+'). ¿Podemos conversar?')}
                      class="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 py-2.5"
                      aria-label={'Abrir WhatsApp del cliente '+manualContactInfo(r).name}>☎ WhatsApp cliente</a>
                  {/if}
                  <button type="button" onclick={()=>openDossier('',r.id)}
                    class="rounded-xl bg-teal-700 text-white font-bold text-xs px-3 py-2.5 hover:bg-teal-800">
                    ▣ Expediente 360°
                  </button>
                  <button type="button" onclick={()=>{brigadeRequestId=r.id;chooseTab('brigades');}}
                    class="rounded-xl border border-teal-200 text-teal-800 font-bold text-xs px-3 py-2.5 hover:bg-teal-50">
                    🗓 Asignar brigada
                  </button>
                  <button type="button" onclick={()=>requestPhotosOpen=requestPhotosOpen===r.id?'':r.id}
                    class="rounded-xl border border-teal-200 text-teal-800 font-bold text-xs px-3 py-2.5 hover:bg-teal-50">
                    ▧ {requestPhotosOpen===r.id?'Ocultar fotos':'Ver fotos ('+(r.image_count||0)+')'}
                  </button>
                  {/if}
                </div>
                {#if requestPhotosOpen===r.id}
                  <RequestPhotoGallery {token} staff requestId={r.id}/>
                {/if}
              </article>
            {/each}
          </div>
          <Pagination page={requestPage} total={requestTotal} perPage={pageSize}
          disabled={pagingBusy} label="solicitudes" onPage={loadRequestPage} />
        </section>
      </div>
    {:else if tab === 'brigades'}
      <AdminBrigades {token} canManage={staffRole === 'admin'} prefillRequestId={brigadeRequestId} />
    {:else if tab === 'appointments'}
      <section class="space-y-4">
        <div class="flex items-center justify-between flex-wrap gap-3">
          <h2 class="font-extrabold text-xl text-slate-900">Citas ({appointmentTotal})</h2>
          <button type="button" onclick={()=>{appointmentCreateOpen=!appointmentCreateOpen;appointmentCreateError='';}}
            class="rounded-xl bg-teal-700 px-4 py-3 text-white font-bold text-sm">
            {appointmentCreateOpen?'Cerrar formulario':'＋ Crear cita'}
          </button>
        </div>
        {#if appointmentCreateOpen}
          <form onsubmit={createStaffAppointment} class="space-y-4 rounded-2xl bg-white border border-teal-200 p-4 sm:p-5" aria-label="Crear cita desde administración">
            <h3 class="font-extrabold text-slate-900">Nueva cita para un cliente</h3>
            <p class="text-sm text-slate-600">Disponible para administradores y operadores autorizados. La cita se vincula a una cuenta activa de cliente.</p>
            <div class="flex gap-2 items-end flex-wrap">
              <label class="flex-1 min-w-52 text-xs font-bold text-slate-700">Buscar cliente por nombre, correo o teléfono
                <input type="search" bind:value={appointmentCustomerSearch} oninput={()=>{appointmentCustomerSelected=null;appointmentCustomerResults=[];}}
                  placeholder="Nombre o teléfono del cliente" class="block w-full rounded-xl border border-slate-300 p-3 mt-1 text-sm font-normal"/>
              </label>
              <button type="button" onclick={findAppointmentCustomer} disabled={appointmentCustomerBusy}
                class="rounded-xl bg-slate-800 text-white font-semibold px-4 py-3 text-sm">Buscar cliente</button>
            </div>
            {#if appointmentCustomerResults.length}
              <div class="grid gap-1 max-h-48 overflow-auto" aria-label="Resultados de búsqueda de clientes">
                {#each appointmentCustomerResults as customer (customer.id)}
                  <button type="button" onclick={()=>{appointmentCustomerSelected=customer;appointmentCustomerResults=[];appointmentCreateError='';}}
                    class="text-left rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-teal-50">
                    {customer.name} · {customer.phone||customer.email}
                  </button>
                {/each}
              </div>
            {/if}
            {#if appointmentCustomerSelected}
              <p class="text-sm font-semibold text-teal-800">Cliente seleccionado: {appointmentCustomerSelected.name}</p>
            {/if}
            <label class="block text-xs font-bold text-slate-700">Motivo de la cita
              <input required minlength="3" maxlength="180" bind:value={appointmentTitle}
                placeholder="Ej. Reunión para instalación solar" class="block w-full rounded-xl border border-slate-300 p-3 mt-1 text-sm font-normal"/>
            </label>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label class="text-xs font-bold text-slate-700">Comienzo
                <input required type="datetime-local" bind:value={appointmentStart}
                  class="block w-full rounded-xl border border-slate-300 p-3 mt-1 text-sm font-normal"/>
              </label>
              <label class="text-xs font-bold text-slate-700">Finalización (máx. 4 horas)
                <input required type="datetime-local" bind:value={appointmentEnd}
                  class="block w-full rounded-xl border border-slate-300 p-3 mt-1 text-sm font-normal"/>
              </label>
            </div>
            <p class="text-xs text-amber-800">La hora se interpreta según la zona horaria del dispositivo. Comprueba que coincida con la hora prevista en Cuba.</p>
            <label class="block text-xs font-bold text-slate-700">Estado inicial
              <select bind:value={appointmentCreateStatus} class="block w-full rounded-xl border border-slate-300 p-3 mt-1 text-sm">
                <option value="confirmed">Confirmada</option><option value="pending">Pendiente de confirmación</option>
              </select>
            </label>
            {#if appointmentCreateError}<p role="alert" class="text-sm text-red-700">{appointmentCreateError}</p>{/if}
            <button type="submit" disabled={appointmentCreateBusy||!appointmentCustomerSelected}
              class="rounded-xl bg-teal-700 px-5 py-3 text-white font-bold text-sm disabled:opacity-50">
              {appointmentCreateBusy?'Guardando…':'Guardar cita'}
            </button>
          </form>
        {/if}
        <form onsubmit={searchAppointment} class="flex flex-col sm:flex-row gap-2 rounded-2xl bg-white border border-slate-200 p-3">
          <label class="flex-1 text-xs font-bold text-slate-600">Buscar cita por ID, cliente, asunto o teléfono
            <input type="search" bind:value={appointmentQuery} class="block w-full rounded-xl border border-slate-300 mt-1.5 px-3 py-3 font-normal text-sm" placeholder="Buscar cita o pegar su ID…" />
          </label>
          <div class="flex items-end gap-2">
            <button type="submit" disabled={pagingBusy} class="rounded-xl bg-teal-700 px-5 py-3 text-white font-bold text-sm">Buscar</button>
            <button type="button" onclick={() => { appointmentQuery=''; void loadAppointmentPage(1); }} class="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">Limpiar</button>
          </div>
        </form>
        {#if !sectionLoading&&!appointments.length}<p class="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-500">No hay citas con esos criterios.</p>{/if}
        <div class="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3">
          {#each appointments as a (a.id)}
            <article class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm min-w-0">
              <div class="flex flex-wrap justify-between items-start gap-3">
                <div class="min-w-0">
                  <h3 class="font-extrabold text-slate-900">{a.title}</h3>
                  <p class="text-xs text-slate-500 mt-1">{a.customer_name || 'Cliente'} · {a.phone || 'Sin teléfono'}</p>
                  <p class="text-xs text-slate-500 mt-1">{new Date(a.starts_at).toLocaleString('es-CU')}</p>
                  <p class="text-[11px] break-all text-slate-500 mt-2" title={a.id}>ID: {a.id}</p>
                  <div class="flex gap-2 items-center flex-wrap mt-2">
                    <button type="button" onclick={() => copyReference(a.id)} class="text-xs text-teal-800 font-bold underline">
                      {copiedReference===a.id?'Copiado ✓':'Copiar ID de cita'}
                    </button>
                    {#if a.phone && String(a.phone).replace(/\D/g,'').length>=8}
                      <a href={'https://wa.me/'+String(a.phone).replace(/\D/g,'')+'?text='+encodeURIComponent(
                        'Hola '+(a.customer_name||'')+', te contactamos de Bonaire acerca de tu cita «'+a.title+'» (Ref. '+a.id.slice(0,8).toUpperCase()+'). ¿Podemos confirmar los detalles?'
                      )} target="_blank" rel="noopener noreferrer" aria-label={'Abrir WhatsApp del cliente para cita '+a.id}
                        class="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2.5">☎ WhatsApp cliente</a>
                    {/if}
                  </div>
                </div>
                <select aria-label={'Estado de cita '+a.title} value={a.status} onchange={e=>void changeAppointment(a.id,e.currentTarget.value)}
                  class="border border-slate-300 rounded-xl text-xs px-2 py-2 bg-slate-50">
                  {#each ['pending','confirmed','in_progress','completed','cancelled'] as status}
                    <option value={status}>{appointmentStatusLabels[status] || status}</option>
                  {/each}
                </select>
              </div>
            </article>
          {/each}
        </div>
        <Pagination page={appointmentPage} total={appointmentTotal} perPage={pageSize}
          disabled={pagingBusy} label="citas" onPage={loadAppointmentPage} />
      </section>
    {:else if staffRole === 'admin' && tab === 'assistant-usage'}
      <AdminAssistantUsage {token} onCustomer={id=>openDossier(id)} />
    {:else if staffRole === 'operator' && ['products','services','gallery'].includes(tab)}
      <p class="rounded-xl bg-teal-50 border border-teal-100 p-3 mb-4 text-sm text-teal-900">Contenido público para compartir. La edición y publicación siguen reservadas a los administradores.</p>
      {#if tab==='products'}<CatalogPage />{:else if tab==='services'}<ServicesPage />{:else}<GalleryPage />{/if}
    {:else if staffRole === 'admin' && tab === 'payments'}
      <ShopAdmin {token}/>
    {:else if staffRole === 'admin' && (tab === 'products' || tab === 'services' || tab === 'gallery' || tab === 'site')}
      {#if tab==='site'}<button type="button" class="rounded-xl border border-teal-200 px-4 py-2 mb-4 text-sm font-bold text-teal-800" onclick={()=>chooseTab('payments')}>Gestionar pedidos y pagos</button>{/if}
      <AdminContent {token} {tab} {products} {services} {categories} onRefresh={async () => { await reload(); }} />
      {#if tab==='services'}<details class="rounded-2xl border bg-white p-4 mt-4"><summary class="font-bold cursor-pointer">Tarifas y precios de instalación</summary><div class="mt-3"><StudioTariffs {token}/></div></details>{/if}
    {:else if staffRole === 'admin' && tab === 'staff'}
      <AdminStaff {token} {ownId} initialCustomer={hireCustomer}/>
    {:else if tab === 'notifications' && staffRole === 'admin'}
      <AdminNotifications {token} canSend={true} />
    {/if}
      </div>
    </div>
  {/if}
</div>

{#if token && (dossierCustomerId || dossierRequestId)}
  <DossierPanel {token} customerId={dossierCustomerId}
    requestId={dossierRequestId} canReviewQuotes={staffRole === 'admin'} onClose={closeDossier}/>
{/if}

{#if calendarOpen && token}
  <StaffCalendar {token} onClose={() => calendarOpen=false}
    onOpenAppointments={() => chooseTab('appointments')}
    onOpenBrigades={() => chooseTab('brigades')}/>
{/if}

{#if telegramLinkOpen}
  <div class="fixed inset-0 z-[230] flex justify-center items-center p-3">
    <button type="button" class="absolute inset-0 bg-slate-950/70"
      aria-label="Cerrar vinculación de Telegram" onclick={()=>{if(!telegramLinkBusy)telegramLinkOpen=false;}}></button>
    <dialog open aria-label="Vincular Telegram del equipo"
      class="relative m-0 w-full max-w-lg rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4">
      <div class="flex items-start justify-between gap-2">
        <h2 class="text-xl font-extrabold text-slate-900">Telegram del equipo</h2>
        <button type="button" disabled={telegramLinkBusy} onclick={()=>telegramLinkOpen=false}
          class="rounded-xl bg-slate-100 px-3 py-2" aria-label="Cerrar">✕</button>
      </div>
      <p class="text-sm text-slate-600">Vincula tu Telegram solo desde una sesión de personal en Bonaire. Primero crea el bot en @BotFather y configura sus secretos en Cloudflare; nunca compartas el código con otros.</p>
      {#if telegramLinkError}<p role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{telegramLinkError}</p>{/if}
      {#if telegramSetupStatus}<p role="status" class="rounded-xl bg-teal-50 p-3 text-sm text-teal-800 break-words">{telegramSetupStatus}</p>{/if}
      {#if staffRole==='admin'&&telegramStatus?.configured}
        <div class="flex flex-wrap gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3">
          <button type="button" disabled={telegramSetupBusy} onclick={()=>void activateTelegramWebhook()}
            class="rounded-xl bg-teal-700 px-3 py-2.5 font-semibold text-xs text-white disabled:opacity-50">
            Activar webhook de Telegram
          </button>
          <button type="button" disabled={telegramSetupBusy} onclick={()=>void checkTelegramWebhook()}
            class="rounded-xl border border-teal-200 bg-white px-3 py-2.5 font-semibold text-xs text-teal-800 disabled:opacity-50">
            Comprobar conexión
          </button>
        </div>
      {/if}
      {#if telegramStatus && !telegramStatus.configured}
        <p class="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
          Telegram todavía no está configurado. Primero hay que crear el bot en @BotFather, aplicar la migración de Telegram y configurar sus secretos en Cloudflare. El resto del panel sigue funcionando.
        </p>
      {:else if telegramStatus?.linked}
        <p class="rounded-xl bg-teal-50 border border-teal-200 p-3 text-sm font-bold text-teal-800">
          Telegram vinculado a tu cuenta de personal. Avisos diarios: {telegramStatus.reminders_enabled?'activados':'desactivados'}.
        </p>
        <button type="button" disabled={telegramLinkBusy} onclick={()=>void unlinkTelegram()}
          class="rounded-xl border border-red-200 px-4 py-3 text-sm font-bold text-red-700">Desvincular Telegram</button>
      {:else}
        <p class="text-sm text-slate-600">No hay una conversación privada de Telegram vinculada todavía.</p>
        <button type="button" disabled={telegramLinkBusy||!telegramStatus?.configured} onclick={()=>void generateTelegramCode()}
          class="rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">Generar código de vinculación</button>
        {#if telegramLinkCode}
          <div class="rounded-xl border border-teal-200 bg-teal-50 p-4 space-y-2">
            <p class="text-xs font-bold text-teal-900">Código de 8 dígitos (válido 10 minutos)</p>
            <p class="font-mono font-extrabold tracking-widest text-2xl select-all">{telegramLinkCode}</p>
            <p class="text-sm text-slate-700">Abre TU chat privado con el bot oficial de Telegram, pulsa Iniciar y envía solo estos ocho números: <strong>{telegramLinkCode}</strong>. El bot reconocerá la vinculación sin comandos.</p>
            <p class="text-xs text-slate-500">Expira: {new Date(telegramLinkExpiry).toLocaleString('es-CU')}</p>
          </div>
        {/if}
      {/if}
      <button type="button" disabled={telegramLinkBusy} onclick={()=>void refreshTelegramLink()}
        class="rounded-xl border border-teal-200 px-4 py-3 text-sm text-teal-800 font-bold">Actualizar estado</button>
    </dialog>
  </div>
{/if}

{#if manualRequestOpen}
  <div class="fixed inset-0 z-[220] flex justify-center items-center p-3 sm:p-5">
    <button type="button" class="absolute inset-0 bg-slate-950/70"
      aria-label="Cerrar creación de solicitud" onclick={()=>{if(!manualRequestBusy)manualRequestOpen=false;}}></button>
    <dialog open aria-label="Crear solicitud desde administración"
      class="relative m-0 w-full max-w-2xl max-h-[93dvh] overflow-y-auto rounded-3xl bg-white shadow-2xl p-5 sm:p-6">
      <div class="flex items-start justify-between gap-3 mb-4">
        <div><h2 class="text-xl font-extrabold text-slate-900">Nueva solicitud</h2>
          <p class="mt-1 text-sm text-slate-600">Registra pedidos recibidos por WhatsApp, teléfono o personalmente.</p></div>
        <button type="button" disabled={manualRequestBusy} aria-label="Cerrar"
          onclick={()=>manualRequestOpen=false} class="rounded-xl bg-slate-100 px-3 py-2 font-bold">✕</button>
      </div>
      {#if manualRequestError}<p role="alert" class="mb-4 p-3 text-sm rounded-xl bg-red-50 text-red-700">{manualRequestError}</p>{/if}
      <form onsubmit={createManualRequest} class="space-y-4">
        <fieldset class="rounded-2xl border border-slate-200 p-3 space-y-3">
          <legend class="text-sm font-bold text-slate-800 px-1">Origen del cliente</legend>
          <label class="flex gap-2 items-center text-sm"><input type="radio" name="manual-recipient" value="guest" bind:group={manualRecipientMode}/>
            Contacto por WhatsApp (sin cuenta en Bonaire)</label>
          <label class="flex gap-2 items-center text-sm"><input type="radio" name="manual-recipient" value="customer" bind:group={manualRecipientMode}/>
            Cliente registrado</label>
          {#if manualRecipientMode==='guest'}
            <label class="block text-sm font-semibold">Nombre y apellidos
              <input required minlength="3" maxlength="120" bind:value={manualContactName}
                class="block w-full mt-1 p-3 rounded-xl border border-slate-300"/></label>
            <label class="block text-sm font-semibold">Número de WhatsApp del contacto
              <input type="tel" required minlength="8" maxlength="22" bind:value={manualContactPhone}
                placeholder="+53…" class="block w-full mt-1 p-3 rounded-xl border border-slate-300"/></label>
            <p class="text-xs text-slate-500">No se crea una cuenta falsa. Nombre y teléfono se guardan dentro de la solicitud; no aparecerá en «Mis solicitudes» hasta que exista una vinculación posterior.</p>
          {:else}
            <label class="block text-sm font-semibold">Buscar cuenta por nombre, correo, teléfono o ID
              <input type="search" maxlength="120" bind:value={manualCustomerQuery} oninput={queueManualSearch}
                placeholder="Escribe al menos dos caracteres…" class="block w-full mt-1 p-3 rounded-xl border border-slate-300"/></label>
            {#if manualSearchBusy}<p role="status" class="text-xs text-slate-500">Buscando…</p>{/if}
            {#if manualSearchError}<p role="alert" class="text-xs text-red-700">{manualSearchError}</p>{/if}
            {#if manualSelectedCustomer}
              <div class="flex gap-2 items-center justify-between rounded-xl bg-teal-50 p-3">
                <span class="min-w-0 text-sm font-bold text-teal-950 truncate">{manualSelectedCustomer.name} · {manualSelectedCustomer.email}</span>
                <button type="button" onclick={()=>manualSelectedCustomer=null} class="text-sm text-red-700 font-bold">Cambiar</button>
              </div>
            {:else if manualCustomerQuery.trim().length>=2}
              <div class="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                {#each manualCustomers as customer (customer.id)}
                  <button type="button" class="block w-full text-left hover:bg-teal-50 px-3 py-2"
                    onclick={()=>{manualSelectedCustomer=customer;manualCustomerQuery='';manualCustomers=[];manualSearchSequence++;}}>
                    <span class="block text-sm font-bold">{customer.name}</span>
                    <span class="block text-xs text-slate-500 break-all">{customer.email} · {customer.id}</span>
                  </button>
                {/each}
                {#if !manualSearchBusy&&!manualCustomers.length}<p class="p-3 text-xs text-slate-500">Sin clientes coincidentes.</p>{/if}
              </div>
            {/if}
          {/if}
        </fieldset>
        <label class="block text-sm font-semibold">Asunto
          <input required minlength="3" maxlength="180" bind:value={manualTitle}
            class="block w-full mt-1 p-3 rounded-xl border border-slate-300"/></label>
        <label class="block text-sm font-semibold">Descripción del trabajo o consulta
          <textarea required minlength="6" maxlength="3000" rows="4" bind:value={manualDescription}
            class="block w-full mt-1 p-3 rounded-xl border border-slate-300"></textarea></label>
        <fieldset class="rounded-xl border border-slate-200 p-3 space-y-3">
          <legend class="text-sm font-bold">Información comercial inicial (opcional)</legend>
          <p class="text-xs text-slate-600">Solo lo declarado por el cliente; sin anticipos, saldos o plazos.</p>
          <label class="block text-sm font-semibold">Tipo de cliente
            <select bind:value={manualCustomerType} class="block w-full mt-1 p-3 rounded-xl border border-slate-300">
              <option value="">No indicado</option><option value="persona">Persona natural</option>
              <option value="mipyme">Mipyme</option><option value="estatal">Entidad estatal</option>
              <option value="tcp">TCP</option><option value="cooperativa">Cooperativa</option>
              <option value="empresa_privada">Empresa privada</option><option value="otro">Otro</option>
            </select></label>
          <label class="block text-sm font-semibold">Importe disponible aproximado (USD)
            <input inputmode="decimal" maxlength="15" bind:value={manualBudget} class="block w-full mt-1 p-3 rounded-xl border border-slate-300"/></label>
          <label class="block text-sm font-semibold">Forma de pago propuesta
            <input maxlength="160" bind:value={manualPaymentMethod} class="block w-full mt-1 p-3 rounded-xl border border-slate-300"/></label>
          <label class="block text-sm font-semibold">Moneda o medio de pago
            <input maxlength="30" bind:value={manualPaymentCurrency} class="block w-full mt-1 p-3 rounded-xl border border-slate-300"/></label>
        </fieldset>
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="block text-sm font-semibold">Tipo
            <select bind:value={manualType} class="block w-full mt-1 p-3 rounded-xl border border-slate-300">
              <option value="consultation">Consulta</option><option value="installation">Instalación</option>
              <option value="repair">Reparación</option><option value="maintenance">Mantenimiento</option>
              <option value="complaint">Reclamación</option><option value="suggestion">Sugerencia</option>
            </select></label>
          <label class="block text-sm font-semibold">Estado inicial
            <select bind:value={manualStatus} class="block w-full mt-1 p-3 rounded-xl border border-slate-300">
              <option value="pending">Pendiente</option><option value="quoted">Presupuestada</option>
              <option value="approved">Aprobada</option><option value="scheduled">Programada</option>
              <option value="completed">Completada</option><option value="cancelled">Cancelada</option>
            </select></label>
        </div>
        <label class="block text-sm font-semibold">Ubicación (opcional)
          <input maxlength="500" bind:value={manualLocation} class="block w-full mt-1 p-3 rounded-xl border border-slate-300"/></label>
        <label class="block text-sm font-semibold">Fecha preferida (opcional)
          <input type="date" bind:value={manualDate} class="block w-full mt-1 p-3 rounded-xl border border-slate-300"/></label>
        <div class="flex gap-2 justify-end flex-wrap">
          <button type="button" disabled={manualRequestBusy} onclick={()=>manualRequestOpen=false}
            class="rounded-xl px-5 py-3 border border-slate-300 font-semibold">Cancelar</button>
          <button type="submit" disabled={manualRequestBusy||(manualRecipientMode==='customer'&&!manualSelectedCustomer)}
            class="rounded-xl px-5 py-3 bg-teal-700 text-white font-bold disabled:opacity-50">
            {manualRequestBusy?'Registrando…':'Registrar solicitud'}
          </button>
        </div>
      </form>
    </dialog>
  </div>
{/if}

{#if requestEditor}
  <div class="fixed inset-0 z-[210] flex justify-center items-center p-3 sm:p-6">
    <button type="button" class="absolute inset-0 bg-slate-950/70"
      aria-label="Cerrar edición de solicitud" onclick={()=>{if(!requestActionBusy)requestEditor=null;}}></button>
    <dialog open aria-label="Editar solicitud de cliente"
      class="relative m-0 w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-3xl bg-white shadow-2xl p-5 sm:p-6">
      <div class="flex items-start justify-between gap-3 mb-5">
        <div>
          <h2 class="text-xl font-extrabold text-slate-900">Editar solicitud</h2>
          <p class="text-sm text-slate-500 mt-1">{requestEditor.customer_name} · Ref. {requestEditor.id.slice(0,8).toUpperCase()}</p>
        </div>
        <button type="button" disabled={requestActionBusy} aria-label="Cerrar"
          onclick={()=>requestEditor=null} class="rounded-xl bg-slate-100 px-3 py-2 font-bold">✕</button>
      </div>
      {#if error}<p role="alert" class="text-sm text-red-700 bg-red-50 p-3 rounded-xl mb-4">{error}</p>{/if}
      <form onsubmit={saveRequestEditor} class="space-y-4">
        <label class="block text-sm font-semibold text-slate-700">Asunto
          <input required minlength="3" maxlength="180" bind:value={requestEditor.title}
            class="block w-full mt-1 rounded-xl border border-slate-300 p-3"/>
        </label>
        <label class="block text-sm font-semibold text-slate-700">Descripción
          <textarea required minlength="6" maxlength="3000" rows="6" bind:value={requestEditor.description}
            class="block w-full mt-1 rounded-xl border border-slate-300 p-3"></textarea>
        </label>
        <label class="block text-sm font-semibold text-slate-700">Ubicación
          <input maxlength="500" bind:value={requestEditor.location}
            class="block w-full mt-1 rounded-xl border border-slate-300 p-3"/>
        </label>
        <label class="block text-sm font-semibold text-slate-700">Fecha preferida (opcional)
          <input type="date" bind:value={requestEditor.preferred_date}
            class="block w-full mt-1 rounded-xl border border-slate-300 p-3"/>
        </label>
        <p class="text-xs text-slate-500">El ID, el cliente, el estado y las fotos se conservan. El cambio queda registrado en la auditoría.</p>
        <div class="flex flex-col sm:flex-row gap-2 justify-end">
          <button type="button" disabled={requestActionBusy} onclick={()=>requestEditor=null}
            class="rounded-xl border border-slate-300 px-5 py-3 font-bold text-slate-700">Cancelar</button>
          <button type="submit" disabled={requestActionBusy}
            class="rounded-xl bg-teal-700 px-5 py-3 font-bold text-white disabled:opacity-50">
            {requestActionBusy?'Guardando…':'Guardar cambios'}
          </button>
        </div>
      </form>
    </dialog>
  </div>
{/if}

{/if}

<style>
 .request-removal{width:min(93vw,490px);max-height:88dvh;overflow:auto;border:0;border-radius:18px;margin:auto;padding:24px;color:#18383a;font-size:14px;overflow-wrap:anywhere}
 .request-removal::backdrop{background:#0a2838a6}
 .request-removal>*{display:block;margin-top:12px}
 .request-removal h3{font-weight:700}
 .request-removal button,.request-removal input{padding:11px;border-radius:10px;width:100%;border:1px solid #bbcfc9}
 .request-removal button{background:#086b59;color:white;font-weight:650}
 .request-removal .cancel{background:white;color:#07574f}
 .request-removal .danger{background:#ab2632}
 .request-removal button:disabled{opacity:.45}
</style>
