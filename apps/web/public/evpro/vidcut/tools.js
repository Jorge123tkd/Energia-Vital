'use strict';
function panelText(){
 const q=sel(),kind=tab==='words'?'words':'captions',cap=kind==='captions',list=state[kind];
 $(cap?'cues':'titles').innerHTML=list.map(a=>`<button class="item ${q===a?'active':''}" data-id="${a.id}"><span><b>${esc(a.text)||'Texto'}</b><small>${stamp(a.start)}${cap?' – '+stamp(a.end):''}</small></span></button>`).join('');
 const ui=$(cap?'cueEditor':'wordEditor');ui.innerHTML='';
 if(!list.includes(q)){ui.innerHTML='<p>Selecciona una frase o añade una nueva en el cabezal.</p>';return}
 const opt=(list,current)=>list.map((s,i)=>`<option value="${i}" ${current===i?'selected':''}>${s}</option>`).join('');
 const range=(k,text,min,max,step=1)=>`<label>${text} <span id="value${k}">${q[k]}</span><input data-prop="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${q[k]}"></label>`;
 ui.innerHTML=`<label>${cap?'Subtítulo':'Contenido'}<textarea id="copy" rows="2" maxlength="1000">${esc(q.text)}</textarea></label>${positions(q.start,q.end)}
 <div class="line"><label>Fuente<select id="font">${opt(fonts,fonts.indexOf(q.font))}</select></label>
 <label>Efecto<select id="fx">${opt(effects,q.fx)}</select></label></div>
 <div class="swatches">${['#ffffff','#fff5d8','#ffcf51','#fb8169','#7cf0c3','#10161c'].map(color=>`<button data-color="${color}" aria-label="Color ${color}" style="background:${color}"></button>`).join('')}<input id="color" type="color" value="${q.color}" aria-label="Color personalizado"></div>
 ${range('size','Tamaño',2,42,.2)}
 <div class="line">${[['bold','B'],['italic','I'],['outline','Borde'],['box','Fondo']].map(([k,l])=>`<button class="${q[k]?'active':''}" data-toggle="${k}" aria-pressed="${q[k]}" aria-label="${({bold:'Negrita',italic:'Cursiva'})[k]||l}">${l}</button>`).join('')}</div>
 <div class="line" style="margin-top:10px"><button id="layer" class="${q.behind?'active':''}">${q.behind?'Detrás':'Delante'}</button><button id="maskLink">Ajustar capa</button></div>
 <details><summary style="margin-top:12px;cursor:pointer">Animación y posición</summary>${range('speed','Efecto · segundos',.1,4,.1)}${range('opacity','Opacidad · %',5,100)}${range('x','Horizontal',0,1,.01)}${range('y','Vertical',0,1,.01)}</details>
 <details><summary>Previsualizar efectos de texto</summary><div id="textPreviews" class="previewGrid"></div></details><p>Arrastra el texto en la vista previa. Elige Capas para colocarlo detrás de una persona.</p>
 ${cap?'<button class="wide" id="applyStyle">Usar estilo en todos los subtítulos</button>':''}
 <div class="line" style="margin-top:10px"><button id="duplicate">Duplicar</button><button id="deleteText" class="danger">Eliminar</button></div>`;
 $('copy').onfocus=()=>{pause();checkpoint()};
 $('copy').oninput=e=>{q.text=e.target.value;const seg=$('trackBody').querySelector('[data-seg].active');if(seg){seg.title=q.text;seg.firstChild.textContent=q.text}render();let el=ui.parentElement.querySelector('.item.active b');if(el)el.textContent=q.text};
 $('begin').onchange=$('end').onchange=()=>{let start=+$('begin').value,end=+$('end').value;
  if(start<0||end>length()+.001||end-start<.02){notify('Revisa el inicio y el fin dentro del video.');panelText();return}
  checkpoint();q.start=start;q.end=end;tidy();pick(q.id)
 };
 mountTextPreviews(q);
 $('font').onchange=e=>{checkpoint();q.font=fonts[+e.target.value];render()};
 $('fx').onchange=e=>{checkpoint();q.fx=+e.target.value;seek(q.start).then(()=>{if(!playing)play()})};
 $('color').onfocus=checkpoint;$('color').oninput=e=>{q.color=e.target.value;render()};
 all('[data-color]').forEach(b=>b.onclick=()=>{checkpoint();q.color=b.dataset.color;$('color').value=q.color;render()});
 all('[data-toggle]').forEach(b=>b.onclick=()=>{checkpoint();let k=b.dataset.toggle;q[k]=!q[k];b.classList.toggle('active',q[k]);b.setAttribute('aria-pressed',q[k]);render()});
 all('[data-prop]').forEach(b=>{b.onpointerdown=checkpoint;b.onkeydown=e=>{if(!e.repeat)checkpoint()};b.oninput=()=>{let k=b.dataset.prop;q[k]=+b.value;$('value'+k).textContent=q[k];render()}});
 $('layer').onclick=()=>{checkpoint();q.behind=!q.behind;refresh()};
 $('maskLink').onclick=()=>selectTab('matte');
 $('duplicate').onclick=()=>{checkpoint();let a={...q,id:uid(),y:clamp(q.y-.12,.08,.93)};if(q.end<length()-.1){a.start=q.end;a.end=Math.min(length(),q.end+q.end-q.start);a.y=q.y}list.push(a);tidy();pick(a.id)};
 $('deleteText').onclick=erase;
 if(cap)$('applyStyle').onclick=()=>{checkpoint();for(let a of list)for(let k of Object.keys(capStyle))a[k]=q[k];render();notify('Estilo aplicado a toda la pista.')};
}
function panelMask(){
 const ui=$('maskUI'),q=sel();
 if(!layers().includes(q)){ui.innerHTML='<p>Añade o selecciona un texto para empezar.</p>';return}
 ui.innerHTML=`<label>Texto<select id="maskTarget">${layers().map(a=>`<option value="${a.id}" ${q===a?'selected':''}>${esc(a.text.slice(0,52))}</option>`).join('')}</select></label>
 <div class="line"><button id="front" class="${!q.behind?'active':''}">Delante</button><button id="behind" class="${q.behind?'active':''}">Detrás</button></div>`;
 $('maskTarget').onchange=e=>{selected=e.target.value;let a=sel();seek(a.start+Math.min(.5,(a.end-a.start)/2));refresh()};
 for(let k of ['front','behind'])$(k).onclick=()=>{checkpoint();q.behind=k==='behind';refresh()};
 if(isDemo()){ui.insertAdjacentHTML('beforeend','<p>El ejemplo tiene una silueta animada independiente. Importa tu video para trazar el contorno y marcar su movimiento.</p>');return}
 ui.insertAdjacentHTML('beforeend',`<h3>Máscara compartida</h3><div class="line"><button id="ellipse">Óvalo</button><button id="draw" class="${drawShape?'active':''}">${drawShape?'Cerrar contorno':'Trazar a mano'}</button></div>
 ${drawShape?'<p>Toca alrededor de la persona y cierra con tres puntos o más. Un trazado nuevo reemplaza la forma de todas las marcas. Para ajustar solo esta posición, cancela y mueve los vértices.</p><div class="line"><button id="unpoint">Quitar punto</button><button id="cancelTrace">Cancelar</button></div>':''}
 <p>En cada momento clave, mueve el contorno. Se animan el centro y cada vértice entre marcas. Al reproducir se ocultan las guías.</p>
 <label><input type="checkbox" id="follow" ${q.follow?'checked':''}> Mover el texto con la máscara</label>
 <button class="wide" id="key">◇ Marcar posición actual</button>
 <div id="keys">${state.mask.keys.map((k,i)=>`<div class="line" style="margin-top:6px"><button data-go="${i}">${stamp(k.t)}</button><button class="danger" data-remove="${i}">Quitar</button></div>`).join('')}</div>`);
 $('follow').onchange=e=>{checkpoint();q.follow=e.target.checked;render()};
 $('ellipse').onclick=()=>{checkpoint();state.mask.shape='ellipse';drawShape=false;refresh()};
 $('key').onclick=()=>{checkpoint();putKey(maskAt(t));refresh()};
 $('draw').onclick=()=>{
  pause();if(!drawShape){drawShape=true;drawPoints=[];refresh();return}
  if(drawPoints.length<3)return notify('Faltan puntos.');
  checkpoint();
  let x=drawPoints.map(p=>p.x),y=drawPoints.map(p=>p.y),cx=(Math.min(...x)+Math.max(...x))/2,cy=(Math.min(...y)+Math.max(...y))/2,w=Math.max(.01,Math.max(...x)-Math.min(...x)),h=Math.max(.01,Math.max(...y)-Math.min(...y));
  for(const key of state.mask.keys)delete key.points;
  state.mask.shape='polygon';state.mask.points=drawPoints.map(p=>({x:(p.x-cx)/w,y:(p.y-cy)/h}));putKey({x:cx,y:cy,w,h});drawShape=false;q.behind=true;refresh()
 };
 if(drawShape){$('unpoint').onclick=()=>{drawPoints.pop();render()};$('cancelTrace').onclick=()=>{drawShape=false;refresh()}}
 all('[data-go]').forEach(b=>b.onclick=()=>seek(state.mask.keys[b.dataset.go].t));
 all('[data-remove]').forEach(b=>b.onclick=()=>{checkpoint();state.mask.keys.splice(+b.dataset.remove,1);refresh()});
}
function point(e){const r=canvas.getBoundingClientRect();return {x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)}}
canvas.onpointerdown=e=>{
 if(exporting||drag)return;pause();const p=point(e);canvas.setPointerCapture(e.pointerId);
 if(tab==='matte'&&!isDemo()){
  if(drawShape){drawPoints.push(p);render();return}
  const m=maskAt(t);let i=handles(m).findIndex(a=>Math.hypot((p.x-a.x)*canvas.clientWidth,(p.y-a.y)*canvas.clientHeight)<16);
  checkpoint();drag={p,m,i:i<0?0:i}
 }else{
  const hit=[...bounds].reverse().find(b=>Math.abs(b.x-p.x*canvas.width)<b.w*.55&&Math.abs(b.y-p.y*canvas.height)<b.h*.6);
  if(!hit)return;selected=hit.id;const q=sel();checkpoint();drag={p,q,x:q.x,y:q.y};tab=state.words.includes(q)?'words':'captions';refresh()
 }
};
function coalescePointer(move){
 let pending,job;
 const flush=()=>{cancelAnimationFrame(job);job=0;const e=pending;pending=null;if(e)move(e)};
 return Object.assign(e=>{pending=e;if(!job)job=requestAnimationFrame(flush)},{flush})
}
canvas.onpointermove=coalescePointer(e=>{
 if(!drag)return;let p=point(e),dx=p.x-drag.p.x,dy=p.y-drag.p.y;
 if(drag.q){drag.q.x=clamp(drag.x+dx,0,1);drag.q.y=clamp(drag.y+dy,0,1)}
 else{let m={...drag.m},i=drag.i;
  if(!i){m.x=clamp(m.x+dx,0,1);m.y=clamp(m.y+dy,0,1)}
  else if(state.mask.shape==='polygon'){
   m.points=[...(m.points??state.mask.points)];
   m.points[i-1]={x:(p.x-m.x)/m.w,y:(p.y-m.y)/m.h}
  }
  else if(i===1)m.w=clamp(Math.abs(p.x-m.x)*2,.015,2);else m.h=clamp(Math.abs(p.y-m.y)*2,.015,2);
  putKey(m)
 }render()
});
canvas.onlostpointercapture=()=>{canvas.onpointermove.flush();if(drag){drag=null;projectChanged();refresh()}};
function panelLayout(){
 $('formats').innerHTML=presets.map(([l,n],i)=>`<button data-fmt="${i}" class="${state.ratio===i?'active':''}"><b>${l}</b><span>${n}</span></button>`).join('');
 all('[data-fmt]').forEach(b=>b.onclick=()=>{checkpoint();state.ratio=+b.dataset.fmt;refresh()});
 for(const k of ['fit','panX','panY','bg']){$(k).value=state[k];$(k).onfocus=checkpoint;$(k).oninput=e=>{state[k]=k.startsWith('pan')?+e.target.value:e.target.value;render()}}
 $('resetLayout').onclick=()=>{checkpoint();state.panX=state.panY=50;refresh()}
}
function tracks(){
 const n=length()||1;let width=+$('zoom').value;$('trackBody').style.width=width*100+'%';
 const step=Math.max(.1,n/(Math.max(2,$('trackBody').clientWidth/75)));
 let unit=[.1,.2,.5,1,2,5,10,15,30,60,120,300,600,1800,3600].find(v=>v>=step)||step;
 let markers='';for(let i=0;i<n;i+=unit)markers+=`<span style="left:${i*100/n}%">${unit<1?stamp(i):stamp(i).slice(0,-3)}</span>`;
 $('ruler').innerHTML=markers;
 for(const [list,id] of [[state.clips,'videoRow'],[state.words,'textRow'],[state.captions,'capRow'],[state.narration,'audioRow']]){
  let start=0;$(id).innerHTML=list.map(q=>{
   const src=q.src&&sources.get(q.src),a=src?start:q.start,d=src?q.b-q.a:q.end-q.start;start+=d;
   const label=src?(q.look&&q.look.kind!=='none'?'✦ '+src.name:src.name):q.audio?narrationSources.get(q.audio)?.name||'Audio':q.text;
   return `<button class="seg ${src?.image?'photo ':''}${selected===q.id?'active':''}" data-seg="${q.id}" title="${esc(label)}" style="left:${a*100/n}%;width:${d*100/n}%;${src?'background-image:url('+src.thumb+')':''}"><span>${esc(label)}</span></button>`
  }).join('')
 }
 let elapsed=0;
 for(const [i,c] of state.clips.slice(0,-1).entries()){
  elapsed+=c.b-c.a;
  const kind=c.transition?.kind||'cut',btn=document.createElement('button');
  const name=transitions.find(([k])=>k===kind)?.[1]||'Corte';
  btn.className='joinClip'+(kind==='cut'?'':' applied');btn.type='button';
  btn.style.left=(elapsed*100/n)+'%';btn.dataset.join=String(i);
  btn.title='Transición '+(i+1)+' → '+(i+2)+' · '+name;
  btn.setAttribute('aria-label',btn.title);btn.textContent=kind==='cut'?'+':'⋈';
  btn.onclick=()=>{if(!loading&&!exporting){pause();selected=c.id;void seek(offsetOf(c)+c.b-c.a);selectTab('effects')}};
  $('videoRow').append(btn)
 }
}
let scrub=null;
const clock=e=>clamp((e.clientX-$('trackBody').getBoundingClientRect().left)/$('trackBody').offsetWidth*length(),0,length());
$('trackBody').onpointerdown=e=>{
 if(exporting||e.target.closest('[data-join]'))return;pause();let seg=e.target.closest('[data-seg]'),q=seg?find(seg.dataset.seg):null;
 $('trackBody').setPointerCapture(e.pointerId);
 let pos=clock(e);if(q){selected=q.id;tab=q.audio?'audioPane':q.src?'media':state.words.includes(q)?'words':'captions'}
 scrub={q,pos,a:q?.start,b:q?.end,moved:false};
 if(q&&!q.src&&!q.audio){let r=seg.getBoundingClientRect();scrub.edge=r.width<36?0:e.clientX-r.left<11?-1:r.right-e.clientX<11?1:0}
 seek(pos);if(q)refresh()
};
$('trackBody').onpointermove=coalescePointer(e=>{
 if(!scrub)return;
 const {q,a,b,pos,edge}=scrub,at=clock(e),d=at-pos;
 if(!q||q.src||q.audio){seek(at);return}
 if(!scrub.moved){if(Math.abs(d)*$('trackBody').offsetWidth/length()<3)return;checkpoint();scrub.moved=true}
 if(edge===-1)q.start=rnd(clamp(a+d,0,b-.05));
 else if(edge===1)q.end=rnd(clamp(b+d,a+.05,length()));
 else{q.start=rnd(clamp(a+d,0,length()-(b-a)));q.end=rnd(q.start+b-a)}
 const seg=$('trackBody').querySelector('[data-seg].active');
 if(seg){seg.style.left=q.start*100/length()+'%';seg.style.width=(q.end-q.start)*100/length()+'%'}
 seek(at)
});
$('trackBody').onlostpointercapture=()=>{$('trackBody').onpointermove.flush();if(scrub?.moved){tidy();projectChanged();refresh()}scrub=null};
$('zoom').oninput=tracks;for(let id of ['less','more'])$(id).onclick=()=>{$('zoom').value=+$('zoom').value+(id==='more'?.5:-.5);tracks()};
$('pane').addEventListener('click',e=>{const button=e.target.closest('[data-id]');if(button)pick(button.dataset.id)});
$('title').onfocus=checkpoint;$('title').oninput=e=>{state.name=e.target.value.trim()||'Mi proyecto'};$('title').onchange=e=>{e.target.value=state.name};
function refresh(){
 if(exporting)return;
 sizePreview();fitCanvas();
 $('title').value=state.name;$('ratio').innerHTML=icon('frame')+' '+layout()[0];$('total').textContent=stamp(length());volume(state.volume);
 all('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));all('#pane section').forEach(el=>el.classList.toggle('show',el.id===(tab==='videoFx'?'effects':tab)));
 $('wordEditor').innerHTML=$('cueEditor').innerHTML=$('cutTools').innerHTML=$('maskUI').innerHTML='';
 if(['words','captions'].includes(tab))panelText();else if(tab==='media')panelMedia();else if(tab==='matte')panelMask();else if(tab==='effects'||tab==='videoFx')panelEffects();else if(tab==='audioPane')panelAudio();else panelLayout();
 tracks();render();historyBtns();$('del').disabled=!sel();$('export').disabled=loading||!length()
}
window.addEventListener('resize',()=>{if(!document.body.classList.contains('atHome')){fitCanvas();tracks()}});
window.addEventListener('keydown',e=>{
 if(atHome()||exporting||$('popup').open)return;
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();void saveActive(true);return}
 if(e.target.closest('input,textarea,select,[contenteditable]'))return;
 if(e.metaKey||e.ctrlKey){if(['z','y'].includes(e.key.toLowerCase())){e.preventDefault();$(e.shiftKey||e.key==='y'?'redo':'undo').click()}return}
 if(e.code==='Space'){e.preventDefault();togglePlay()}
 else if(e.key==='Delete')erase();else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(t+(e.key==='ArrowLeft'?-1:1)/state.fps)}
 else if(e.key.toLowerCase()==='s')split()
});
