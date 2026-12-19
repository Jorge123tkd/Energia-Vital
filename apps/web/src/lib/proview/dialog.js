// Keep the decision in the active document, including fullscreen editors.
export function askEditor(message,{choices=null,initial='',input=false,infoOnly=false,accept='Continuar',titleText='EV ProView'}={}){
 if(document.querySelector('dialog[data-proview-decision][open]'))return Promise.resolve(null);
 const dialog=document.createElement('dialog'),form=document.createElement('form');
 dialog.setAttribute('aria-labelledby','proview-question');dialog.dataset.proviewDecision='';
 dialog.style.cssText='width:min(380px,92vw);padding:22px;border:1px solid #56636e;border-radius:12px;background:#292f36;color:#f1f6f7;box-shadow:0 16px 60px #0009;font:15px/1.5 system-ui';
 const title=document.createElement('strong');title.textContent=titleText;title.style.color='#87e2cb';
 const question=document.createElement('p');question.id='proview-question';question.textContent=message;
 form.append(title,question);
 const control=choices?document.createElement('select'):input?document.createElement('input'):null;
 if(control){
  if(choices)for(const name of choices)control.add(new Option(name,name));
  control.value=initial;control.required=true;control.setAttribute('aria-labelledby',question.id);
  control.style.cssText='font:inherit;box-sizing:border-box;width:100%;border-radius:6px;padding:10px;background:#191f26;color:white;border:1px solid #82909a';
  form.append(control);
 }
 const row=document.createElement('div');row.style.cssText='display:flex;justify-content:flex-end;gap:10px;margin-top:20px';
 const cancel=document.createElement('button'),ok=document.createElement('button');
 cancel.type='button';ok.type='submit';cancel.textContent='Cancelar';ok.textContent=accept;
 for(const b of [cancel,ok])b.style.cssText='font:inherit;font-weight:600;border:0;border-radius:7px;padding:10px 16px;cursor:pointer;color:white;background:#45515e';
 ok.style.background='#187263';if(!infoOnly)row.append(cancel);row.append(ok);form.append(row);dialog.append(form);
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 const previous=document.activeElement;
 return new Promise(resolve=>{
  function finish(accepted){
   if(!dialog.isConnected)return;
   const answer=accepted?(control?control.value:true):null;
   dialog.close();dialog.remove();previous?.focus?.({preventScroll:true});resolve(answer);
  }
  dialog.addEventListener('close',()=>finish(false),{once:true});
  cancel.onclick=()=>finish(false);
  form.onsubmit=e=>{e.preventDefault();if(!input||control.value.trim())finish(true)};
  (document.fullscreenElement?.tagName==='IFRAME'?document.body:document.fullscreenElement||document.body).append(dialog);dialog.showModal();(control??(infoOnly?ok:cancel)).focus();
 });
}
