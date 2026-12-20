'use strict';
// Speech preview uses only voices reported local by the device.
// Narration buffers are scheduled against each clip's play clock and mixed into export.
const narrationSources=new Map(),narrationNodes=new Set();
let voiceText='',voiceURI='',voiceRate=1,voicePitch=1,voiceReading=false;
const speech=window.speechSynthesis;
function stopVoice(){if(voiceReading){speech?.cancel();voiceReading=false}if($('voiceStop'))$('voiceStop').disabled=true}
function stopNarration(){for(const n of narrationNodes){try{n.stop()}catch{}}narrationNodes.clear()}
function startNarration(at,span){
 stopNarration();if(!audio||!master||span<=0)return;
 const clock=audio.currentTime;
 for(const q of state.narration){
  const begin=Math.max(at,q.start),end=Math.min(at+span,q.end),src=narrationSources.get(q.audio);
  if(!src||end<=begin)continue;
  const offset=q.offset+begin-q.start,duration=Math.min(end-begin,src.buffer.duration-offset);if(duration<=0)continue;
  const n=audio.createBufferSource(),g=audio.createGain();n.buffer=src.buffer;g.gain.value=q.gain;n.connect(g);g.connect(master);
  n.onended=()=>{narrationNodes.delete(n);n.disconnect();g.disconnect()};narrationNodes.add(n);n.start(clock+begin-at,offset,duration)
 }
}
async function readNarration(file){
 if(file.size>40*1024*1024)throw Error('El audio supera 40 MB. Divídelo antes de importarlo.');
 enableAudio();const buffer=await audio.decodeAudioData(await file.arrayBuffer());
 if(!Number.isFinite(buffer.duration)||buffer.duration<.05||buffer.duration>600)throw Error('El audio debe durar entre 0,05 segundos y 10 minutos.');
 return {name:file.name,size:file.size,buffer}
}
$('audioPick').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||exporting)return;
 if(!length())return notify('Importa un video primero.');
 pause();const project=state,at=t;try{
  const data=await readNarration(f);if(project!==state||exporting)return;
  const start=at>=length()-.05?0:at,id=uid();narrationSources.set(id,data);checkpoint();
  const q={id:uid(),audio:id,start:rnd(start),end:rnd(Math.min(length(),start+data.buffer.duration)),offset:0,gain:1};
  state.narration.push(q);selected=q.id;tab='audioPane';refresh();notify('Audio añadido al montaje y a la exportación.')
 }catch(e){notify('No se pudo abrir el audio. '+e.message)}
};
function voiceOptions(){
 const select=$('voiceSelect');if(!select)return;
 const voices=(speech?.getVoices()||[]).filter(v=>v.localService).sort((a,b)=>Number(b.lang.startsWith('es'))-Number(a.lang.startsWith('es'))||a.lang.localeCompare(b.lang)||a.name.localeCompare(b.name));
 if(!voices.some(v=>v.voiceURI===voiceURI))voiceURI=voices[0]?.voiceURI||'';
 select.replaceChildren(...voices.map(v=>new Option(v.name+' · '+v.lang,v.voiceURI)));
 if(!voices.length)select.add(new Option('Sin voces locales disponibles',''));
 select.value=voiceURI;select.disabled=!voices.length;$('voicePlay').disabled=!voices.length;$('voiceAvailability').textContent=voices.length?'Voces locales disponibles: '+voices.length:'Instala una voz en el sistema operativo o importa una narración de audio.';
}
speech?.addEventListener?.('voiceschanged',voiceOptions);
function panelAudio(){
 const ui=$('audioUI'),q=state.narration.find(a=>a.id===selected);
 ui.innerHTML='<h3>Texto a voz · escuchar</h3><label>Texto<textarea id="voiceText" maxlength="2500" rows="4">'+esc(voiceText)+'</textarea></label><button id="useCaptions" class="wide">Usar subtítulos del proyecto</button><label>Voz<select id="voiceSelect"></select></label><small id="voiceAvailability"></small><div class="line"><label>Velocidad<input id="voiceRate" type="range" min=".5" max="2" step=".1" value="'+voiceRate+'"></label><label>Tono<input id="voicePitch" type="range" min=".5" max="2" step=".1" value="'+voicePitch+'"></label></div><div class="line"><button id="voicePlay">▶ Escuchar</button><button id="voiceStop" disabled>Detener</button></div><p>La síntesis del dispositivo sirve para comprobar texto, ritmo y pronunciación. Para incluir una voz en el video, importa su WAV, MP3 u otro audio compatible.</p><h3>Pista de audio</h3><button class="wide primary" id="addNarration">Importar narración o música</button><div id="audioList">'+state.narration.map(a=>'<button data-id="'+a.id+'" class="item '+(a===q?'active':'')+'"><b>'+esc(narrationSources.get(a.audio)?.name||'Audio')+'</b><small>'+stamp(a.start)+' – '+stamp(a.end)+'</small></button>').join('')+'</div>'+
 (q?'<label>Inicio en montaje · s<input type="number" id="audioStart" min="0" step=".01" value="'+q.start+'"></label><label>Inicio del audio original · s<input type="number" id="audioOffset" min="0" step=".01" value="'+q.offset+'"></label><label>Duración · s<input type="number" id="audioDuration" min=".05" step=".01" value="'+rnd(q.end-q.start)+'"></label><label>Volumen de la pista<input type="range" id="audioGain" min="0" max="2" step=".05" value="'+q.gain+'"></label><button id="audioRemove" class="wide danger">Eliminar audio</button>':'');
 voiceOptions();
 $('voiceText').oninput=e=>voiceText=e.target.value;$('voiceSelect').onchange=e=>{stopVoice();voiceURI=e.target.value};
 $('voiceRate').oninput=e=>voiceRate=+e.target.value;$('voicePitch').oninput=e=>voicePitch=+e.target.value;
 $('useCaptions').onclick=()=>{$('voiceText').value=voiceText=state.captions.map(q=>q.text).join(' ').slice(0,2500)};
 $('voicePlay').onclick=()=>{
  const voice=speech?.getVoices().find(v=>v.localService&&v.voiceURI===voiceURI);
  if(!voice||!voiceText.trim())return notify('Escribe un texto y elige una voz disponible.');
  pause();const u=new SpeechSynthesisUtterance(voiceText);u.voice=voice;u.lang=voice.lang;u.rate=voiceRate;u.pitch=voicePitch;
  u.onend=()=>{voiceReading=false;if($('voiceStop'))$('voiceStop').disabled=true};
  u.onerror=e=>{if(voiceReading&&e.error!=='interrupted'&&e.error!=='canceled')notify('El dispositivo no pudo reproducir esa voz.');u.onend()};
  voiceReading=true;$('voiceStop').disabled=false;speech.speak(u)
 };
 $('voiceStop').onclick=stopVoice;$('addNarration').onclick=()=>$('audioPick').click();
 if(q){
  const apply=()=>{
   const start=+$('audioStart').value,offset=+$('audioOffset').value,duration=+$('audioDuration').value,max=narrationSources.get(q.audio).buffer.duration;
   if(![start,offset,duration].every(Number.isFinite)||start<0||offset<0||duration<.05||offset+duration>max+.001||start+duration>length()+.001){notify('El intervalo queda fuera del video o del audio.');panelAudio();return}
   pause();checkpoint();Object.assign(q,{start:rnd(start),offset:rnd(offset),end:rnd(start+duration)});tracks();render()
  };
  for(const id of ['audioStart','audioOffset','audioDuration'])$(id).onchange=apply;
  $('audioGain').onpointerdown=()=>{pause();checkpoint()};$('audioGain').onkeydown=e=>{if(!e.repeat){pause();checkpoint()}};$('audioGain').oninput=e=>q.gain=+e.target.value;
  $('audioRemove').onclick=erase;
 }
}
