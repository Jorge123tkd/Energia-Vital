'use strict';
// Speech preview keeps network voices off until the user explicitly opts in.
// Narration buffers are scheduled against each clip's play clock and mixed into export.
const narrationSources=new Map(),narrationNodes=new Set();
let voiceText='',voiceURI='',voiceRate=1,voicePitch=1,voiceReading=false;
const speech=window.speechSynthesis;
function stopVoice(){if(voiceReading){speaking=null;voiceReading=false;speech?.cancel()}if($('voiceStop'))$('voiceStop').disabled=true}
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
 enableAudio();let buffer;
 try{buffer=await audio.decodeAudioData(await file.arrayBuffer())}
 catch{
  try{const pcm=await convertLocal(file,true);buffer=await audio.decodeAudioData(await pcm.arrayBuffer())}
  catch{throw Error('No se pudo decodificar el audio. Prueba con MP3, WAV o FLAC.')}
 }
 if(!Number.isFinite(buffer.duration)||buffer.duration<.05||buffer.duration>600)throw Error('El audio debe durar entre 0,05 segundos y 10 minutos.');
 return {kind:'audio',file,name:file.name,size:file.size,buffer}
}
const voiceStyles=[
 ['Natural',1,1],['Reel dinámico',1.2,1.1],['Relato grave',.9,.8],
 ['Documental',.9,.9],['Anuncio',1.1,1.2],['Comedia',1.2,1.5],['Suspenso',.8,.7]
];
let voiceStyle=0,onlineVoices=false,voiceQuery='',voiceList=[],speaking=null;
function resetVoiceSettings(){
 stopVoice();voiceStyle=0;onlineVoices=false;voiceQuery=voiceText=voiceURI='';voiceRate=voicePitch=1
}
function voiceOptions(){
 const select=$('voiceSelect');if(!select)return;
 const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const spanish=v=>/^es\b/i.test(v.lang.replace('_','-'));
 const available=speech?.getVoices()||[];
 voiceList=available.filter(v=>(v.localService||onlineVoices)&&norm(v.name+' '+v.lang+(spanish(v)?' español':'')).includes(norm(voiceQuery.trim())))
  .sort((a,b)=>Number(spanish(b))-Number(spanish(a))||Number(b.localService)-Number(a.localService)||a.lang.localeCompare(b.lang)||a.name.localeCompare(b.name));
 const key=v=>JSON.stringify([v.name,v.lang,v.voiceURI,v.localService]);
 if(!voiceList.some(v=>key(v)===voiceURI))voiceURI=voiceList.length?key(voiceList[0]):'';
 select.replaceChildren(...voiceList.map(v=>new Option(v.name+' · '+v.lang+(v.localService?'':' · En línea'),key(v))));
 if(!voiceList.length)select.add(new Option(voiceQuery?'Sin coincidencias':'Sin voces disponibles',''));
 select.value=voiceURI;select.disabled=$('voicePlay').disabled=!voiceList.length;
 $('voiceAvailability').textContent=voiceList.length?voiceList.filter(spanish).length+' en español · '+voiceList.length+' en total':voiceQuery?'Prueba con otro nombre o idioma.':'Activa voces en línea si están disponibles o instala voces en el dispositivo.';
}
speech?.addEventListener?.('voiceschanged',voiceOptions);
function setupSpeech(){
 $('voiceOnline').checked=onlineVoices;
 $('voiceFilter').value=voiceQuery;
 $('voiceStyle').replaceChildren(...voiceStyles.map(([name],i)=>new Option(name,i)),new Option('Personalizado',-1));
 $('voiceStyle').value=voiceStyle;
 voiceOptions();
 $('voiceText').oninput=e=>{stopVoice();voiceText=e.target.value};
 $('voiceSelect').onchange=e=>{stopVoice();voiceURI=e.target.value};
 $('voiceOnline').onchange=e=>{stopVoice();onlineVoices=e.target.checked;voiceOptions()};
 $('voiceFilter').oninput=e=>{stopVoice();voiceQuery=e.target.value;voiceOptions()};
 $('voiceStyle').onchange=e=>{
  stopVoice();voiceStyle=+e.target.value;if(voiceStyle<0)return;
  const [,rate,pitch]=voiceStyles[voiceStyle];
  $('voiceRate').value=voiceRate=rate;$('voicePitch').value=voicePitch=pitch
 };
 $('voiceRate').oninput=$('voicePitch').oninput=()=>{
  stopVoice();$('voiceStyle').value=voiceStyle=-1;voiceRate=+$('voiceRate').value;voicePitch=+$('voicePitch').value
 };
 $('useCaptions').onclick=()=>{stopVoice();$('voiceText').value=voiceText=state.captions.map(q=>q.text).join(' ').slice(0,2500)};
 $('voicePlay').onclick=()=>{
  const voice=voiceList[$('voiceSelect').selectedIndex];
  if(!voice||(!onlineVoices&&!voice.localService)||!voiceText.trim())return notify('Escribe texto y elige una voz disponible.');
  pause();const u=new SpeechSynthesisUtterance(voiceText);u.voice=voice;u.lang=voice.lang;u.rate=voiceRate;u.pitch=voicePitch;
  u.onend=()=>{if(speaking===u){speaking=null;voiceReading=false;if($('voiceStop'))$('voiceStop').disabled=true}};
  u.onerror=e=>{if(speaking===u&&!['interrupted','canceled'].includes(e.error))notify('Elige otra voz. Esta no se pudo reproducir.');u.onend()};
  speaking=u;voiceReading=true;$('voiceStop').disabled=false;speech.speak(u)
 };
 $('voiceStop').onclick=stopVoice;$('voiceImport').onclick=$('addNarration').onclick=()=>$('audioPick').click()
}
function panelAudio(){
 const ui=$('audioUI'),q=state.narration.find(a=>a.id===selected);
 const voiceTools='<div id="voiceTools"><h3>Texto a voz</h3><label>Texto<textarea id="voiceText" maxlength="2500" rows="4">'+esc(voiceText)+'</textarea></label><button id="useCaptions" class="wide">Usar subtítulos del proyecto</button><label>Buscar por voz o idioma<input type="search" id="voiceFilter" placeholder="Español, es-MX, nombre…"></label><label class="optIn"><input type="checkbox" id="voiceOnline">Mostrar voces en línea</label><small>Al escuchar una voz en línea, el navegador puede enviar el texto al servicio de voz.</small><label>Voz<select id="voiceSelect"></select></label><small id="voiceAvailability"></small><label>Estilo de lectura<select id="voiceStyle"></select></label><div class="line"><label>Velocidad<input id="voiceRate" type="range" min=".5" max="2" step=".1" value="'+voiceRate+'"></label><label>Tono<input id="voicePitch" type="range" min=".5" max="2" step=".1" value="'+voicePitch+'"></label></div><div class="line"><button id="voicePlay">▶ Escuchar</button><button id="voiceStop" disabled>Detener</button></div><p>La vista previa usa las voces del navegador. Para incluir una narración en la exportación, añade el archivo de audio a la pista.</p><button id="voiceImport" class="wide">Añadir narración desde archivo</button></div>';
 ui.innerHTML='<h3>Pista de audio</h3><button class="wide primary" id="addNarration">Importar narración o música</button><div id="audioList">'+state.narration.map(a=>'<button data-id="'+a.id+'" class="item '+(a===q?'active':'')+'"><b>'+esc(narrationSources.get(a.audio)?.name||'Audio')+'</b><small>'+stamp(a.start)+' – '+stamp(a.end)+'</small></button>').join('')+'</div>'+
 (q?'<label>Inicio en montaje · s<input type="number" id="audioStart" min="0" step=".01" value="'+q.start+'"></label><label>Inicio del audio original · s<input type="number" id="audioOffset" min="0" step=".01" value="'+q.offset+'"></label><label>Duración · s<input type="number" id="audioDuration" min=".05" step=".01" value="'+rnd(q.end-q.start)+'"></label><label>Volumen de la pista<input type="range" id="audioGain" min="0" max="2" step=".05" value="'+q.gain+'"></label><button id="audioRemove" class="wide danger">Eliminar audio</button>':'')+voiceTools;
 setupSpeech();
 if(q){
  const apply=()=>{
   const start=+$('audioStart').value,offset=+$('audioOffset').value,duration=+$('audioDuration').value,max=narrationSources.get(q.audio).buffer.duration;
   if(![start,offset,duration].every(Number.isFinite)||start<0||offset<0||duration<.05||offset+duration>max+.001||(state.clips.length&&start+duration>length()+.001)){notify('El intervalo queda fuera del video o del audio.');panelAudio();return}
   pause();checkpoint();Object.assign(q,{start:rnd(start),offset:rnd(offset),end:rnd(start+duration)});tidy();refresh();seek(start)
  };
  for(const id of ['audioStart','audioOffset','audioDuration'])$(id).onchange=apply;
  $('audioGain').onpointerdown=()=>{pause();checkpoint()};$('audioGain').onkeydown=e=>{if(!e.repeat){pause();checkpoint()}};$('audioGain').oninput=e=>q.gain=+e.target.value;
  $('audioRemove').onclick=erase;
 }
}
