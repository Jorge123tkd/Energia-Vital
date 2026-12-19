import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
const output=process.env.RUNNER_TEMP+'/vidcut';
await mkdir(output,{recursive:true});
const page=await browser.newPage({viewport:{width:1320,height:850},acceptDownloads:true});
let errors=[];page.on('pageerror',e=>{console.log('ERROR',e.stack);errors.push(e.message)});
page.setDefaultTimeout(12000);
try{
 await page.goto(new URL('../dist/evpro/vidcut/index.html',import.meta.url).href);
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
  const dt=new DataTransfer();dt.items.add(new File(parts,'original.webm',{type:'video/webm'}));document.querySelector('#pick').files=dt.files;document.querySelector('#pick').dispatchEvent(new Event('change'))
 });
 await page.getByText('original.webm',{exact:true}).first().waitFor();
 await page.waitForFunction(()=>!loading);
 await page.evaluate(()=>seek(.9));await page.click('#split');assert.equal(await page.locator('#videoRow button').count(),2);
 await page.click('#undo');assert.equal(await page.locator('#videoRow button').count(),1);
 await page.click('nav [data-tab=words]');await page.click('#addText');await page.fill('#copy','Sol');
 await page.click('#layer');await page.click('#maskLink');await page.click('#key');
 await page.evaluate(()=>seek(1.7));await page.click('#key');
 assert.equal(await page.locator('#keys [data-go]').count(),2);
 await page.click('#draw');
 for(const [x,y] of [[.38,.05],[.62,.05],[.62,.92],[.38,.92]]){
  const r=await page.locator('#screen').boundingBox();await page.mouse.click(r.x+r.width*x,r.y+r.height*y)
 }
 await page.click('#draw');assert.equal(await page.evaluate(()=>state.mask.points.length),4);
 await page.click('nav [data-tab=captions]');
 await page.setInputFiles('#srt',{name:'texto.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:00,200 --> 00:00:01,900\nEnergía para hoy')});
 await page.waitForFunction(()=>state.captions.length===1);await page.fill('#copy','Texto corregido');
 const srt=page.waitForEvent('download');await page.click('#outSrt');assert.ok((await readFile(await (await srt).path(),'utf8')).includes('Texto corregido'));
 console.log('PASS import, split, undo, title behind person, polygon mask, two keyframes and corrected SRT');
 await page.click('nav [data-tab=layout]');await page.click('[data-fmt="1"]');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);await page.screenshot({path:output+'/mobile.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.setViewportSize({width:1320,height:850});
 for(const [format,res] of [[1,720],[0,1080],[3,1440]]){
  await page.click('[data-fmt="'+format+'"]');await page.click('#export');
  await page.selectOption('#resolution',String(res));await page.selectOption('#container',{label:'WebM'});
  await page.click('#encode');
  await page.locator('#getVideo').waitFor({timeout:20000});
  const d=page.waitForEvent('download');await page.click('#getVideo');const file=await d;
  const path=output+'/'+res+'.webm';await file.saveAs(path);
  const video=await browser.newPage();
  await video.goto(pathToFileURL(path).href);await video.waitForFunction(()=>document.querySelector('video')?.videoWidth>0);
  const size=await video.evaluate(()=>{const v=document.querySelector('video');return [v.videoWidth,v.videoHeight]});await video.close();
  assert.deepEqual(size,format===1?[720,1280]:format===0?[1920,1080]:[1440,1440]);console.log('PASS playback of exported file',size);
  await page.click('#popup [data-close]')
 }
 assert.deepEqual(errors,[]);
}finally{await page.screenshot({path:output+'/end.png'}).catch(()=>{});await browser.close()}
