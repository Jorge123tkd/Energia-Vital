import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
const output=process.env.RUNNER_TEMP+'/vidcut';
await mkdir(output,{recursive:true});
const context=await browser.newContext({viewport:{width:1320,height:850},acceptDownloads:true});
const page=await context.newPage();
let errors=[];page.on('pageerror',e=>{console.log('ERROR',e.stack);errors.push(e.message)});
page.on('console',msg=>{if(msg.type()==='warning')console.log('Browser warning',msg.text().slice(0,300))});
page.setDefaultTimeout(12000);
try{
 const base=new URL('../dist/evpro/vidcut/',import.meta.url);
 const read=name=>readFile(new URL(name,base),'utf8');
 const css=await read('vidcut.css');
 let html=(await read('index.html')).replace('<link href="vidcut.css?v=1222a" rel="stylesheet">',()=>'<style>'+css+'</style>');
 const icons=[['favicon-32.png','image/png',32],['favicon.svg','image/svg+xml',32],['apple-touch-icon.png','image/png',180]];
 async function verifyIcons(embedded){
  const check=await page.evaluate(async()=>{
   const links=[...document.querySelectorAll('link[rel=icon],link[rel=apple-touch-icon]')];
   return Promise.all(links.map(async link=>{
    const image=new Image();image.src=link.href;await image.decode();
    const c=document.createElement('canvas').getContext('2d');
    c.drawImage(image,0,0,32,32);
    const pixels=c.getImageData(0,0,32,32).data;
    let mint=0;
    for(let i=0;i<pixels.length;i+=4)if(pixels[i]<160&&pixels[i+1]>210&&pixels[i+2]>165&&pixels[i+3]>200)mint++;
    return [link.rel,link.href.startsWith('data:'),image.naturalWidth,image.naturalHeight,mint>85]
   }))
  });
  assert.deepEqual(check,icons.map(([name,mime,size])=>[size===180?'apple-touch-icon':'icon',embedded,size,size,true]))
 }
 // Serve the web assets from one synthetic origin. file: URLs are opaque to canvas.
 const serve=async route=>{
  const name=new URL(route.request().url()).pathname.slice(1);
  if(!/^[a-z0-9.-]+$/.test(name))return route.abort();
  await route.fulfill({path:new URL(name,base).pathname})
 };
 await page.route('https://vidcut.test/**',serve);
 await page.goto('https://vidcut.test/index.html');
 await verifyIcons(false);
 // Visibility must be independent from the version of the external stylesheet.
 await page.waitForSelector('#newProj');
 for(const [width,height] of [[1320,850],[390,844],[320,680],[844,390]]){
  await page.setViewportSize({width,height});
  const visibility=async (home)=>assert.deepEqual(await page.evaluate(()=>[
   ...['#home','#stage','#rail','#timeline','header'].map(s=>!!document.querySelector(s).getClientRects().length),
   document.documentElement.scrollWidth<=innerWidth+1
  ]),[home,!home,!home,!home,!home,true]);
  await visibility(true);await page.click('#example');await visibility(false);
  await page.click('#homeBtn');await visibility(true)
 }
 await page.setViewportSize({width:1320,height:850});
 await page.evaluate(()=>document.querySelector('link[rel=stylesheet]').disabled=true);
 await page.click('#example');assert.equal(await page.isVisible('#home'),false);
 await page.click('#homeBtn');assert.equal(await page.isVisible('#stage'),false);
 await page.evaluate(()=>document.querySelector('link[rel=stylesheet]').disabled=false);
 await page.click('#example');await page.click('nav [data-tab=effects]');
 assert.equal(await page.locator('[data-transition]').count(),22);
 await page.click('[data-transition=chalk]');
 await page.click('#splitForTransition');
 assert.equal(await page.evaluate(()=>state.clips[0].transition.kind),'chalk');
 await page.click('[data-group=Formas]');assert.equal(await page.locator('[data-transition]:visible').count(),6);
 await page.click('[data-transition=star]');
 const splitPixels=await page.evaluate(async()=>{
  await seek(state.clips[0].b);
  const withShape=canvas.toDataURL('image/png'),tr=state.clips[0].transition;
  delete state.clips[0].transition;render();const plain=canvas.toDataURL('image/png');
  state.clips[0].transition=tr;render();return withShape!==plain
 });
 assert.ok(splitPixels,'a shape is visible even across a split of the same source');
 await page.waitForTimeout(750);await page.screenshot({path:output+'/formas.png'});
 await page.click('#removeTransition');assert.equal(await page.locator('[data-join].applied').count(),0);
 await page.click('#videoRow [data-join="0"]');
 await page.click('[data-transition=wipe]');
 assert.ok(await page.isVisible('[data-join].applied'));
 await page.click('#undo');assert.ok(!await page.isVisible('[data-join].applied'));
 await page.click('#redo');assert.ok(await page.isVisible('[data-join].applied'));
 await page.click('nav [data-tab=audioPane]');
 await page.evaluate(()=>{
  const voices=[['Clara','es-CU',true],['Ana','es-MX',false],['John','en-US',true]];
  speechSynthesis.getVoices=()=>voices.map(([name,lang,localService])=>({name,lang,localService,voiceURI:name}));
  voiceOptions()
 });
 assert.equal(await page.locator('#voiceSelect option').count(),2);
 await page.check('#voiceOnline');await page.fill('#voiceFilter','español');
 assert.equal(await page.locator('#voiceSelect option').count(),2);
 await page.selectOption('#voiceStyle','1');assert.equal(await page.inputValue('#voiceRate'),'1.2');
 await page.uncheck('#voiceOnline');assert.equal(await page.locator('#voiceSelect option').count(),1);
 await page.route('https://vidcut.test/admin',r=>r.fulfill({contentType:'text/html',body:'Bonaire'}));
 await page.click('#backEditor');await page.waitForURL('https://vidcut.test/admin');
 await page.goto('https://vidcut.test/index.html');
 await page.waitForSelector('.openSaved');await page.click('.openSaved');
 await page.waitForSelector('[data-join].applied');
 await page.click('#homeBtn');await page.click('#backSite');await page.waitForURL('https://vidcut.test/admin');
 console.log('PASS Home and workspace separated, responsive widths, stale CSS, transition joins, saved edits, voice privacy and both Admin buttons');

 await page.unroute('https://vidcut.test/**',serve);
 for(const [name,mime] of icons){
  const bytes=await readFile(new URL(name,base));
  html=html.replace('href="'+name+'"','href="data:'+mime+';base64,'+bytes.toString('base64')+'"')
 }
 const standalone=output+'/EV-Pro-VidCut.html';
 for(const tag of html.matchAll(/<script src="(\w+\.js)\?v=1222a"><\/script>/g)){
  const src=await read(tag[1]);html=html.replace(tag[0],()=>'<script>\n'+src.replace(/<\/script/gi,'<\\/script')+'\n</script>')
 }
 assert.equal(html.includes('script src'),false);
 await writeFile(standalone,html);
 await page.goto(pathToFileURL(standalone).href);
 assert.equal(await page.evaluate(()=>typeof window.Mediabunny?.CanvasSource),'function');
 await verifyIcons(true);
 console.log('PASS VidCut favicon SVG, PNG and Apple home icon in web and portable output');
 await page.waitForSelector('#home .emptyProjects');
 assert.ok(!await page.isVisible('#stage'));
 await page.screenshot({path:output+'/inicio.png'});
 await page.setViewportSize({width:390,height:844});await page.click('#newProj');
 await page.fill('#projectName','  ');await page.click('#submitProject');
 assert.ok(await page.isVisible('#projectForm'));
 await page.fill('#projectName','Energía en casa');await page.fill('#description','Primera entrega del reel');
 await page.selectOption('#projectRatio','1');await page.selectOption('#projectFPS','60');await page.selectOption('#projectFit','contain');
 await page.screenshot({path:output+'/nuevo-movil.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&$('popup').scrollWidth<=$('popup').clientWidth+1));
 await page.click('#submitProject');await page.waitForSelector('#stage');
 await page.waitForFunction(()=>!dirty&&session.version===1);
 assert.deepEqual(await page.evaluate(()=>[state.clips.length,state.words.length,state.name,state.ratio,state.fit,state.fps,state.resolution]),[0,0,'Energía en casa',1,'contain',60,1080]);
 await page.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=180;c.height=90;
  c.getContext('2d').fillRect(0,0,180,90);
  await importFiles([new File([await new Promise(r=>c.toBlob(r))],'portada.png',{type:'image/png'})])
 });
 await page.click('#export');assert.equal(await page.inputValue('#fps'),'60');assert.equal(await page.inputValue('#resolution'),'1080');
 await page.click('#popup [data-close]');await page.click('#next');
 assert.ok(await page.evaluate(()=>Math.abs(t-1/60)<.0001));
 await page.click('nav [data-tab=words]');await page.click('#addText');await page.fill('#copy','Guardado sin salir');
 await page.waitForFunction(()=>!dirty&&session.version>1);
 await page.reload();await page.waitForSelector('.openSaved');
 await page.screenshot({path:output+'/inicio-movil.png'});
 assert.equal(await page.locator('.openSaved').count(),1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.setViewportSize({width:1320,height:850});
 await page.click('#newProj');await page.fill('#projectName','Segundo montaje');await page.click('#submitProject');
 await page.click('#homeBtn');await page.waitForFunction(()=>document.querySelectorAll('.openSaved').length===2);
 await page.screenshot({path:output+'/recientes.png'});
 await page.fill('#projectSearch','ENTREGA');assert.equal(await page.locator('.openSaved').count(),1);
 await page.click('.openSaved');await page.waitForSelector('#stage');
 assert.deepEqual(await page.evaluate(()=>[state.name,state.description,state.words[0]?.text,state.ratio,state.clips.length,mediaAsset(state.library[0]).name,undo.length]),['Energía en casa','Primera entrega del reel','Guardado sin salir',1,1,'portada.png',0]);
 await page.click('#file');await page.click('#settings');await page.fill('#projectName','Reel actualizado');await page.selectOption('#projectFPS','144');await page.click('#submitProject');
 await page.click('#homeBtn');await page.waitForSelector('[aria-label="Continuar Reel actualizado"]');
 await page.click('[aria-label="Eliminar Segundo montaje"]');await page.click('#popup [data-close]');
 assert.equal(await page.locator('.openSaved').count(),2);
 await page.click('[aria-label="Eliminar Segundo montaje"]');await page.click('#confirm');await page.waitForFunction(()=>document.querySelectorAll('.openSaved').length===1);
 await page.click('.openSaved');await page.waitForSelector('#stage');
 assert.deepEqual(await page.evaluate(()=>[state.name,state.fps,state.clips.length]),['Reel actualizado',144,1]);
 await page.click('#homeBtn');await page.waitForSelector('#home');
 console.log('PASS new mobile project, FPS defaults, autosave, reload with local photo and text, search, edit, isolation, cancel and delete');
 await page.click('#example');
 await page.waitForTimeout(350);
 await page.screenshot({path:output+'/vidcut.png'});
 assert.deepEqual(errors,[]);
 await page.click('#play');await page.waitForTimeout(450);await page.click('#play');
 assert.equal(await page.evaluate(()=>t>2.3&&!playing),true);
 console.log('PASS demo scene, transport');
 await page.evaluate(async()=>{
  const temp=document.createElement('canvas');temp.width=480;temp.height=270;
  const c=temp.getContext('2d'),stream=temp.captureStream(25),ac=new AudioContext(),osc=ac.createOscillator(),dest=ac.createMediaStreamDestination();
  osc.connect(dest);osc.start();stream.addTrack(dest.stream.getAudioTracks()[0]);
  const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus'}),parts=[];
  rec.ondataavailable=e=>parts.push(e.data);
  const done=new Promise(resolve=>rec.onstop=resolve);
  rec.start();for(let i=0;i<55;i++){c.fillStyle='#224455';c.fillRect(0,0,480,270);c.fillStyle='#ff9900';c.fillRect(160+i*2,12,74,245);await new Promise(r=>setTimeout(r,40))}
  rec.stop();await done;osc.stop();await ac.close();stream.getTracks().forEach(x=>x.stop());
  const dt=new DataTransfer();dt.items.add(new File(parts,'original.webm',{type:'video/webm'}));window.originalFile=dt.files[0];document.querySelector('#pick').files=dt.files;document.querySelector('#pick').dispatchEvent(new Event('change'))
 });
 await page.getByText('original.webm',{exact:true}).first().waitFor();
 await page.waitForFunction(()=>!loading);
 await page.evaluate(()=>seek(.9));await page.click('#split');assert.equal(await page.locator('#videoRow [data-seg]').count(),2);
 await page.click('#undo');assert.equal(await page.locator('#videoRow [data-seg]').count(),1);
 await page.click('nav [data-tab=words]');await page.click('#addText');await page.fill('#copy','Sol');
 await page.click('#layer');await page.click('#maskLink');await page.click('#key');
 await page.evaluate(()=>seek(1.7));await page.click('#key');
 assert.equal(await page.locator('#keys [data-go]').count(),2);
 await page.click('#draw');
 for(const [x,y] of [[.38,.05],[.62,.05],[.62,.92],[.38,.92]]){
  const r=await page.locator('#screen').boundingBox();await page.mouse.click(r.x+r.width*x,r.y+r.height*y)
 }
 await page.click('#draw');assert.equal(await page.evaluate(()=>state.mask.points.length),4);
 const box=await page.locator('#screen').boundingBox();
 await page.mouse.move(box.x+.38*box.width,box.y+.05*box.height);await page.mouse.down();
 await page.mouse.move(box.x+.49*box.width,box.y+.18*box.height,{steps:4});await page.mouse.up();
 const shape=()=>page.evaluate(()=>[.9,1.3,1.7].map(time=>handles(maskAt(time))[1].x));
 const [a,b,c]=await shape();
 assert.ok(Math.abs(a-.38)<.01&&Math.abs(c-.49)<.01&&Math.abs(b-(a+c)/2)<.005);
 await page.click('nav [data-tab=captions]');
 await page.setInputFiles('#srt',{name:'texto.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:00,200 --> 00:00:01,900\nEnergía para hoy')});
 await page.waitForFunction(()=>state.captions.length===1);await page.fill('#copy','Texto corregido');
 const srt=page.waitForEvent('download');await page.click('#outSrt');assert.ok((await readFile(await (await srt).path(),'utf8')).includes('Texto corregido'));
 console.log('PASS import, split, undo, title behind person, polygon mask, two keyframes and corrected SRT');
 await page.click('#file');const saved=page.waitForEvent('download');await page.click('#saveProj');
 const projectFile=await saved;
 await page.click('#file');await page.setInputFiles('#project',await projectFile.path());
 await page.waitForSelector('#relink');
 await page.evaluate(()=>document.querySelector('#relink').dispatchEvent(new Event('change')));
 assert.equal(await page.textContent('#trouble'),'Falta original.webm');
 await page.evaluate(()=>{
  const dt=new DataTransfer();dt.items.add(window.originalFile);
  const input=document.querySelector('#relink');
  input.files=dt.files;input.dispatchEvent(new Event('change'))
 });
 await page.waitForFunction(()=>!document.querySelector('#popup').open);
 assert.deepEqual(await shape(),[a,b,c]);
 assert.equal(await page.evaluate(()=>state.captions[0].text),'Texto corregido');
 console.log('PASS offline HTML, keyframed polygon vertices, project save, reopen and original video relink');
 // Exercise the same rendering path used by export, not just the thumbnails.
 await page.click('nav [data-tab=media]');await page.evaluate(()=>seek(.9));await page.click('#split');
 await page.click('nav [data-tab=effects]');
 assert.equal(await page.locator('canvas[data-demo-transition]').count(),22);
 await page.click('[data-transition=chalkRing]');await page.evaluate(()=>seek(.86));
 assert.ok(await page.evaluate(()=>[...edgeFrames.values()].some(x=>x.frame)));
 await page.click('[data-group="Clásicas"]');
 await page.click('[data-transition=black]');
 await page.waitForFunction(()=>state.clips[0].transition?.kind==='black');
 const result=await page.evaluate(async()=>{
  await seek(.89);const d=ctx.getImageData(8,8,1,1).data;return [...d]
 });assert.ok(result[0]<10&&result[1]<10&&result[2]<10,'transition really darkens the canvas');
 await page.click('nav [data-tab=videoFx]');await page.selectOption('#effectClip',await page.evaluate(()=>state.clips[0].id));
 assert.equal(await page.locator('[data-look]').count(),16);
 await page.click('[data-look=prism]');
 await page.fill('#lookAmount','63');await page.locator('#lookAmount').dispatchEvent('change');
 assert.deepEqual(await page.evaluate(()=>state.clips[0].look),{kind:'prism',amount:63});
 await page.screenshot({path:output+'/efectos.png'});
 await page.click('#resetLook');await page.click('#undo');
 assert.equal(await page.evaluate(()=>state.clips[0].look.amount),63);
 await page.click('#redo');assert.equal(await page.evaluate(()=>!!state.clips[0].look),false);
 await page.click('#chromaTools summary');await page.check('#chromaEnabled');
 await page.evaluate(async()=>{$('chromaColor').value='#224455';$('chromaColor').dispatchEvent(new Event('input'));await seek(.3)});
 const keyed=await page.evaluate(()=>[...ctx.getImageData(10,10,1,1).data]);
 assert.ok(Math.abs(keyed[0]-16)<6&&Math.abs(keyed[1]-21)<6&&Math.abs(keyed[2]-28)<6,'chroma reveals canvas background');
 await page.click('nav [data-tab=audioPane]');
 assert.equal(await page.locator('#voiceSelect').count(),1);await page.click('#useCaptions');assert.equal(await page.inputValue('#voiceText'),'Texto corregido');
 // PCM audio created here, never a customer video or recorded voice.
 const hz=16000,n=hz,wav=Buffer.alloc(44+n*2);
 wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(hz,24);wav.writeUInt32LE(hz*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)wav.writeInt16LE(Math.round(8000*Math.sin(2*Math.PI*660*i/hz)),44+i*2);
 await page.evaluate(async bytes=>{
  const d=new DataTransfer();d.items.add(new File([new Uint8Array(bytes)],'narracion.wav',{type:'audio/wav'}));window.narrationFile=d.files[0];await seek(0);
  const input=$('audioPick');input.files=d.files;input.dispatchEvent(new Event('change'))
 },Array.from(wav));
 await page.waitForFunction(()=>state.narration.length===1);
 assert.equal(await page.locator('#audioRow .seg').count(),1);
 await page.click('#play');await page.waitForFunction(()=>narrationNodes.size>0);await page.click('#play');
 await page.click('#file');const savedWithAudio=page.waitForEvent('download');await page.click('#saveProj');const savedAudio=await savedWithAudio;
 await page.click('#file');await page.setInputFiles('#project',await savedAudio.path());await page.waitForSelector('#relink');
 await page.evaluate(()=>{
  const dt=new DataTransfer();dt.items.add(window.originalFile);dt.items.add(window.narrationFile);
  const input=$('relink');input.files=dt.files;input.dispatchEvent(new Event('change'))
 });
 await page.waitForFunction(()=>!$('popup').open);
 assert.equal(await page.evaluate(()=>state.narration.length),1);
 assert.equal(await page.evaluate(()=>state.clips[0].transition.kind),'black');
 assert.equal(await page.evaluate(()=>state.clips[0].key.color),'#224455');
 console.log('PASS animated transition pixels, effective chroma, voice controls, narration scheduler and both originals relinked');
 await page.click('nav [data-tab=layout]');await page.click('[data-fmt="1"]');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);await page.screenshot({path:output+'/mobile.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.setViewportSize({width:1320,height:850});
 for(const [format,res] of [[1,720],[0,1080],[3,1440]]){
  await page.click('[data-fmt="'+format+'"]');await page.click('#export');
  await page.selectOption('#resolution',String(res));await page.selectOption('#container',{label:'WebM'});
  await page.click('#encode');
  await page.locator('#getVideo,#retryExport').waitFor({timeout:65000});assert.ok(await page.locator('#getVideo').count(),await page.innerText('#popup'));
  const d=page.waitForEvent('download');await page.click('#getVideo');const file=await d;
  const path=output+'/'+res+'.webm';await file.saveAs(path);
  const video=await browser.newPage();
  await video.goto(pathToFileURL(path).href);await video.waitForFunction(()=>document.querySelector('video')?.videoWidth>0);
  const size=await video.evaluate(()=>{const v=document.querySelector('video');return [v.videoWidth,v.videoHeight]});await video.close();
  assert.deepEqual(size,format===1?[720,1280]:format===0?[1920,1080]:[1440,1440]);console.log('PASS playback of exported file',size);
  await page.click('#popup [data-close]')
 }
 // Import a mixed batch into a blank timeline and test the actual bins and relink UI.
 await page.evaluate(async()=>{
  replace(fresh());selectTab('media');
  const surface=document.createElement('canvas');surface.width=160;surface.height=90;
  const brush=surface.getContext('2d');brush.fillStyle='#cb301a';brush.fillRect(0,0,160,90);
  window.photoFile=new File([await new Promise(r=>surface.toBlob(r))],'foto.png',{type:'image/png'});
  const d=new DataTransfer();
  for(const f of [window.narrationFile,window.photoFile,window.originalFile,new File(['bad'],'corrupta.png',{type:'image/png'})])d.items.add(f);
  $('pick').files=d.files;$('pick').dispatchEvent(new Event('change'))
 });
 await page.waitForFunction(()=>!loading&&state.library.length===3);
 assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#clips details')].map(x=>[x.dataset.kind,x.querySelectorAll('.asset').length])),[['image',1],['video',1],['audio',1]]);
 assert.match(await page.textContent('#importNote'),/corrupta.png/);
 for(const [button,input,kind] of [['addImages','imagePick','image'],['addVideos','videoPick','video'],['addAudio','audioPick','audio']]){
  const pick=page.waitForEvent('filechooser');await page.click('#'+button);
  const which=await pick;
  assert.equal(await which.element().getAttribute('id'),input);assert.ok(which.isMultiple());
  assert.ok((await which.element().getAttribute('accept')).startsWith(kind+'/*'));await which.setFiles([])
 }
 assert.deepEqual(await page.evaluate(()=>[...ctx.getImageData(20,20,1,1).data].slice(0,3)),[203,48,26]);
 await page.fill('#photoSeconds','0.5');await page.press('#photoSeconds','Tab');
 await page.waitForFunction(()=>state.clips[0].b===.5);
 await page.click('[data-kind=image] .ico');
 assert.equal(await page.locator('#videoRow [data-seg]').count(),3);
 await page.click('#undo');assert.equal(await page.locator('#videoRow [data-seg]').count(),2);
 await page.click('#videoRow [data-join="0"]');
 await page.click('[data-transition=chalk]');await page.evaluate(()=>seek(.5));
 const halves=await page.evaluate(()=>[.1,.9].map(x=>[...ctx.getImageData(canvas.width*x,canvas.height*.35,1,1).data]));
 assert.ok(halves[0][0]<90&&halves[1][0]>170,'video and photo visible in the chalk wipe');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(650);
 await page.screenshot({path:output+'/tiza-movil.png'});
 assert.ok(await page.evaluate(()=>$('pane').scrollWidth<=$('pane').clientWidth+1));
 await page.setViewportSize({width:1320,height:850});
 await page.click('nav [data-tab=videoFx]');await page.click('[data-look=film]');
 await page.click('#file');const allSaved=page.waitForEvent('download');await page.click('#saveProj');
 const allFile=await allSaved;
 await page.click('#file');await page.setInputFiles('#project',await allFile.path());await page.waitForSelector('#relink');
 await page.evaluate(()=>{
  const d=new DataTransfer();for(const f of [window.originalFile,window.photoFile,window.narrationFile])d.items.add(f);
  $('relink').files=d.files;$('relink').dispatchEvent(new Event('change'))
 });
 await page.waitForFunction(()=>!$('popup').open);
 assert.deepEqual(await page.evaluate(()=>[state.clips.length,state.clips[0].b,state.narration.length,libraryIDs(state).length]),[2,.5,1,3]);
 assert.deepEqual(await page.evaluate(()=>[state.clips[0].transition.kind,state.clips[0].look.kind]),['chalk','film']);
 console.log('PASS 22 transition options, 15 adjustable clip looks, split, two-source chalk pixels, undo/redo, saved file and relink');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.screenshot({path:output+'/medios-movil.png'});
 await page.setViewportSize({width:1320,height:850});await page.screenshot({path:output+'/medios.png'});
 console.log('PASS mixed import, three filters, still pixels, duration, reuse, failure isolation, relinking and mobile width');
 const thumbRGB=await page.evaluate(async()=>{
  const im=document.querySelector('[data-kind="image"] img');await im.decode();
  const c=document.createElement('canvas').getContext('2d');c.drawImage(im,0,0);
  return [...c.getImageData(10,10,1,1).data]
 });
 assert.ok(thumbRGB[0]>185&&thumbRGB[1]<60&&thumbRGB[2]<45,'thumbnail shows the actual photo');
 async function deliver(kind,ext,fps=30){
  await page.click('#export');await page.click('[data-output="'+kind+'"]');
  await page.selectOption('#container',ext);
  if(kind==='video'){
   assert.deepEqual(await page.locator('#fps option').allTextContents(),['30 FPS','60 FPS','144 FPS']);
   await page.selectOption('#fps',String(fps));
   if(fps===144)await page.screenshot({path:output+'/export.png'});
  }
  await page.click('#encode');
  await page.locator('#getVideo,#retryExport').waitFor({timeout:65000});
  assert.ok(await page.locator('#getVideo').count(),await page.innerText('#popup'));
  const down=page.waitForEvent('download');await page.click('#getVideo');const file=await down;
  const suffix=ext.split('-')[0];assert.ok(file.suggestedFilename().endsWith('.'+suffix));
  const path=output+(await page.evaluate(()=>state.clips.length)?'/mix-':'/sound-')+fps+'.'+suffix;await file.saveAs(path);await page.click('#popup [data-close]');
  return path
 }
 for(const [ext,fps] of [['webm',60],['webm',144],['mkv',30]]){
  const path=await deliver('video',ext,fps);
  await page.evaluate(()=>{const node=document.createElement('input');node.type='file';node.id='inspect';node.hidden=true;document.body.append(node)});
  await page.setInputFiles('#inspect',path);
  const report=await page.evaluate(async()=>{
   const input=new MB.Input({source:new MB.BlobSource($('inspect').files[0]),formats:[MB.MATROSKA,MB.WEBM]});
   const video=await input.getPrimaryVideoTrack(),sound=await input.getPrimaryAudioTrack();
   let count=0,last=0;for await(const packet of new MB.EncodedPacketSink(video).packets()){last=packet.timestamp;count++}
   const data={count,last,sound:!!sound,seconds:length()};input.dispose();$('inspect').remove();return data
  });
  assert.equal(report.count,Math.ceil(report.seconds*fps-1e-7));assert.ok(Math.abs(report.last-(report.count-1)/fps)<.002);assert.equal(report.sound,true);
  console.log('PASS downloaded',ext,fps,'FPS verified',report)
 }
 for(const ext of ['png','jpg','webp']){
  const bytes=await readFile(await deliver('photo',ext));
  assert.ok(ext==='png'?bytes.subarray(1,4).toString()==='PNG':ext==='jpg'?bytes.readUInt16BE(0)===0xffd8:bytes.subarray(8,12).toString()==='WEBP')
 }
 const mixed=await readFile(await deliver('audio','wav'));
 assert.equal(mixed.subarray(0,4).toString(),'RIFF');
 assert.ok(mixed.length>2*48000*4);
 for(const at of [.2,1.5]){
  const part=mixed.subarray(Math.floor(at*48000)*4,Math.floor(at*48000)*4+8000);
  assert.ok(part.some(x=>x!==0),'mixed sound missing at '+at)
 }
 assert.equal((await readFile(await deliver('audio','ogg'))).subarray(0,4).toString(),'OggS');
 const mp4=await readFile(await deliver('video','mp4-vp9',30));assert.equal(mp4.subarray(4,8).toString(),'ftyp');
 const localConversion=await page.evaluate(async()=>{
  const wave=await convertLocal(window.narrationFile,true);
  const webm=await convertLocal(window.originalFile,false);
  const converted=await source(webm);const duration=converted.duration;releaseAsset(converted);
  return [wave.size,webm.size,duration]
 });
 assert.ok(localConversion[0]>1000&&localConversion[1]>1000&&localConversion[2]>1.8);
 console.log('PASS MP4 VP9, local PCM and WebM container conversion',localConversion);
 await page.evaluate(async()=>{
  const current=JSON.parse(JSON.stringify(state));
  const video=current.clips.find(c=>sources.get(c.src).video);
  delete current.library;current.clips=[video];current.narration=[];
  validate(current,[{id:video.src,name:'original.webm',size:window.originalFile.size}]);
  await seek(.25)
 });
 await page.click('#export');await page.selectOption('#container','webm');await page.selectOption('#fps','144');await page.click('#encode');
 await page.click('#stopExport');await page.waitForFunction(()=>!exporting&&!$('popup').open);
 assert.ok(await page.evaluate(()=>Math.abs(t-.25)<.001&&canvas.height===720));
 console.log('PASS legacy reference validation and cancel/restore');
 await page.evaluate(async()=>{replace(fresh());await importFiles([window.narrationFile])});
 assert.deepEqual(await page.evaluate(()=>[state.clips.length,state.narration.length,length()]),[0,1,1]);
 await page.click('#play');await page.waitForFunction(()=>playing&&t>0);await page.click('#play');
 assert.ok((await readFile(await deliver('audio','wav'))).length>=192000);
 console.log('PASS PNG, JPEG, WebP, stereo WAV, Ogg Opus, audio-only project and preview');
 // Synthetic 550 Hz, 16 kHz mono MP3, generated with FFmpeg.
 await page.evaluate(()=>replace(fresh()));
 await page.setInputFiles('#audioPick',{name:'tono.mp3',mimeType:'audio/mpeg',buffer:Buffer.from('SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/8zjEABUoinwXWBAAfptwP+/7/v+/7/w/G5fGIYdhrDOGuSBpZd8yGMxjMYyCAwEAC6IcpAMDAwMDAwMHwACAIBjB8/wxKdAf4OO7+j3+jIA++sCHNAP8CO5/o9/+D4Pg+oKwFYIIBAGBAID/8zjEChdpQq2fj6ACAA3idf/hfEh+PdWgsbkKoPEKawDjIoEDTPRG5oAvYIYscoXMLmJn/IqRUyLxe/8hozIuUmhzhzv/yiRUipkXiLGP8qEgaEoS/4NCUJA0JQl/+HSt///+TLk0UdBgAGD/8zjECxggfhwB38AAoAFT5MAhAaDAlwLowS0IeMCADPDBCQEMwBkKsM0fRdzPlBd0wzYKTMIGBCTACgC4wDUBYMBZAFjABAAku0DCq9vdv6bL9FNnd+5btNn/1U/f6abv/oX///3cm5qRNor/8zjECRPofhwA5/agxhgEMKgEyAGjZ6xOzIU7EqzAiA18wyp+HMUbEMTAbAUAw+ZCikFy8GCwFB0N1QOfeotv9PZqps7tHet3sv/6q/u9tl//1Ur///ysUcCshT+HQJEQOAkRTAosjDvWTIT/8zjEGBlqhhAA7+qg/EyZTIwqMBKNBwIeTY5QLUmGWAB1UA1cQUb4AyEAxCCwAQSFuBrq/Qfbtq1trbXq69ftt21dv0Nbft227//+c6v19ep/z0hZpo77l9t9////uzUZd1py1S/QGDpjcPH/8zjEERO4fhwA5/agryBnRbqeJiBgxobYYuM79GRHiBxgkgKCb7NGfKpjpcYEIqLNBV86tqmz9Fs9qot7l/at2i3/6q//Rb//V9z///7UfyVw4IQAMt+kMYBwA6GBGAVRgjwN0YJCFQGBMAH/8zjEIRZAfhwBX8AAMYAmDDmXPrEBm3QucYZQE5GDuAdhgBABOYBiApmAwgH5EAJp3ms6v7/Dn+m7/+nnlu/Z/1f3em0BAUAAADAYDAcDgcCgDw+MQT8WMDLFIEQzoXCCdwIhAy9MUqkBtFD/8zjEJx5ydp5fk6AAHOPAa0UAwUNf8DBBABhgnwPQ/8MSDIDGCUB2f/kYLkIgWBzCc//ykOYRAyHMJwvf//kUJw2JgnDYuGh////8uGh8wND5gaHzA0P//9QZIDjKHmYJSckgEzNarVq1a9//8zjEDBTAdpg/zBgCNVpiIIIgdVFUGoinsB0ZGQCrhEDQMug0DQawaBnEQNAriIGeIuIgZBXBoSgq4RAyCoaiIFQVdFQVDWVBV2JQ1wVdrDXKu5JMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqo=','base64')});
 await page.waitForFunction(()=>!loading&&state.narration.length===1&&length()>.2);
 assert.equal(await page.locator('[data-kind=audio] .asset').count(),1);
 console.log('PASS standalone MP3 import with no video');
 await page.evaluate(async()=>{
  replace({...fresh(),name:'Recuperación multimedia'});
  await importFiles([window.photoFile,window.originalFile,window.narrationFile]);await seek(.32)
 });
 await page.click('#homeBtn');await page.waitForSelector('[aria-label="Continuar Recuperación multimedia"]');
 await page.reload();await page.click('[aria-label="Continuar Recuperación multimedia"]');await page.waitForSelector('#stage');
 assert.deepEqual(await page.evaluate(()=>[state.library.map(id=>mediaAsset(id).kind),state.clips.length,state.narration.length,Math.round(t*100)]),[['image','video','audio'],2,1,32]);
 await page.click('#play');await page.waitForFunction(()=>playing&&narrationNodes.size>0);await page.click('#play');
 console.log('PASS reopen after reload with mixed local originals and playhead');
 // Background cursor saves do not scan media keys or regenerate the card.
 const fast=await page.evaluate(async()=>{
  const stats={reads:0,previews:0,edits:0};
  const save=projectTx,preview=projectPreview;
  projectTx=(stores,...args)=>{if(stores.includes('originals'))stats.reads++;if(stores.includes('edits'))stats.edits++;return save(stores,...args)};
  projectPreview=()=>{stats.previews++;return preview()};
  try{await seek(.62);await saveActive();return stats}finally{projectTx=save;projectPreview=preview}
 });
 assert.deepEqual(fast,{reads:0,previews:0,edits:0});
 await page.selectOption('#quality','360');
 assert.deepEqual(await page.evaluate(()=>[Math.min(canvas.width,canvas.height),state.resolution,dirty]),[360,720,false]);
 await page.selectOption('#quality','');
 const still=await page.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=4000;c.height=3000;
  const file=new File([await new Promise(r=>c.toBlob(r,'image/jpeg'))],'grande.jpg',{type:'image/jpeg'});
  const a=await readPhoto(file);
  try{
   exporting=true;await originalStill(a);
   return [a.width,a.height,a.image.width,a.image.height,a.frame.width,a.frame.height]
  }finally{releaseStill();exporting=false;releaseAsset(a)}
 });
 assert.deepEqual(still,[4000,3000,1280,960,4000,3000]);
 console.log('PASS cursor-only transaction, 360p playback, proxy and full-resolution still',still);
 // Two tabs must never silently overwrite each other's edits.
 await page.evaluate(()=>seek(.67));
 await page.waitForFunction(()=>!dirty&&Math.abs(session.time-.67)<.001);
 const other=await context.newPage();other.setDefaultTimeout(9000);
 await other.goto(pathToFileURL(standalone).href);
 await other.click('[aria-label="Continuar Recuperación multimedia"]');await other.waitForSelector('#stage');
 assert.equal(await other.evaluate(()=>Math.round(t*100)),67);
 await page.fill('#title','Edición principal');await page.click('#homeBtn');
 await page.waitForSelector('[aria-label="Continuar Edición principal"]');
 await other.fill('#title','Cambio simultáneo');await other.click('#homeBtn');
 await other.waitForSelector('#leaveAnyway');await other.click('#leaveAnyway');
 await other.waitForSelector('[aria-label="Continuar Edición principal"]');
 await other.close();
 console.log('PASS pause position autosave and two-tab conflict protection');
 // A six-video project must not keep six media pipelines active.
 await page.click('[aria-label="Continuar Edición principal"]');await page.waitForSelector('#stage');
 const pool=await page.evaluate(async()=>{
  const file=state.library.map(mediaAsset).find(a=>a.video).file;
  replace(fresh());await importFiles(Array(6).fill(file));
  const attached=()=>state.clips.filter(c=>mediaAsset(c.src).video.hasAttribute('src')).length;
  const measure=[state.clips.length,attached()];
  for(const i of [5,2,0]){await seek(offsetOf(state.clips[i])+.25);measure.push(attached(),active.video.readyState>=2,Math.abs(active.video.currentTime-.25)<.02)}
  return measure
 });
 assert.deepEqual(pool,[6,2,2,true,true,2,true,true,2,true,true]);
 console.log('PASS six clips, two attached videos and accurate seeks',pool);
 await page.click('#homeBtn');
 // A restricted browser must let users download an edit without claiming it was saved.
 const limited=await browser.newPage();limited.setDefaultTimeout(9000);
 await limited.addInitScript(()=>Object.defineProperty(window,'indexedDB',{value:undefined}));
 await limited.goto(pathToFileURL(standalone).href);
 await limited.waitForSelector('#storageNote.warn');
 await limited.click('#newProj');await limited.fill('#projectName','Sin almacenamiento');await limited.click('#submitProject');
 await limited.waitForFunction(()=>$('saveStatus').textContent==='No guardado');
 await limited.click('#homeBtn');await limited.waitForSelector('#backupNow');
 const backup=limited.waitForEvent('download');await limited.click('#backupNow');
 const fallback=JSON.parse(await readFile(await (await backup).path(),'utf8'));
 assert.equal(fallback.state.name,'Sin almacenamiento');await limited.click('#leaveAnyway');await limited.close();
 console.log('PASS unavailable storage warning and portable backup');


 assert.deepEqual(errors,[]);
}finally{await page.screenshot({path:output+'/end.png'}).catch(()=>{});await browser.close()}
