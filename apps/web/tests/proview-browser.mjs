import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFile,mkdir} from 'node:fs/promises';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
try{
 if(process.env.EV_VISUAL_EVIDENCE)await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});
 {
 const weather=await browser.newPage({viewport:{width:1360,height:800},reducedMotion:'no-preference'});
 const issues=[];weather.on('pageerror',e=>issues.push(e.message));
 weather.setDefaultTimeout(9000);
 await weather.goto('http://127.0.0.1:5173/proview/index.html');
 const q=s=>weather.locator(s);
 await q('#material').selectOption('ev.proview.taller.oficina@1');await q('#add').click();
 await q('#fitSelection').click();
 await q('#cameraAz').evaluate(el=>{el.value='180';el.dispatchEvent(new Event('input'))});
 await q('#workspaceSettings').click();await q('#ambientMode').selectOption('night');await q('#workspaceSettings').click();
 const canvas=q('#gpuDrawing');
 const sample=()=>canvas.evaluate(el=>{
  if(el.hidden)throw Error('GPU unavailable '+document.querySelector('#info')?.textContent+' '+document.querySelector('#status')?.textContent);
  const gl=el.getContext('webgl2'),bytes=new Uint8Array(el.width*el.height*4);
  gl.readPixels(0,0,el.width,el.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  let luma=0,warm=0;
  for(let i=0;i<bytes.length;i+=4){luma+=bytes[i]+bytes[i+1]+bytes[i+2];if(bytes[i]>180&&bytes[i]>bytes[i+2]+40)warm++}
  return {luma,warm,error:gl.getError()}
 });
 const shot=async key=>{if(process.env.EV_VISUAL_EVIDENCE)await q('#viewportSurface').screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/light-'+key+'.png'})};
 const before=await sample();
 await q('#addBulb').click();
 const after=await sample();console.log('Lighting unlit / lit',before,after);
 assert.ok(after.luma>before.luma&&after.warm>before.warm);
 await shot('office');
 await q('#workspaceSettings').click();await q('#ambientLamps').uncheck();
 assert.ok((await sample()).luma<after.luma);
 await q('#ambientMode').selectOption('rain');await q('#workspaceSettings').click();
 const wet=await sample();assert.equal(wet.error,0);
 assert.equal(await q('#weatherOverlay').isVisible(),false);
 await weather.waitForFunction(()=>{const c=document.querySelector('#gpuDrawing'),url=c.toDataURL();const last=window.previousRain;window.previousRain=url;return last&&last!==url});
 await shot('rain');
 await q('#workspaceSettings').click();await q('#ambientMode').selectOption('sunny');await q('#ambientMode').selectOption('night');
 assert.ok(await q('#ambientLamps').isChecked());assert.equal((await sample()).error,0);
 assert.deepEqual(issues,[]);await weather.close();
 console.log('PASS real GPU, lit office, switch, depth rain animation, daytime and automatic night reset');
 }
 {
  const workshop=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}}),errors=[];
  workshop.on('pageerror',e=>{errors.push(e.message);console.log('Workshop error',e.message)});
  workshop.setDefaultTimeout(7500);
  await workshop.goto('http://127.0.0.1:5173/proview/index.html');
  const q=s=>workshop.locator(s);
  const add=async id=>{await q('#material').selectOption('ev.proview.'+id+'@1');await q('#add').click()};
  const shot=async name=>{if(process.env.EV_VISUAL_EVIDENCE)await workshop.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/'+name+'.png'})};
  try{
   assert.equal(await q('#layerList input').count(),0);
   await add('taller.caja');
   await q('#fitSelection').click();
   const r=await q('#drawing').boundingBox();
   await workshop.mouse.click(r.x+r.width*.5,r.y+r.height*.5,{button:'right'});
   await q('[data-act=shape]').click();
   assert.equal(await q('[data-point]').count(),8);
   await q('#fieldTabs [data-page=position]').click();
   assert.ok(await q('#edit [name=x]').isVisible());
   assert.ok(!await q('#edit [name=heightM]').isVisible());
   await q('#fieldTabs [data-page=dimensions]').click();
   assert.ok(await q('#edit [name=heightM]').isVisible());
   assert.ok(!await q('#edit [name=x]').isVisible());
   await q('#pointAxis').selectOption('z');
   const v=await q('[data-point="7"]').boundingBox();
   const before=Number(await q('#edit [name=heightM]').inputValue());
   await workshop.mouse.move(v.x+v.width/2,v.y+v.height/2);await workshop.mouse.down();await workshop.mouse.move(v.x+v.width/2,v.y-58,{steps:4});await workshop.mouse.up();
   assert.ok(Number(await q('#edit [name=heightM]').inputValue())>before,'single vertex increases height');
   await q('#undo').click();assert.equal(Number(await q('#edit [name=heightM]').inputValue()),before);
   await q('#addCenter').click();await q('[data-split]').last().click();
   assert.equal(await q('[data-point]').count(),9);await q('#undo').click();
   await q('#addVertex').click();
   const edge=q('[data-split][data-ends="6,7"]');
   assert.equal(await edge.count(),1);await edge.click({modifiers:['Control'],force:true});
   assert.equal(await q('[data-point]').count(),12);assert.equal(await q('#pointCount').textContent(),'4 de 12 vértices · A selecciona todos');
   await q('#undo').click();assert.equal(await q('[data-point]').count(),8);
   const box=await q('[data-point]').evaluateAll(points=>{
    const r=points.map(p=>p.getBoundingClientRect());return {x:Math.min(...r.map(q=>q.left))-4,y:Math.min(...r.map(q=>q.top))-4,right:Math.max(...r.map(q=>q.right))+4,bottom:Math.max(...r.map(q=>q.bottom))+4}
   });
   await q('#boxSelect').click();
   await workshop.mouse.move(box.x,box.y);await workshop.mouse.down();await workshop.mouse.move(box.right,box.bottom,{steps:5});await workshop.mouse.up();
   assert.equal(await q('#pointCount').textContent(),'8 de 8 vértices · A selecciona todos');
   await q('#splitEdges').click();
   assert.equal(await q('[data-point]').count(),20);await shot('mesh-vertices');await q('#undo').click();
   await q('#pointGroup').selectOption('faceX');
   await q('#shapeKind').selectOption('half');assert.equal(await q('#pointGroup').inputValue(),'point');assert.equal(await q('[data-point]').count(),26);
   await q('[data-widen="0"][data-ratio="1.1"]').click();
   await shot('workshop-half');
   await q('#shapeKind').selectOption('cone');assert.equal(await q('[data-point]').count(),25);
   await q('#endForm').click();await q('#quickButton').click();await q('[data-act=scale]').click();
   assert.ok(await q('[data-size-grip]').count()>=8);
   const grip=await q('[data-size-grip="7"]').boundingBox();
   const originalSize=await q('#edit [name=lengthM]').inputValue();
   await workshop.mouse.move(grip.x+6,grip.y+6);await workshop.mouse.down();await workshop.mouse.move(grip.x+6,grip.y-60,{steps:4});await workshop.mouse.up();
   const size=Number(await q('#edit [name=lengthM]').inputValue());
   assert.ok(size!==Number(originalSize)&&size>Number(originalSize)*.4,'foreshortened grip must remain usable');
   await q('#undo').click();assert.equal(await q('#edit [name=lengthM]').inputValue(),originalSize);
   await q('#edit [name=rz]').fill('37');await q('#edit [name=rz]').blur();
   await q('#fitSelection').click();
   const centers=await q('[data-size-grip]').evaluateAll(els=>Object.fromEntries(els.map(el=>{
    const r=el.getBoundingClientRect();return [el.dataset.sizeGrip,{x:r.x+r.width/2,y:r.y+r.height/2}];
   })));
   const pair=[0,1,2,3].map(i=>[centers[i],centers[7-i]]).map(([a,b])=>({a,b,d:Math.hypot(a.x-b.x,a.y-b.y)})).sort((a,b)=>b.d-a.d)[0];
   const {a,b}=pair;
   await workshop.mouse.move(a.x,a.y);await workshop.mouse.down();
   await workshop.mouse.move(a.x+(a.x-b.x)*.12,a.y+(a.y-b.y)*.12,{steps:5});await workshop.mouse.up();
   const grown=Number(await q('#edit [name=lengthM]').inputValue());
   assert.ok(grown>Number(originalSize)*1.06&&grown<Number(originalSize)*1.16,'rotated corner grows by about 12%');
   assert.equal(await q('#edit [name=rz]').inputValue(),'37');
   await q('#fitSelection').click();await shot('anchored-scale');
   await q('#undo').click();await q('#undo').click();
   await q('#transformMove').click();await q('#quickButton').click();await q('[data-act=new]').click();
   await q('dialog[open] input').fill('Estación');await q('dialog[open] input').press('Enter');
   await add('taller.taquilla');
   await q('#edit [name=x]').fill('5');await q('#edit [name=x]').blur();
   await q('#fitSelection').click();
   await q('#edit [name=lengthM]').fill('6');await q('#edit [name=lengthM]').blur();
   const initialOpenings=await q('#cabinRows .cabin-row').count();
   await q('#cabinLayout').selectOption('door');await q('#cabinSide').selectOption('left');await q('#cabinOffset').press('Home');await q('#cabinAdd').click();
   assert.equal(await q('#cabinRows .cabin-row').count(),initialOpenings+1);
   await q('#cabinLayout').selectOption('window');await q('#cabinOffset').press('End');await q('#cabinAdd').click();
   assert.equal(await q('#cabinRows .cabin-row').count(),initialOpenings+2);
   await q('#cabinRows button[aria-label^="Quitar Puerta"]').last().click();
   assert.equal(await q('#cabinRows .cabin-row').count(),initialOpenings+1);
   await q('#undo').click();assert.equal(await q('#cabinRows .cabin-row').count(),initialOpenings+2);
   await shot('workshop-kiosk');
   await q('#openCabin').click();
   await q('#material').selectOption('ev.proview.electrical.inversor.verde@1');await q('#insertInside').click();
   await q('#insertInside').click();await q('#insertInside').click();
   assert.equal(await q('#objects option').count(),6);
   await shot('workshop-interior');
   await q('#layerStrip button').filter({hasText:'Estación'}).click();
   assert.equal(await q('#objects option').count(),2);
   await q('#layerStrip button').filter({hasText:'Todo'}).click();
   await add('solar.fv.320.demo');
   await q('#edit [name=x]').fill('15');await q('#edit [name=x]').blur();
   await q('#moduleWatts').fill('620');
   assert.equal(Number(await q('#edit [name=lengthM]').inputValue()),2.465);
   await q('#moduleWatts').press('Enter');
   assert.match(await q('#powerReadout').innerText(),/6 × 24/);
   await q('#undo').click();assert.equal(await q('#moduleWatts').inputValue(),'320');
   await q('#redo').click();assert.equal(await q('#moduleWatts').inputValue(),'620');
   await q('#fitSelection').click();await shot('workshop-panel');
   const beforeMounts=await q('#objects option').count();
   await q('#pvNeighbor').click();await q('#pvMiddle').click();
   await q('#frameEdge').selectOption('-y');await q('#pvEnd').click();
   assert.equal(await q('#objects option').count(),beforeMounts+3);
   await shot('workshop-clamps');
   await q('#undo').click();assert.equal(await q('#objects option').count(),beforeMounts+2);
   await add('taller.cable');await q('#workspaceMode').selectOption('shape');
   assert.equal(await q('[data-profile-end]').count(),2);
   assert.deepEqual(errors,[]);
   console.log('PASS vertex drag, curved shapes, layer isolation, open kiosk, indoor equipment and live panel power');
  }catch(e){console.log('Workshop status',await q('#status').textContent(),await q('#info').textContent());await shot('workshop-error');throw e}
  finally{await workshop.close()}
 }

 {
  const shadowTest=await browser.newPage({viewport:{width:1440,height:900}});
  shadowTest.setDefaultTimeout(10000);
  const q=s=>shadowTest.locator(s);
  await shadowTest.goto('http://127.0.0.1:5173/proview/index.html');
  await q('#material').selectOption('ev.proview.civil.urbano.asfalto@1');await q('#add').click();
  for(const [k,v] of [['lengthM','10'],['widthM','8'],['heightM','.6'],['z','.3']]){await q('#edit [name='+k+']').fill(v);await q('#edit [name='+k+']').blur()}
  await q('#fitSelection').click();
  await q('#material').selectOption('ev.proview.civil.exterior.auto@1');
  await q('#addOnSupport').evaluate(b=>b.click());
  await q('#clearSelection').evaluate(b=>b.click());
  await q('[data-camera-view=top]').click();
  const color=()=>q('#gpuDrawing').evaluate(canvas=>{
   const gl=canvas.getContext('webgl2'),p=new Uint8Array(4),s=document.getElementById('drawing').getScreenCTM().a;
   gl.readPixels(Math.round(canvas.width/2),Math.round(canvas.height/2-1.45*s),1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);
   return p[0]+p[1]+p[2];
  });
  await q('#workspaceSettings').click();await q('#showSolarTools').click();
  await q('#sunAzimuth').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input'))});
  const bright=await color();
  await q('#showShadows').check();
  const dark=await color();
  assert.ok(bright>0&&dark<bright*.86,'real shadow on raised pavement '+bright+' / '+dark);
  await q('#sunAzimuth').evaluate(el=>{el.value='180';el.dispatchEvent(new Event('input'))});
  assert.ok(await color()>dark,'sun direction changes the receiving pavement');
  await q('#northNumber').fill('180');await q('#northNumber').blur();
  assert.ok(await color()<bright*.86,'rotating true north must rotate the shadow, with a fixed camera');
  await q('#undo').click();assert.equal(await q('#northNumber').inputValue(),'0');
  await q('[data-camera-view=axon]').click();
  await q('#sunElevation').evaluate(el=>{el.value='26';el.dispatchEvent(new Event('input'))});
  if(process.env.EV_VISUAL_EVIDENCE)await shadowTest.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/workshop-shadows.png'});
  await q('#sunMode').selectOption('cuba');await q('#sunLat').fill('23.1');await q('#sunLon').fill('-82.36');await q('#sunDate').fill('2026-12-18');
  await q('#saveSun').click();await q('#northNumber').fill('64');await q('#northNumber').blur();
  await q('#solarPosition').evaluate(el=>{el.value=23;el.dispatchEvent(new Event('input'))});
  assert.match(await q('#sunStatus').innerText(),/Cuba · salida 07:.*puesta 17:/);
  assert.equal(await q('#sunProgress').inputValue(),'23');
  await q('#sunPlay').click();await shadowTest.waitForFunction(()=>document.getElementById('sunProgress').valueAsNumber>23);
  await q('#solarPause').click();await q('#sunStatus').scrollIntoViewIfNeeded();
  if(process.env.EV_VISUAL_EVIDENCE)await shadowTest.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/cuba-solar.png'});
  console.log('PASS actual GPU shadow on 60 cm pavement',bright,dark);
  await shadowTest.close();
 }
 {
  const {portableEditor}=await import('./proview-portable.mjs');
  const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
  const {join}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const dir=await mkdtemp(join(tmpdir(),'proview-preview-'));
  const file=join(dir,'ProView.html');
  const preview=await browser.newPage({offline:true,viewport:{width:1180,height:820}});
  preview.setDefaultTimeout(7500);
  const errors=[];preview.on('pageerror',err=>{errors.push(err.message);console.log('preview error',err.message.slice(0,150))});
  try{
   await writeFile(file,portableEditor());
   await preview.goto(pathToFileURL(file).href);
   await preview.locator('#workshopDemo').click();
   assert.equal(await preview.locator('#objects option').count(),19);
   assert.equal(await preview.locator('#layerList input').count(),7);
   if(process.env.EV_VISUAL_EVIDENCE)await preview.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/workshop-demo.png'});
   await preview.locator('#layerStrip button').filter({hasText:'Sala técnica'}).click();
   assert.equal(await preview.locator('#objects option').count(),5);
   await preview.locator('#layerStrip button').filter({hasText:'Todo'}).click();
   await preview.locator('#material').selectOption('ev.proview.taller.caja@1');await preview.locator('#add').click();
   await preview.locator('#workspaceMode').selectOption('shape');await preview.locator('#shapeKind').selectOption('cone');
   assert.equal(await preview.locator('[data-point]').count(),25);
   assert.equal(await preview.locator('#studioReview').isVisible(),false);
   assert.deepEqual(errors,[]);
   console.log('PASS portable HTML offline, no Studio connection');
  }finally{await preview.close();await rm(dir,{recursive:true,force:true})}
 }
 // Real Chromium touch input: camera gestures must not edit scene history.
 {
 const touch=await browser.newPage({hasTouch:true,viewport:{width:1180,height:820}});
 const touchErrors=[];touch.on('pageerror',e=>touchErrors.push(e.message));
 await touch.goto('http://127.0.0.1:5173/proview/index.html');
 await touch.locator('#touchCameraMode').waitFor({state:'visible'});
 const cdp=await touch.context().newCDPSession(touch);
 const b=await touch.locator('#drawing').boundingBox();
 const x=Math.round(b.x+b.width*.5),y=Math.round(b.y+b.height*.5);
 const before=await touch.locator('#cameraAz').inputValue();
 assert.ok(await touch.locator('.workspace-bar').evaluate(el=>el.clientHeight<55),'single compact row at tablet width');
 const swipe=async()=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+60,y:y+20}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})};
 await swipe();assert.notEqual(await touch.locator('#cameraAz').inputValue(),before);
 await touch.locator('#touchCameraMode').selectOption('pan');
 const az=await touch.locator('#cameraAz').inputValue(),box=await touch.locator('#drawing').getAttribute('viewBox');
 await swipe();assert.equal(await touch.locator('#cameraAz').inputValue(),az);assert.notEqual(await touch.locator('#drawing').getAttribute('viewBox'),box);
 const scale=()=>touch.locator('#drawing').evaluate(el=>el.getScreenCTM().a);
 const pair=async(type,d,dx=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x-d+dx,y,id:1},{x:x+d+dx,y,id:2}]});
 await touch.locator('#touchCameraMode').selectOption('orbit');
 const firstScale=await scale();
 await pair('touchStart',40);await pair('touchMove',80,20);await pair('touchEnd');
 const zoomed=await scale();
 assert.ok(Math.abs(zoomed/firstScale-2)<.01);
 assert.equal(await touch.locator('#cameraAz').inputValue(),az);
 const beforePan=await touch.locator('#drawing').getAttribute('viewBox');
 await pair('touchStart',60);await pair('touchMove',60,30);await pair('touchEnd');
 assert.notEqual(await touch.locator('#drawing').getAttribute('viewBox'),beforePan);
 await swipe();
 assert.notEqual(await touch.locator('#cameraAz').inputValue(),az);
 for(const key of ['Numpad1','Numpad7','Numpad3','Numpad0']){
  await touch.keyboard.press(key);
  assert.ok(Math.abs((await scale())/zoomed-1)<.001,key+' lost zoom');
 }
 await touch.mouse.move(x+71,y+32);
 const underPointer=()=>touch.locator('#drawing').evaluate((el,p)=>{const t=new DOMPoint(...p).matrixTransform(el.getScreenCTM().inverse());return [t.x,t.y]},[x+71,y+32]);
 const beforeZoom=await underPointer();
 await touch.mouse.wheel(0,-350);await touch.waitForFunction(s=>document.getElementById('drawing').getScreenCTM().a>s,zoomed*1.4);
 const afterZoom=await underPointer();
 assert.ok(Math.hypot(...afterZoom.map((v,i)=>v-beforeZoom[i]))<.001);
 const mouseScale=await scale();
 const mouseAzimuth=await touch.locator('#cameraAz').inputValue();
 await touch.mouse.down();await touch.mouse.move(x+16,y+4,{steps:4});await touch.mouse.up();
 assert.notEqual(await touch.locator('#cameraAz').inputValue(),mouseAzimuth);
 await touch.mouse.down({button:'middle'});await touch.mouse.move(x-10,y-15,{steps:5});await touch.mouse.up({button:'middle'});
 assert.ok(Math.abs((await scale())/mouseScale-1)<.001);
 assert.equal(await touch.locator('#undo').isDisabled(),true);
 // Inspect an offset object from all sides. Selection and camera motion never move it.
 await touch.locator('#material').selectOption('ev.proview.civil.exterior.moto@1');
 await touch.locator('#add').click();
 await touch.locator('#edit [name=x]').fill('15');await touch.locator('#edit [name=x]').blur();
 await touch.locator('#fitSelection').click();
 const centered=async()=>{
  const error=await touch.locator('#drawing').evaluate(svg=>{
   const point=svg.querySelector('[data-transform-gizmo]>circle:last-child');
   const p=new DOMPoint(+point.getAttribute('cx'),+point.getAttribute('cy')).matrixTransform(svg.getScreenCTM()),r=svg.getBoundingClientRect();
   return Math.hypot(p.x-r.left-r.width/2,p.y-r.top-r.height/2);
  });
  assert.ok(error<.15,'off-center target by '+error+'px');
 };
 const closeScale=await scale();
 await centered();await swipe();await centered();
 for(const view of ['top','front','right','back','left','bottom','axon']){
  await touch.locator('#workspaceView').click();await touch.locator('[data-view="'+view+'"]').click();
  await centered();assert.ok(Math.abs((await scale())/closeScale-1)<.001);
 }
 assert.equal(await touch.locator('#edit [name=x]').inputValue(),'15');
 await touch.locator('#workspaceSelect').click();await touch.locator('#clearSelection').click();
 if(process.env.EV_VISUAL_EVIDENCE)await touch.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/touch-motorcycle.png'});
 await touch.touchscreen.tap(x,y);
 assert.notEqual(await touch.locator('#objects').inputValue(),'');
 await touch.locator('#undo').click();
 assert.equal(await touch.locator('#edit [name=x]').inputValue(),'10');
 console.log('PASS touch orbit, two-finger zoom/pan, tap, wheel anchoring and world focus across all presets');
 assert.deepEqual(touchErrors,[]);await touch.close();
 }
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>{if(d.type()==='beforeunload')return d.accept();errors.push('Unexpected browser dialog '+d.type());return d.dismiss()});
 await page.goto('http://127.0.0.1:5173/proview/index.html');
 await page.locator('#leftContextTabs [data-context="all"]').click();await page.locator('#rightContextTabs [data-context="all"]').click();
 await page.locator('#material option').nth(3).waitFor({state:'attached'});
 assert.equal(await page.locator('[data-view="axon"]').getAttribute('aria-pressed'),'true');
 await page.keyboard.press('Numpad1');assert.equal(await page.locator('[data-view="front"]').getAttribute('aria-pressed'),'true');
 await page.keyboard.press('Numpad7');assert.equal(await page.locator('[data-view="top"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#magnet').isEnabled(),true);await page.keyboard.press('Numpad0');
 await page.keyboard.press('s');assert.equal(await page.locator('#transformScale').getAttribute('aria-pressed'),'true');
 await page.keyboard.press('g');assert.equal(await page.locator('#transformMove').getAttribute('aria-pressed'),'true');

 {
 // Full structural assembly uses the same frame planner and isolated scene history.
 const framePage=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const frameErrors=[];framePage.on('pageerror',e=>frameErrors.push(e.message));framePage.on('dialog',d=>d.accept());
 await framePage.goto('http://127.0.0.1:5173/proview/index.html');
 // Object mode exposes the real 'Todas' tab, including planner and export.
 await framePage.locator('#rightContextTabs [data-context="all"]').click();
 await framePage.getByText('Generador de estructura rectangular',{exact:true}).click();
 await framePage.locator('#framePost').selectOption('ev.proview.civil.viga.rectangular@1');
 await framePage.locator('#frameBeam').selectOption('ev.proview.civil.viga.rectangular@1');
 await framePage.locator('#framePlate').selectOption('ev.proview.civil.placa.base4@1');
 await framePage.locator('#frameRoof').selectOption('ev.proview.civil.teja.onda@1');
 await framePage.locator('#framePlanning').getByRole('button',{name:'Previsualizar estructura'}).click();
 assert.match(await framePage.locator('#frameOutput').innerText(),/27 elementos \(13 perfiles, 6 placas, 8 tejas\)/);
 await framePage.locator('#applyFrame').click();
 assert.equal(await framePage.locator('#objects option').count(),28);
 await framePage.locator('#undo').click();assert.equal(await framePage.locator('#objects option').count(),1);
 await framePage.locator('#redo').click();assert.equal(await framePage.locator('#objects option').count(),28);
 const frameDownloadPending=framePage.waitForEvent('download');await framePage.locator('#workspaceFile').click();await framePage.locator('#saveProject').click();
 const frameDesign=JSON.parse(await readFile(await (await frameDownloadPending).path(),'utf8'));
 assert.equal(frameDesign.scene.objects.length,27);
 assert.equal(frameDesign.scene.objects.filter(o=>o.materialRef.id==='ev.proview.civil.placa.base4').length,6);
 assert.equal(frameDesign.scene.objects.filter(o=>o.materialRef.id==='ev.proview.civil.teja.onda').length,8);
 await framePage.locator('#undo').click();
 await framePage.locator('#frameRoofType').selectOption('gable');
 await framePage.locator('#frameSlope').fill('15');
 await framePage.locator('#framePlanning').getByRole('button',{name:'Previsualizar estructura'}).click();
 assert.match(await framePage.locator('#frameOutput').innerText(),/Dos aguas · 15°/);
 assert.match(await framePage.locator('#frameOutput').innerText(),/36 elementos \(18 perfiles, 6 placas, 12 tejas\)/);
 await framePage.locator('#applyFrame').click();
 assert.equal(await framePage.locator('#objects option').count(),37);
 if(process.env.EV_VISUAL_EVIDENCE)await framePage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/frame-gable.png'});
 await framePage.locator('#undo').click();assert.equal(await framePage.locator('#objects option').count(),1);
 await framePage.locator('#frameRoofType').selectOption('shed');
 await framePage.locator('#framePlanning').getByRole('button',{name:'Previsualizar estructura'}).click();
 assert.match(await framePage.locator('#frameOutput').innerText(),/31 elementos \(13 perfiles, 6 placas, 12 tejas\)/);
 await framePage.locator('#applyFrame').click();
 assert.equal(await framePage.locator('#objects option').count(),32);
 assert.deepEqual(frameErrors,[]);
 await framePage.close();
 console.log('PASS modular rectangular assembly with base plates and roof');
 }
 {
 // Independent catalog fixture: dispenser moves on all faces; new pieces render and export.
 const materialsPage=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const materialErrors=[];materialsPage.on('pageerror',e=>materialErrors.push(e.message));materialsPage.on('dialog',d=>d.accept());
 await materialsPage.goto('http://127.0.0.1:5173/proview/index.html');
 await materialsPage.locator('#material').selectOption('ev.proview.civil.contenedor.combustible@1');
 await materialsPage.locator('#add').click();
 await materialsPage.locator('#workspaceMode').selectOption('edit');
 await materialsPage.locator('#rightContextTabs [data-context="appearance"]').click();
 await materialsPage.locator('#visualCustomization summary').click();
 for(const [face,offset] of [['front','50'],['right','100'],['left','0']]){
  await materialsPage.locator('#pumpFace').selectOption(face);
  await materialsPage.locator('#pumpOffset').fill(offset);
  await materialsPage.locator('#pumpOpening').fill('1.5');
  await materialsPage.locator('#applyPump').click();
  assert.equal(await materialsPage.locator('#pumpFace').inputValue(),face);
  assert.equal(await materialsPage.locator('#pumpOffset').inputValue(),offset);
 }
 await materialsPage.locator('#undo').click();
 assert.equal(await materialsPage.locator('#pumpFace').inputValue(),'right');
 await materialsPage.locator('#redo').click();
 assert.equal(await materialsPage.locator('#pumpFace').inputValue(),'left');
 await materialsPage.locator('#pumpFace').selectOption('front');
 await materialsPage.locator('#pumpOffset').fill('50');
 await materialsPage.locator('#applyPump').click();
 await materialsPage.locator('#cameraAz').evaluate(el=>{el.value='300';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await materialsPage.locator('#cameraEl').evaluate(el=>{el.value='20';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await materialsPage.locator('#fitSelection').click();
 if(process.env.EV_VISUAL_EVIDENCE)await materialsPage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/fuel-front-configurable.png'});
 await materialsPage.locator('#rightContextTabs [data-context="geometry"]').click();
 for(const id of ['ev.proview.civil.viga.rectangular','ev.proview.civil.placa.base4','ev.proview.civil.teja.onda']){
  await materialsPage.locator('#material').selectOption(id+'@1');
  await materialsPage.locator('#add').click();
  assert.match(await materialsPage.locator('#materialRef').innerText(),new RegExp(id.replaceAll('.','\\.')));
  if(id==='ev.proview.civil.viga.rectangular'){
   await materialsPage.locator('#profileEndpoints summary').click();
   const a=await Promise.all(['X','Y','Z'].map(async k=>Number(await materialsPage.locator('#profileA'+k).inputValue())));
   for(const [i,k] of ['X','Y','Z'].entries())await materialsPage.locator('#profileB'+k).fill(String(a[i]+(k==='Z'?4:0)));
   await materialsPage.locator('#applyProfileEndpoints').click();
   assert.equal(Number(await materialsPage.locator('#edit [name="lengthM"]').inputValue()),4);
   assert.equal(Number(await materialsPage.locator('#edit [name="ry"]').inputValue()),-90);
   await materialsPage.locator('#undo').click();
   assert.equal(Number(await materialsPage.locator('#edit [name="lengthM"]').inputValue()),6);
   await materialsPage.locator('#redo').click();
   assert.equal(Number(await materialsPage.locator('#edit [name="lengthM"]').inputValue()),4);
   for(const [i,k] of ['X','Y','Z'].entries())assert.ok(Math.abs(Number(await materialsPage.locator('#profileA'+k).inputValue())-a[i])<1e-9);
  }
 }
 assert.equal(await materialsPage.locator('#objects option').count(),5);
 await materialsPage.locator('#edit input[name="widthM"]').fill('2');
 await materialsPage.evaluate(()=>document.activeElement.blur());
 if(process.env.EV_VISUAL_EVIDENCE){
  await materialsPage.locator('#rightContextTabs [data-context="layers"]').click();
  await materialsPage.locator('#isolateSelected').click();
  await materialsPage.locator('#cameraAz').evaluate(el=>{el.value='135';el.dispatchEvent(new Event('input',{bubbles:true}))});
  await materialsPage.locator('#cameraEl').evaluate(el=>{el.value='35';el.dispatchEvent(new Event('input',{bubbles:true}))});
  await materialsPage.locator('#fitSelection').click();
  await materialsPage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/wave-roof-wide.png'});
  await materialsPage.locator('#exitIsolation').click();
  await materialsPage.locator('#rightContextTabs [data-context="geometry"]').click();
 }
 const structuralDownloadPending=materialsPage.waitForEvent('download');await materialsPage.locator('#workspaceFile').click();await materialsPage.locator('#saveProject').click();const structuralDownload=await structuralDownloadPending;
 const structuralDesign=JSON.parse(await readFile(await structuralDownload.path(),'utf8'));
 assert.deepEqual(structuralDesign.scene.objects.find(o=>o.materialRef.id==='ev.proview.civil.contenedor.combustible').visual.pump,{face:'front',offset:.5,openingM:1.5});
 assert.equal(structuralDesign.scene.objects.find(o=>o.materialRef.id==='ev.proview.civil.teja.onda').dimensions.widthM,2);
 assert.equal(structuralDesign.scene.objects.find(o=>o.materialRef.id==='ev.proview.civil.viga.rectangular').dimensions.lengthM,4);
 assert.equal(structuralDesign.packages.length,4);
 const beamId=structuralDesign.scene.objects.find(o=>o.materialRef.id==='ev.proview.civil.viga.rectangular').id;
 await materialsPage.locator('#objects').selectOption(beamId);
 await materialsPage.locator('#fitSelection').click();
 await materialsPage.locator('#profileEndpoints').evaluate(el=>el.open=true);
 await materialsPage.locator('#profileDragMode').check();await materialsPage.locator('#profileDragAxis').selectOption('z');
 if(process.env.EV_VISUAL_EVIDENCE)await materialsPage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/profile-endpoints.png'});
 const fixed=await Promise.all(['X','Y','Z'].map(k=>materialsPage.locator('#profileA'+k).inputValue()));
 const original=Number(await materialsPage.locator('#profileBZ').inputValue());
 const dragEnd=async(cancel=false)=>{
  const box=await materialsPage.locator('[data-profile-end="b"]').boundingBox();
  assert.ok(box);
  const pixels=await materialsPage.locator('#drawing').evaluate(el=>Math.abs(el.getScreenCTM().a));
  const elev=Number(await materialsPage.locator('#cameraEl').inputValue())*Math.PI/180;
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await materialsPage.mouse.move(x,y);await materialsPage.mouse.down();await materialsPage.mouse.move(x,y+.5*pixels*Math.cos(elev),{steps:5});
  if(cancel)await materialsPage.keyboard.press('Escape');
  await materialsPage.mouse.up();
 };
 await dragEnd(true);assert.equal(Number(await materialsPage.locator('#profileBZ').inputValue()),original);
 await dragEnd();assert.ok(Math.abs(Number(await materialsPage.locator('#profileBZ').inputValue())-(original-.5))<.011,'Endpoint B after drag: '+await materialsPage.locator('#profileBZ').inputValue()+'; expected '+(original-.5));
 for(const [i,k] of ['X','Y','Z'].entries())assert.ok(Math.abs(Number(await materialsPage.locator('#profileA'+k).inputValue())-Number(fixed[i]))<1e-8);
 await materialsPage.locator('#undo').click();assert.equal(Number(await materialsPage.locator('#profileBZ').inputValue()),original);
 await materialsPage.locator('#redo').click();assert.ok(Math.abs(Number(await materialsPage.locator('#profileBZ').inputValue())-(original-.5))<.011);
 assert.deepEqual(materialErrors,[]);
 await materialsPage.close();
 console.log('PASS configurable fuel face, undo/redo, new structural pieces and portable structuralDesign');
 }

 {
 const facadePage=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const facadeErrors=[];facadePage.on('pageerror',e=>facadeErrors.push(e.message));facadePage.on('dialog',d=>d.accept());
 await facadePage.goto('http://127.0.0.1:5173/proview/index.html');
 await facadePage.locator('#material').selectOption('ev.proview.civil.fachada.vertical@1');await facadePage.locator('#add').click();
 await facadePage.locator('#workspaceMode').selectOption('edit');
 await facadePage.locator('#rightContextTabs [data-context="appearance"]').click();
 await facadePage.locator('#visualCustomization summary').click();
 await facadePage.locator('#facadePattern').selectOption('brick');
 await facadePage.locator('#facadePitchX').fill('.5');await facadePage.locator('#facadePitchZ').fill('.2');
 await facadePage.locator('#facadeGap').fill('.01');await facadePage.locator('#facadeDepth').fill('.03');
 await facadePage.locator('#applyFacade').click();
 assert.equal(await facadePage.locator('#facadePattern').inputValue(),'brick');
 await facadePage.locator('#undo').click();assert.equal(await facadePage.locator('#facadePattern').inputValue(),'vertical');
 await facadePage.locator('#redo').click();assert.equal(await facadePage.locator('#facadePattern').inputValue(),'brick');
 await facadePage.locator('#fitSelection').click();
 if(process.env.EV_VISUAL_EVIDENCE)await facadePage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/facade-brick.png'});
 const pending=facadePage.waitForEvent('download');await facadePage.locator('#workspaceFile').click();await facadePage.locator('#saveProject').click();
 const design=JSON.parse(await readFile(await (await pending).path(),'utf8'));
 assert.deepEqual(design.scene.objects[0].visual.facade,{pattern:'brick',pitchXM:.5,pitchZM:.2,gapM:.01,depthM:.03});
 assert.equal(design.scene.objects[0].materialRef.id,'ev.proview.civil.fachada.vertical');
 await facadePage.locator('#resetFacade').click();assert.equal(await facadePage.locator('#facadePattern').inputValue(),'vertical');
 assert.deepEqual(facadeErrors,[]);await facadePage.close();
 console.log('PASS configurable facade pattern, undo/redo and portable design');
 }
 {
 const urban=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const urbanErrors=[];urban.on('pageerror',e=>urbanErrors.push(e.message));urban.on('dialog',d=>d.accept());
 await urban.goto('http://127.0.0.1:5173/proview/index.html');
 await urban.locator('#material').selectOption('ev.proview.civil.urbano.calle.2@1');await urban.locator('#add').click();
 await urban.locator('#workspaceMode').selectOption('edit');
 await urban.locator('#rightContextTabs [data-context="appearance"]').click();
 await urban.locator('#visualCustomization summary').click();
 await urban.locator('#roadLanes').fill('3');await urban.locator('#roadDivider').selectOption('solid');
 await urban.locator('#roadCurb').fill('.2');await urban.locator('#roadArrows').check();
 assert.match(await urban.locator('#roadMetrics').innerText(),/2.20 m/);
 await urban.locator('#applyRoad').click();
 assert.match(await urban.locator('#roadMetrics').innerText(),/2.20 m/);
 await urban.locator('#undo').click();assert.equal(await urban.locator('#roadLanes').inputValue(),'2');
 await urban.locator('#redo').click();assert.equal(await urban.locator('#roadLanes').inputValue(),'3');
 if(process.env.EV_VISUAL_EVIDENCE){await urban.locator('#fitSelection').click();await urban.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/road-three-lanes.png'});}
 const download=urban.waitForEvent('download');await urban.locator('#workspaceFile').click();await urban.locator('#saveProject').click();
 const design=JSON.parse(await readFile(await (await download).path(),'utf8'));
 assert.equal(design.scene.objects[0].visual.road.lanes,3);assert.equal(design.scene.objects[0].visual.road.curbM,.2);
 await urban.locator('#resetRoad').click();assert.equal(await urban.locator('#roadLanes').inputValue(),'2');
 await urban.locator('#quickButton').click();await urban.locator('[data-act=settings]').click();
 assert.ok(await urban.locator('#roadLanes').isVisible());
 assert.ok(!await urban.locator('#visualFinish').isVisible());
 await urban.locator('#roadLanes').fill('4');
 assert.match(await urban.locator('#roadMetrics').innerText(),/por carril/);
 await urban.locator('#undo').click();assert.equal(await urban.locator('#roadLanes').inputValue(),'2');
 await urban.locator('#redo').click();assert.equal(await urban.locator('#roadLanes').inputValue(),'4');
 if(process.env.EV_VISUAL_EVIDENCE)await urban.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/workshop-road.png'});
 assert.deepEqual(urbanErrors,[]);await urban.close();
 console.log('PASS editable urban road settings, undo and portable export');
 }
 {
 const ambient=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const ambientErrors=[];ambient.on('pageerror',e=>ambientErrors.push(e.message));ambient.on('dialog',d=>d.accept());
 await ambient.goto('http://127.0.0.1:5173/proview/index.html');
 await ambient.locator('#material').selectOption('ev.proview.civil.exterior.poste@1');await ambient.locator('#add').click();
 const sun=await ambient.locator('#sunAzimuth').inputValue();
 const elevation=await ambient.locator('#sunElevation').inputValue();
 await ambient.locator('#workspaceSettings').click();
 for(const mode of ['sunny','cloudy','night']){
  await ambient.locator('#ambientMode').selectOption(mode);
  assert.notEqual(await ambient.locator('#viewportSurface').evaluate(el=>el.style.background),'');
  assert.equal(await ambient.locator('#sunAzimuth').inputValue(),sun);
  assert.equal(await ambient.locator('#sunElevation').inputValue(),elevation);
  await ambient.locator('#workspaceSettings').click();
  if(process.env.EV_VISUAL_EVIDENCE)await ambient.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/ambient-'+mode+'.png'});
  await ambient.locator('#workspaceSettings').click();
 }
 assert.equal(await ambient.locator('#ambientLamps').isEnabled(),true);
 await ambient.locator('#ambientLamps').uncheck();
 await ambient.locator('#ambientMode').selectOption('normal');
 assert.equal(await ambient.locator('#viewportSurface').evaluate(el=>el.style.background),'');
 assert.equal(await ambient.locator('#ambientLamps').isEnabled(),false);
 if(await ambient.locator('#gpuMode').getAttribute('aria-pressed')==='true'){
  const metrics=ambient.locator('#gpuMetrics'),before=await metrics.getAttribute('title');
  await ambient.locator('#ambientMode').selectOption('night');
  assert.equal(await metrics.getAttribute('title'),before);
  await ambient.locator('#gpuQuality').selectOption('low');
  assert.match(await metrics.innerText(),/MiB de datos de vértices/);
  await ambient.locator('#gpuQuality').selectOption('auto');
  await ambient.locator('#gpuQuality').selectOption('detail');
 }
 // Night deliberately disables solar cast shadows; return to day to test
 // the independent solar trajectory. Do not bypass the night guard.
 await ambient.locator('#ambientMode').selectOption('night');
 assert.equal(await ambient.locator('#showShadows').isEnabled(),false);
 assert.match(await ambient.locator('#sunPlay').textContent(),/Cambiar a día/);
 await ambient.locator('#ambientMode').selectOption('sunny');
 assert.equal(await ambient.locator('#showShadows').isEnabled(),true);
 // Real scene, projections and both renderers. Changing views must not stop playback.
 await ambient.locator('#showSolarTools').click();
 const surface=ambient.locator('#viewportSurface');
 const pixels=async()=>surface.screenshot();
 await ambient.locator('#sunAzimuth').evaluate(el=>{el.value='255';el.dispatchEvent(new Event('input'))});
 await ambient.locator('#showShadows').check();
 await ambient.locator('#sunStatus').filter({hasText:'1 sombras'}).waitFor();
 const shadow=await pixels();
 await ambient.locator('#sunAzimuth').evaluate(el=>{el.value='100';el.dispatchEvent(new Event('input'))});
 assert.notDeepEqual(await pixels(),shadow,'solar azimuth changes pixels in 3D');
 await ambient.locator('#sunPlay').click();
 await ambient.waitForFunction(()=>Number(document.querySelector('#sunProgress').value)>50);
 for(const view of ['top','front','back','right','left','bottom','axon']){
  await ambient.locator('#workspaceView').click();await ambient.locator('[data-view="'+view+'"]').click();
  assert.equal(await ambient.locator('#sunPlay').textContent(),'Pausar recorrido');
  if(await ambient.locator('#gpuMode').getAttribute('aria-pressed')==='true'){
   assert.equal(await ambient.locator('#gpuDrawing').evaluate(c=>c.getContext('webgl2').getError()),0);
  }else assert.equal(await ambient.locator('[data-solar-layer] canvas').count(),1);
 }
 await ambient.locator('#solarPause').click();
 await ambient.locator('#workspaceView').click();await ambient.locator('#planMode').click();
 assert.equal(await ambient.locator('[data-solar-layer] canvas').count(),1);
 await ambient.locator('#workspaceView').click();await ambient.locator('[data-view=axon]').click();
 assert.equal(await ambient.locator('[data-solar-layer] canvas').count(),1);
 await ambient.locator('#solarClose').click();assert.equal(await ambient.locator('[data-solar-layer]').count(),0);
 console.log('PASS moving solar shadows in 3D, six presets and precision mode');
 assert.deepEqual(ambientErrors,[]);await ambient.close();
 console.log('PASS 3D ambient modes preserve solar controls');
 }
 {
 const cornerPage=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const cornerErrors=[];cornerPage.on('pageerror',e=>cornerErrors.push(e.message));cornerPage.on('dialog',d=>d.accept());
 await cornerPage.goto('http://127.0.0.1:5173/proview/index.html');
 await cornerPage.locator('#material').selectOption('ev.proview.civil.urbano.asfalto@1');await cornerPage.locator('#add').click();
 await cornerPage.locator('#workspaceMode').selectOption('edit');
 await cornerPage.locator('#rightContextTabs [data-context="geometry"]').click();
 await cornerPage.locator('#cornerOptions summary').click();await cornerPage.locator('#cornerMode').check();await cornerPage.locator('#cornerAxis').selectOption('x');
 await cornerPage.locator('#cameraAz').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await cornerPage.locator('#fitSelection').click();
 if(process.env.EV_VISUAL_EVIDENCE)await cornerPage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/corner-handles.png'});
 const field=k=>cornerPage.locator('#edit [name="'+k+'"]');
 const oldLength=Number(await field('lengthM').inputValue()),oldX=Number(await field('x').inputValue());
 const drag=async(cancel=false)=>{
  const bounds=await cornerPage.locator('[data-envelope-corner="7"]').boundingBox();assert.ok(bounds);
  const pixels=await cornerPage.locator('#drawing').evaluate(el=>Math.abs(el.getScreenCTM().a));
  const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
  await cornerPage.mouse.move(x,y);await cornerPage.mouse.down();await cornerPage.mouse.move(x+.5*pixels,y,{steps:5});
  if(cancel)await cornerPage.keyboard.press('Escape');await cornerPage.mouse.up();
 };
 await drag(true);assert.equal(Number(await field('lengthM').inputValue()),oldLength);
 await drag();assert.ok(Math.abs(Number(await field('lengthM').inputValue())-oldLength-.5)<.011);
 assert.ok(Math.abs(Number(await field('x').inputValue())-oldX-.25)<.006);
 await cornerPage.locator('#undo').click();assert.equal(Number(await field('lengthM').inputValue()),oldLength);
 await cornerPage.locator('#redo').click();assert.ok(Math.abs(Number(await field('lengthM').inputValue())-oldLength-.5)<.011);
 assert.deepEqual(cornerErrors,[]);await cornerPage.close();
 console.log('PASS anchored 3D corner resizing, cancellation and undo');
 }
 {
 const eq=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const eqErrors=[];eq.on('pageerror',e=>eqErrors.push(e.message));eq.on('dialog',d=>d.accept());
 await eq.goto('http://127.0.0.1:5173/proview/index.html');
 await eq.locator('#material').selectOption('ev.proview.electrical.inversor.verde@1');await eq.locator('#add').click();
 await eq.locator('#workspaceMode').selectOption('edit');
 await eq.locator('#rightContextTabs [data-context="appearance"]').click();
 await eq.locator('#visualCustomization summary').click();
 await eq.locator('#bankRows').fill('2');await eq.locator('#bankColumns').fill('3');
 await eq.locator('#applyBank').click();
 assert.equal(await eq.locator('#objects option').count(),7);
 await eq.locator('#undo').click();assert.equal(await eq.locator('#objects option').count(),2);
 await eq.locator('#redo').click();assert.equal(await eq.locator('#objects option').count(),7);
 if(process.env.EV_VISUAL_EVIDENCE){
  await eq.locator('#workspaceSelect').click();await eq.locator('#selectAllVisible').click();
  await eq.locator('#cameraAz').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}))});
  await eq.locator('#cameraEl').evaluate(el=>{el.value='15';el.dispatchEvent(new Event('input',{bubbles:true}))});
  await eq.locator('#fitSelection').click();
  await eq.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/inverter-bank.png'});
 }
 await eq.locator('#material').selectOption('ev.proview.electrical.bateria.individual@1');await eq.locator('#add').click();
 if(!await eq.locator('#visualCustomization').evaluate(e=>e.open))await eq.locator('#visualCustomization summary').click();
 await eq.locator('#bankRows').fill('2');await eq.locator('#bankColumns').fill('2');await eq.locator('#bankLayout').selectOption('floor');await eq.locator('#applyBank').click();
 assert.equal(await eq.locator('#objects option').count(),11);
 await eq.locator('#material').selectOption('ev.proview.electrical.brequera.modular@1');await eq.locator('#add').click();
 if(!await eq.locator('#visualCustomization').evaluate(e=>e.open))await eq.locator('#visualCustomization summary').click();
 await eq.locator('#breakerRows').fill('3');await eq.locator('#breakerPerRow').fill('8');await eq.locator('#breakerCount').fill('19');await eq.locator('#applyBreakers').click();
 assert.equal(await eq.locator('#breakerCount').inputValue(),'19');
 await eq.locator('#rightContextTabs [data-context="layers"]').click();await eq.locator('#isolateSelected').click();
 await eq.locator('#cameraAz').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await eq.locator('#cameraEl').evaluate(el=>{el.value='15';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await eq.locator('#fitSelection').click();
 if(process.env.EV_VISUAL_EVIDENCE)await eq.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/breaker-cabinet-19.png'});
 await eq.locator('#exitIsolation').click();
 const dl=eq.waitForEvent('download');await eq.locator('#workspaceFile').click();await eq.locator('#saveProject').click();
 const design=JSON.parse(await readFile(await (await dl).path(),'utf8'));
 assert.equal(design.scene.objects.length,11);
 assert.deepEqual(design.scene.objects.find(o=>o.materialRef.id==='ev.proview.electrical.brequera.modular').visual.breakers,{rows:3,perRow:8,count:19});
 assert.deepEqual(eqErrors,[]);await eq.close();
 console.log('PASS independent battery and inverter banks, breaker configuration, history and portable design');
 }
 // Independent session for fullscreen and universal transform: do not alter original regression fixtures.
 const universal=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const universalErrors=[];universal.on('pageerror',e=>universalErrors.push(e.message));universal.on('dialog',d=>d.accept());
 await universal.goto('http://127.0.0.1:5173/proview/index.html');
 await universal.locator('#material option').nth(3).waitFor({state:'attached'});
 await universal.locator('#fullscreenToggle').click();
 await universal.waitForFunction(()=>document.fullscreenElement===document.documentElement);
 assert.equal(await universal.locator('#fullscreenToggle').getAttribute('aria-pressed'),'true');
 await universal.locator('#workspaceAdd').click();await universal.locator('[data-proxy=newMaterial]').click();
 await universal.locator('dialog[data-proview-decision] select').waitFor();
 await universal.locator('dialog[data-proview-decision] [type=button]').click();
 assert.equal(await universal.evaluate(()=>document.fullscreenElement===document.documentElement),true);
 await universal.locator('#fullscreenToggle').click();
 await universal.waitForFunction(()=>!document.fullscreenElement);
 assert.equal(await universal.locator('#fullscreenToggle').getAttribute('aria-pressed'),'false');
 const tools=universal.locator('.viewport-tools');
 assert.deepEqual(await tools.locator('button[id^="transform"]').evaluateAll(buttons=>buttons.map(b=>b.id)),['transformMove','transformRotate','transformScale','transformUniversal']);
 assert.equal(await universal.locator('#camera3d button[id^="transform"],[data-proxy^="transform"]').count(),0,'No duplicated transform controls outside the viewport');
 for(const id of ['boxSelect','fit'])assert.equal(await tools.locator('#'+id).count(),1);
 assert.equal(await universal.locator('[data-proxy="fit"],#exit3d').count(),0);
 await universal.locator('#workspaceView').click();
 assert.equal(await universal.locator('#workspaceViewMenu #panLeft').isVisible(),true);
 assert.equal(await universal.locator('#workspaceViewMenu #planMode').isVisible(),true);
 await universal.locator('.view-menu-help summary').click();
 assert.equal(await universal.locator('.view-menu-help p').first().isVisible(),true);
 await universal.locator('#workspaceView').click();
 assert.equal(await tools.getByRole('button',{name:'Transformar',exact:true}).isVisible(),true);
 await universal.locator('#add').click();
 await tools.getByRole('button',{name:'Transformar',exact:true}).click();
 assert.equal(await universal.locator('#transformUniversal').getAttribute('aria-pressed'),'true');
 await universal.keyboard.press('g');
 assert.equal(await universal.locator('#transformMove').getAttribute('aria-pressed'),'true');
 await universal.keyboard.press('u');
 assert.equal(await universal.locator('#transformUniversal').getAttribute('aria-pressed'),'true');
 assert.equal(await universal.locator('[data-gizmo-mode="universal"]').count(),1);
 for(const mode of ['move','rotate','scale'])for(const axis of ['x','y','z'])assert.equal(await universal.locator('[data-transform-mode="'+mode+'"][data-transform-axis="'+axis+'"]').count(),1);
 async function dragUniversal(mode){
  const coords=await universal.locator('#drawing').evaluate((svg,mode)=>{
   const center=svg.querySelector('[data-transform-gizmo]>circle:last-child'),m=svg.getScreenCTM(),screen=(x,y)=>{const p=new DOMPoint(x,y).matrixTransform(m);return {x:p.x,y:p.y}};
   const c=screen(+center.getAttribute('cx'),+center.getAttribute('cy'));
   for(const el of svg.querySelectorAll('[data-transform-mode="'+mode+'"]')){
    if(mode==='rotate'){
     const pts=el.points;for(let i=0;i<pts.numberOfItems-8;i++){
      const a=screen(pts.getItem(i).x,pts.getItem(i).y),b=screen(pts.getItem(i+8).x,pts.getItem(i+8).y);
      if(document.elementFromPoint(a.x,a.y)===el&&Math.hypot(b.x-a.x,b.y-a.y)>5)return {a,b,axis:el.dataset.transformAxis};
     }
    }else{
     const box=el.getBBox(),a=screen(box.x+box.width/2,box.y+box.height/2),dx=a.x-c.x,dy=a.y-c.y,len=Math.hypot(dx,dy);
     if(len>10&&document.elementFromPoint(a.x,a.y)===el)return {a,b:{x:a.x+dx/len*22,y:a.y+dy/len*22},axis:el.dataset.transformAxis};
    }
   }
   return null;
  },mode);
  assert.ok(coords,'Reachable '+mode+' handle');
  await universal.mouse.move(coords.a.x,coords.a.y);await universal.mouse.down();await universal.mouse.move(coords.b.x,coords.b.y,{steps:8});await universal.mouse.up();
  assert.equal(await universal.locator('#transformUniversal').getAttribute('aria-pressed'),'true');
  return coords.axis;
 }
 const readFields=names=>Promise.all(names.map(name=>universal.locator('#edit input[name='+name+']').inputValue()));
 const startPos=await readFields(['x','y','z']);
 await dragUniversal('move');assert.notDeepEqual(await readFields(['x','y','z']),startPos);
 const startRot=await readFields(['rx','ry','rz']);
 await dragUniversal('rotate');assert.notDeepEqual(await readFields(['rx','ry','rz']),startRot);
 const startDim=await readFields(['lengthM','widthM','heightM']);
 await dragUniversal('scale');assert.notDeepEqual(await readFields(['lengthM','widthM','heightM']),startDim);
 await universal.locator('#undo').click();assert.deepEqual(await readFields(['lengthM','widthM','heightM']),startDim);
 await universal.locator('#redo').click();assert.notDeepEqual(await readFields(['lengthM','widthM','heightM']),startDim);
 const planeCoords=await universal.locator('#drawing').evaluate(svg=>{
  const m=svg.getScreenCTM(),screen=(x,y)=>{const p=new DOMPoint(x,y).matrixTransform(m);return {x:p.x,y:p.y}};
  for(const el of svg.querySelectorAll('[data-transform-mode="plane"]')){
   const p=el.points,verts=Array.from({length:p.numberOfItems},(_,i)=>screen(p.getItem(i).x,p.getItem(i).y));
   const c={x:verts.reduce((n,v)=>n+v.x,0)/4,y:verts.reduce((n,v)=>n+v.y,0)/4};
   for(const v of [c,...verts.map(v=>({x:c.x*.65+v.x*.35,y:c.y*.65+v.y*.35}))]){
    if(document.elementFromPoint(v.x,v.y)===el)return {start:v,end:{x:v.x+23,y:v.y+19},plane:el.dataset.transformAxis};
   }
  }
  return null;
 });
 assert.ok(planeCoords,'A projected plane handle must be reachable');
 const beforePlane=(await readFields(['x','y','z'])).map(Number);
 await universal.mouse.move(planeCoords.start.x,planeCoords.start.y);await universal.mouse.down();await universal.mouse.move(planeCoords.end.x,planeCoords.end.y,{steps:8});await universal.mouse.up();
 const afterPlane=(await readFields(['x','y','z'])).map(Number),fixed=['x','y','z'].findIndex(k=>!planeCoords.plane.includes(k));
 assert.equal(afterPlane[fixed],beforePlane[fixed]);
 assert.notDeepEqual(afterPlane,beforePlane);
 await universal.locator('#undo').click();assert.deepEqual((await readFields(['x','y','z'])).map(Number),beforePlane);
 await universal.locator('#redo').click();assert.deepEqual((await readFields(['x','y','z'])).map(Number),afterPlane);
 console.log('PASS planar gizmo drag, fixed third axis and undo/redo');
 if(process.env.EV_VISUAL_EVIDENCE){await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});await universal.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/universal-transform.png'})}
 assert.deepEqual(universalErrors,[]);await universal.close();
 console.log('PASS native fullscreen, universal move/rotate/scale without switching tools, undo and redo');
 const detailPage=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
 const detailErrors=[];detailPage.on('pageerror',e=>detailErrors.push(e.message));detailPage.on('dialog',d=>d.accept());
 await detailPage.goto('http://127.0.0.1:5173/proview/index.html');
 assert.equal(await detailPage.locator('#leftContextTabs [data-context="library"]').getAttribute('aria-pressed'),'true');assert.equal(await detailPage.locator('#materialEditor').isVisible(),false);assert.equal(await detailPage.locator('[data-right-section="engineering"]').isVisible(),false);
 await detailPage.locator('#material').selectOption('ev.proview.civil.contenedor.modular@1');
 await detailPage.locator('#add').click();
 assert.equal(await detailPage.locator('#edit input[name="lengthM"]').inputValue(),'12');
 await detailPage.locator('#workspaceMode').selectOption('edit');
 assert.equal(await detailPage.locator('#leftContextTabs').isVisible(),true);
 assert.equal(await detailPage.locator('#rightContextTabs').isVisible(),true);
 assert.equal(await detailPage.locator('[data-left-section="reference"]').isVisible(),false);
 assert.equal(await detailPage.locator('[data-right-section="engineering"]').isVisible(),false);
 await detailPage.locator('#containerPreset').selectOption('2');
 await detailPage.evaluate(()=>document.activeElement.blur());
 assert.equal(await detailPage.locator('#edit input[name="lengthM"]').inputValue(),'5');
 await detailPage.locator('#rightContextTabs button[data-context="appearance"]').click();
 assert.equal(await detailPage.locator('#objectGeometry').isVisible(),false);
 assert.equal(await detailPage.locator('#objectAppearance').isVisible(),true);
 await detailPage.getByRole('button',{name:'Color Rojo',exact:true}).click();
 await detailPage.evaluate(()=>document.activeElement.blur());
 assert.equal(await detailPage.locator('#edit input[name="color"]').inputValue(),'#b64942');


 await detailPage.locator('#leftContextTabs button[data-context="reference"]').click();
 assert.equal(await detailPage.locator('#terrainReference').isVisible(),true);
 assert.equal(await detailPage.locator('#material').isVisible(),false);
 await detailPage.locator('#leftContextTabs button[data-context="library"]').click();
 assert.equal(await detailPage.locator('#material').isVisible(),true);
 await detailPage.locator('#rightContextTabs button[data-context="geometry"]').click();
 assert.equal(await detailPage.locator('#objectGeometry').isVisible(),true);
 await detailPage.locator('#undo').click();
 assert.equal(await detailPage.locator('#edit input[name="color"]').inputValue(),'#607c8b');
 await detailPage.locator('#redo').click();
 await detailPage.locator('#rightContextTabs [data-context="appearance"]').click();
 await detailPage.locator('#visualCustomization summary').click();
 await detailPage.locator('#visualPart').selectOption('doors');
 await detailPage.locator('#visualPartColor').fill('#ffffff');
 await detailPage.locator('#applyPartColor').click();
 assert.match(await detailPage.locator('#visualPartState').innerText(),/#ffffff/);
 await detailPage.locator('#visualFinish').selectOption('steel');
 await detailPage.locator('#applyFinish').click();
 assert.equal(await detailPage.locator('#visualFinish').inputValue(),'steel');
 await detailPage.locator('#undo').click();
 assert.equal(await detailPage.locator('#visualFinish').inputValue(),'original');
 await detailPage.locator('#redo').click();
 assert.equal(await detailPage.locator('#visualFinish').inputValue(),'steel');
 if(process.env.EV_VISUAL_EVIDENCE)await detailPage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/container-custom-parts.png'});
 // Render the same painted instance with and without procedural detail.
 await detailPage.locator('#visualFinish').selectOption('wood');
 await detailPage.locator('#applyFinish').click();
 await detailPage.locator('#fitSelection').click();
 if(await detailPage.locator('#gpuDrawing').isVisible()){
  const canvas=detailPage.locator('#gpuDrawing');
  const textured=await canvas.evaluate(el=>el.toDataURL());
  await detailPage.locator('#finishTextures').uncheck();
  const flat=await canvas.evaluate(el=>el.toDataURL());
  assert.notEqual(textured,flat,'Texture shader must change actual rendered pixels');
  await detailPage.locator('#finishTextures').check();
  assert.equal(await canvas.evaluate(el=>el.toDataURL()),textured,'Restoring display detail must restore the same pixels');
  if(process.env.EV_VISUAL_EVIDENCE)await detailPage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/procedural-wood-finish.png'});
  console.log('PASS procedural material texture changes pixels and can be disabled');
 }
 await detailPage.locator('#fit').click();
 await detailPage.locator('#resetVisual').click();
 assert.equal(await detailPage.locator('#visualFinish').inputValue(),'original');
 assert.match(await detailPage.locator('#visualPartState').innerText(),/heredado/);
 console.log('PASS per-part color and visual finish, undo/redo and reset');
 await detailPage.locator('#rightContextTabs [data-context="geometry"]').click();
 await detailPage.locator('#material').selectOption('ev.proview.civil.contenedor.combustible@1');
 await detailPage.locator('#add').click();
 assert.match(await detailPage.locator('#materialRef').innerText(),/ev\.proview\.civil\.contenedor\.combustible/);
 assert.equal(await detailPage.locator('#containerPreset option[value="0"]').evaluate(el=>el.disabled),true);
 assert.equal(await detailPage.locator('#containerPreset option[value="1"]').evaluate(el=>el.disabled),false);
 await detailPage.locator('#edit input[name="x"]').fill('3');
 await detailPage.locator('#edit input[name="y"]').fill('2');
 await detailPage.evaluate(()=>document.activeElement.blur());
 // Isolate fuel station and focus the side where its dispenser is located.
 await detailPage.locator('#rightContextTabs [data-context="layers"]').click();
 await detailPage.locator('#isolateSelected').click();
 await detailPage.locator('#cameraAz').evaluate(el=>{el.value='345';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await detailPage.locator('#cameraEl').evaluate(el=>{el.value='20';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await detailPage.locator('#fitSelection').click();
 if(process.env.EV_VISUAL_EVIDENCE)await detailPage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/fuel-station-dispenser-detail.png'});
 await detailPage.locator('#exitIsolation').click();
 await detailPage.locator('#fit').click();
 await detailPage.locator('#rightContextTabs [data-context="geometry"]').click();
 await detailPage.locator('#material').selectOption('ev.proview.solar.fv.320.demo@1');
 await detailPage.locator('#add').click();
 await detailPage.locator('#edit input[name="x"]').fill('14');
 await detailPage.locator('#edit input[name="y"]').fill('9');
 await detailPage.evaluate(()=>document.activeElement.blur());
 await detailPage.locator('#leftContextTabs [data-context="construction"]').click();
 await detailPage.locator('#material').selectOption('ev.proview.civil.perfil.rectangular@1');
 await detailPage.locator('#pvMount summary').click();
 assert.equal(await detailPage.locator('#mountApply').isEnabled(),true);
 await detailPage.locator('#mountApply').click();
 await detailPage.locator('dialog[data-proview-decision] [type=submit]').click();
 await detailPage.locator('#mountResult').filter({hasText:'6 piezas de acero'}).waitFor();
 assert.equal(await detailPage.locator('#objects option').count(),10);
 await detailPage.locator('#undo').click();assert.equal(await detailPage.locator('#objects option').count(),4);
 await detailPage.locator('#redo').click();assert.equal(await detailPage.locator('#objects option').count(),10);
 const sceneWidth=await detailPage.locator('#drawing').evaluate(el=>el.viewBox.baseVal.width);
 await detailPage.locator('#fitSelection').click();
 assert.ok(await detailPage.locator('#drawing').evaluate(el=>el.viewBox.baseVal.width)<sceneWidth);
 if(process.env.EV_VISUAL_EVIDENCE)await detailPage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/pv-mounted-focus.png'});
 await detailPage.locator('#fit').click();
 // Proportional scale changes dimensions, not identity or color, and is undoable.
 const originalDims=await detailPage.locator('#edit').evaluate(f=>['lengthM','widthM','heightM'].map(k=>f.elements[k].valueAsNumber));
 await detailPage.locator('#uniformScalePercent').fill('125');
 await detailPage.locator('#uniformScalePercent').blur();
 const scaled=await detailPage.locator('#edit').evaluate(f=>['lengthM','widthM','heightM'].map(k=>f.elements[k].valueAsNumber));
 assert.ok(scaled.every((v,i)=>Math.abs(v-originalDims[i]*1.25)<1e-8));
 await detailPage.locator('#undo').click();
 assert.deepEqual(await detailPage.locator('#edit').evaluate(f=>['lengthM','widthM','heightM'].map(k=>f.elements[k].valueAsNumber)),originalDims);
 await detailPage.locator('#rightContextTabs [data-context="layers"]').click();
 await detailPage.locator('#isolateSelected').click();
 assert.match(await detailPage.locator('#visibilitySummary').innerText(),/aislamiento activo/);
 // Selector remains in the properties category even while hidden.
 assert.equal(await detailPage.locator('#objects option').count(),2);
 await detailPage.locator('#exitIsolation').click();
 assert.equal(await detailPage.locator('#objects option').count(),10);
 await detailPage.locator('#hideSelected').click();
 assert.match(await detailPage.locator('#visibilitySummary').innerText(),/1 objetos ocultos/);
 assert.equal(await detailPage.locator('#objects option').count(),9);
 assert.match(await detailPage.locator('#inventorySummary').innerText(),/9 piezas instaladas/);
 await detailPage.locator('#showAllObjects').click();
 assert.equal(await detailPage.locator('#objects option').count(),10);
 await detailPage.locator('#rightContextTabs [data-context="geometry"]').click();
 if(process.env.EV_VISUAL_EVIDENCE)await detailPage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/containers-contextual-edit.png'});
 const modelExport=detailPage.waitForEvent('download');await detailPage.locator('#workspaceFile').click();await detailPage.locator('#saveProject').click();const modelFile=await modelExport;
 assert.ok((await readFile(await modelFile.path())).length>1000);
 assert.deepEqual(detailErrors,[]);
 await detailPage.close();
 console.log('PASS container presets, object palette, independent mode panels, PV and project export');
 await page.locator('#workspaceView').click();await page.locator('#planMode').click();
 await page.getByRole('button',{name:'Añadir elemento'}).click();
 await page.getByLabel('Alto (m)',{exact:true}).fill('2');
 await page.getByLabel('Alto (m)',{exact:true}).blur();
 const live=page.locator('#edit [name=lengthM]');
 await live.fill('4.5');
 assert.equal(await page.locator('#drawing polygon[data-id]').evaluate(p=>p.getBBox().width),4.5);
 await live.press('Escape');assert.equal(await live.inputValue(),'3');
 await live.fill('0');await live.blur();assert.equal(await live.inputValue(),'3');

 await page.getByRole('button',{name:'Aumentar alto (m)'}).click();
 assert.equal(Number(await page.getByLabel('Alto (m)',{exact:true}).inputValue()),2.1);
 await page.locator('#undo').click();
 assert.equal(Number(await page.getByLabel('Alto (m)',{exact:true}).inputValue()),2);
 await page.locator('#workspaceView').click();await page.locator('[data-view="front"]').click();
 assert.equal(await page.locator('[data-view="front"]').getAttribute('aria-pressed'),'true');
 const bounds=await page.locator('#drawing polygon[data-id]').evaluate(el=>({w:el.getBBox().width,h:el.getBBox().height}));
 assert.ok(Math.abs(bounds.w-3)<1e-6);assert.ok(Math.abs(bounds.h-2)<1e-6);
 await page.getByLabel('Horizontal (m)',{exact:true}).fill('1');await page.getByLabel('Vertical (m)',{exact:true}).fill('2');
 await page.locator('#move button[type="submit"],#move button:not([type])').click();
 assert.equal(Number(await page.getByLabel('X este (m)').inputValue()),11);
 assert.equal(Number(await page.getByLabel('Y norte (m)').inputValue()),6);
 assert.equal(Number(await page.getByLabel('Z centro (m)').inputValue()),2.025);
 await page.locator('#undo').click();
 assert.equal(Number(await page.getByLabel('X este (m)').inputValue()),10);
 await page.locator('#redo').click();
 await page.getByLabel('Tipo de contorno').selectOption('polygon');
 const coords=page.locator('#terrain textarea');
 await coords.fill('0, 0\n10, 10\n0, 10\n10, 0');
 await page.getByRole('button',{name:'Aplicar terreno'}).click();
 await page.locator('#status[data-error=true]').waitFor();assert.match(await page.locator('#status').innerText(),/cruzado/);
 await coords.fill('0, 0\n10, 0\n10, 4\n4, 4\n4, 10\n0, 10');
 await page.getByRole('button',{name:'Aplicar terreno'}).click();
 assert.match(await page.locator('#terrainMetrics').innerText(),/64 m².*40 m/);
 await page.locator('#workspaceView').click();await page.locator('[data-view="top"]').click();
 const dlPromise=page.waitForEvent('download');await page.locator('#workspaceFile').click();await page.getByRole('button',{name:'Descargar JSON'}).click();
 const dl=await dlPromise,raw=await readFile(await dl.path()),scene=JSON.parse(raw);
 assert.equal(scene.terrain.vertices.length,6);assert.equal(scene.objects.length,1);assert.equal(scene.objects[0].position.x,11);
 await page.locator('#file').setInputFiles({name:'scene.json',mimeType:'application/json',buffer:raw});
 await page.locator('dialog[data-proview-decision] [type=submit]').click();
 await page.getByText('Escena local abierta',{exact:true}).waitFor();
 assert.equal(await page.locator('#drawing polygon[data-id]').count(),1);
 // Real pointer gestures: use the SVG's current matrix to choose world-distance endpoints.
 const original=page.locator('#drawing polygon[data-id]').first();
 await original.click();
 const xBefore=Number(await page.getByLabel('X este (m)').inputValue());
 const yBefore=Number(await page.getByLabel('Y norte (m)').inputValue());
 const dragPoints=await original.evaluate(el=>{const b=el.getBBox(),m=el.getScreenCTM(),a=new DOMPoint(b.x+b.width/2,b.y+b.height/2).matrixTransform(m),z=new DOMPoint(b.x+b.width/2+1,b.y+b.height/2-.5).matrixTransform(m);return {a:{x:a.x,y:a.y},z:{x:z.x,y:z.y}}});
 await page.mouse.move(dragPoints.a.x,dragPoints.a.y);await page.mouse.down();await page.mouse.move(dragPoints.z.x,dragPoints.z.y,{steps:6});await page.mouse.up();
 assert.ok(Math.abs(Number(await page.getByLabel('X este (m)').inputValue())-xBefore-1)<1e-8);
 assert.ok(Math.abs(Number(await page.getByLabel('Y norte (m)').inputValue())-yBefore-.5)<1e-8);
 await page.locator('#undo').click();
 assert.equal(Number(await page.getByLabel('X este (m)').inputValue()),xBefore);
 await page.locator('#redo').click();
 await page.getByRole('button',{name:'Duplicar selección'}).click();
 assert.equal(await page.locator('#drawing polygon[data-id]').count(),2);
 await page.locator('#drawing polygon[data-id][aria-pressed="false"]').press('Shift+Enter');
 assert.match(await page.locator('#selectionInfo').innerText(),/2 elementos seleccionados/);
 assert.equal(await page.locator('#edit').isVisible(),false);
 await page.getByLabel('Horizontal (m)',{exact:true}).fill('1');await page.getByLabel('Vertical (m)',{exact:true}).fill('0');
 await page.locator('#move button[type="submit"],#move button:not([type])').click();
 await page.locator('#workspaceSelect').click();await page.locator('#clearSelection').click();
 await page.locator('#drawing polygon[data-id]').first().click();
 await page.getByRole('button',{name:'Bloquear objeto',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:'Duplicar selección'}).isDisabled(),true);
 await page.getByRole('button',{name:'Desbloquear objeto',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:'Duplicar selección'}).isDisabled(),false);
 await page.getByLabel('Cotas',{exact:true}).uncheck();
 assert.equal(await page.locator('#drawing .dimension').count(),0);
 await page.getByLabel('Cotas',{exact:true}).check();
 assert.ok(await page.locator('#drawing .dimension').count()>0);
 // Matrix from a single unlocked object: original remains, five new copies.
 const beforeMatrix=await page.locator('#drawing polygon[data-id]').count();
 await page.locator('#arrayTools summary').click();
 await page.locator('#array input[name=rows]').fill('2');
 await page.locator('#array input[name=columns]').fill('3');
 await page.locator('#array input[name=pitchU]').fill('4');
 await page.locator('#array input[name=pitchV]').fill('2');
 await page.getByRole('button',{name:'Crear matriz'}).click();
 assert.equal(await page.locator('#drawing polygon[data-id]').count(),beforeMatrix+5);
 await page.locator('#undo').click();
 assert.equal(await page.locator('#drawing polygon[data-id]').count(),beforeMatrix);
 await page.locator('#redo').click();
 assert.equal(await page.locator('#drawing polygon[data-id]').count(),beforeMatrix+5);
 // Baseline must include the newly created array before testing reset.
 await page.locator('#fit').click();
 const drawing=page.locator('#drawing'),base=await drawing.evaluate(el=>el.viewBox.baseVal.width);
 await page.locator('#workspaceView').click();await page.getByRole('button',{name:'Acercar',exact:true}).click();await page.locator('#workspaceView').click();
 assert.ok(Math.abs(await drawing.evaluate(el=>el.viewBox.baseVal.width)-base/1.25)<1e-5);
 const x0=await drawing.evaluate(el=>el.viewBox.baseVal.x);
 await page.locator('#workspaceView').click();await page.getByRole('button',{name:'Desplazar vista derecha'}).click();await page.locator('#workspaceView').click();
 assert.ok(await drawing.evaluate(el=>el.viewBox.baseVal.x)>x0);
 await page.locator('#fit').click();
 assert.ok(Math.abs(await drawing.evaluate(el=>el.viewBox.baseVal.width)-base)<1e-5);
 await page.getByRole('button',{name:'Medir',exact:true}).click();
 await drawing.scrollIntoViewIfNeeded();
 const endpoints=await drawing.evaluate(el=>{const b=el.viewBox.baseVal,m=el.getScreenCTM(),x=b.x+b.width*.25,y=b.y+b.height*.45;return [[x,y],[x+3,y]].map(([x,y])=>{const p=new DOMPoint(x,y).matrixTransform(m);return {x:p.x,y:p.y}})});
 await page.mouse.click(endpoints[0].x,endpoints[0].y);assert.match(await page.locator('#measurement').innerText(),/segundo punto/);
 const second=await drawing.evaluate(el=>{const b=el.viewBox.baseVal,p=new DOMPoint(b.x+b.width*.25+3,b.y+b.height*.45).matrixTransform(el.getScreenCTM());return {x:p.x,y:p.y}});
 await page.mouse.click(second.x,second.y);
 const measured=await page.locator('#measurement').innerText();assert.match(measured,/Distancia proyectada: .* m/);
 const value=Number(measured.match(/([\d.]+) m/)[1]);assert.ok(Math.abs(value-3)<.05);
 await page.mouse.click(second.x,second.y+40);assert.match(await page.locator('#measurement').innerText(),/2 tramos/);
 await page.locator('#undoMeasure').click();assert.equal(await page.locator('[data-distance]').count(),1);
 await page.mouse.click(second.x,second.y,{button:'right'});assert.equal(await page.locator('[data-distance]').count(),0);
 await page.getByRole('button',{name:'Medir',exact:true}).click();
 assert.equal(await page.locator('#measurement').innerText(),'');
 await page.getByRole('button',{name:'Medir',exact:true}).click();
 await page.locator('#measureKind').selectOption('angle');
 const measureAt=async pts=>{
  const coords=await drawing.evaluate((el,pts)=>{const b=el.viewBox.baseVal,m=el.getScreenCTM();return pts.map(([x,y])=>{const p=new DOMPoint(b.x+b.width*.4+x,b.y+b.height*.35+y).matrixTransform(m);return {x:p.x,y:p.y}})},pts);
  for(const p of coords)await page.mouse.click(p.x,p.y);
 };
 await measureAt([[2,0],[0,0],[0,2]]);
 assert.match(await page.locator('#measurement').innerText(),/Ángulo proyectado: 90\.00°/);
 await page.locator('#measureKind').selectOption('area');
 await measureAt([[0,0],[3,0],[3,2],[0,2]]);
 await page.locator('#finishMeasure').click();
 const area=await page.locator('#measurement').innerText();
 assert.match(area,/Área proyectada:/);assert.ok(Math.abs(Number(area.match(/([\d.]+) m²/)[1])-6)<.05);
 await page.locator('#clearMeasure').click();assert.match(await page.locator('#measurement').innerText(),/0 puntos/);
 await page.getByRole('button',{name:'Medir',exact:true}).click();
 await page.locator('#measureKind').evaluate(el=>{el.value='distance';el.dispatchEvent(new Event('change',{bubbles:true}))});
 // Import a synthetic material from the established format; preview must not mutate the library.
 const catalogCount=await page.locator('#material option').count();
 const starter=JSON.parse(await readFile(new URL('../../../docs/proview/biblioteca-inicial.evp-materials.json',import.meta.url),'utf8'));
 const material={...starter.materials[0],id:'ev.proview.test.browser.material',name:'Madera nueva QA',dimensions:{lengthM:4,widthM:.12,heightM:.06}};
 const inputPack={...starter,packageId:'ev.proview.test.browser',materials:[material]},buffer=Buffer.from(JSON.stringify(inputPack));
 const file=page.locator('#materialFile');
 await file.setInputFiles({name:'nuevo.evp-materials.json',mimeType:'application/json',buffer});
 await page.locator('#libraryPreview').waitFor();
 assert.match(await page.locator('#packageRows').innerText(),/Nuevo/);
 assert.equal(await page.locator('#material option').count(),catalogCount);
 await page.getByRole('button',{name:'Confirmar importación'}).click();
 assert.equal(await page.locator('#material option').count(),catalogCount+1);
 await file.setInputFiles({name:'nuevo.evp-materials.json',mimeType:'application/json',buffer});
 await page.locator('#libraryPreview').waitFor();
 assert.match(await page.locator('#packageRows').innerText(),/Ya existente/);
 await page.getByRole('button',{name:'Confirmar importación'}).click();
 assert.equal(await page.locator('#material option').count(),catalogCount+1);
 await file.setInputFiles({name:'conflicto.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...inputPack,materials:[{...material,name:'Distinto'}]}))});
 await page.locator('#libraryPreview').waitFor();
 assert.equal(await page.getByRole('button',{name:'Confirmar importación'}).isDisabled(),true);
 await page.getByRole('button',{name:'Cancelar',exact:true}).click();
 await page.getByLabel('Buscar materiales').fill('Madera nueva QA');
 assert.equal(await page.locator('#material option').count(),1);
 const materialDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'Exportar material',exact:true}).click();
 const materialDl=await materialDownload;
 const exported=JSON.parse(await readFile(await materialDl.path(),'utf8'));
 assert.deepEqual(exported.materials,[material]);
 // Local editor: preview is invalidated by further input; confirmation creates a new revision.
 await page.locator('#editMaterial').click();
 await page.locator('#materialEditor input[name="name"]').fill('Madera revisada QA');
 await page.locator('#materialEditor input[name="dimensions.lengthM"]').fill('5');
 await page.getByRole('button',{name:'Revisar cambios',exact:true}).click();
 assert.match(await page.locator('#materialDraftPreview').innerText(),/r2/);
 await page.locator('#materialEditor input[name="dimensions.lengthM"]').fill('6');
 assert.equal(await page.locator('#saveMaterialDraft').isDisabled(),true);
 await page.getByRole('button',{name:'Revisar cambios',exact:true}).click();
 await page.locator('#saveMaterialDraft').click();
 assert.match(await page.locator('#libraryDetail').innerText(),/Madera revisada QA · r2 · 6/);
 assert.match(await page.locator('#libraryCount').innerText(),new RegExp((catalogCount+1)+' materiales · '+(catalogCount+2)+' revisiones'));
 await page.locator('#variantMaterial').click();
 await page.locator('#materialEditor input[name="name"]').fill('Variante QA');
 await page.getByRole('button',{name:'Revisar cambios',exact:true}).click();
 await page.locator('#saveMaterialDraft').click();
 assert.match(await page.locator('#libraryDetail').innerText(),/Variante QA · r1/);
 assert.match(await page.locator('#libraryCount').innerText(),new RegExp((catalogCount+2)+' materiales · '+(catalogCount+3)+' revisiones'));
 await page.locator('#material').selectOption(starter.materials[3].id+'@'+starter.materials[3].revision);
 await page.locator('#editMaterial').click();
 await page.locator('#materialEditor input[name="pv.vocV"]').fill('1');
 await page.getByRole('button',{name:'Revisar cambios',exact:true}).click();
 assert.equal(await page.locator('#saveMaterialDraft').isDisabled(),true);
 assert.match(await page.locator('#status').innerText(),/Voc inferior/);
 await page.locator('#cancelMaterialDraft').click();
 await page.getByLabel('Buscar materiales').fill('');
 if(process.env.EV_VISUAL_EVIDENCE){await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/proview-desktop.png',fullPage:true})}
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/proview-mobile.png',fullPage:true});
 // Fresh rectangular scene: preview, invalidation, atomic placement and undo.
 await page.reload();
 await page.locator('#leftContextTabs [data-context="all"]').click();await page.locator('#rightContextTabs [data-context="all"]').click();
 await page.locator('#workspaceView').click();await page.locator('#planMode').click();
 await page.locator('#material').selectOption(starter.materials[3].id+'@'+starter.materials[3].revision);
 await page.locator('summary').filter({hasText:'Distribución fotovoltaica'}).click();
 await page.getByRole('button',{name:'Previsualizar distribución'}).click();
 assert.match(await page.locator('#pvOutput').innerText(),/módulos/);
 await page.locator('#pvPlanning input[name=gap]').fill('100');
 assert.equal(await page.locator('#applyPv').isDisabled(),true);
 await page.getByRole('button',{name:'Previsualizar distribución'}).click();
 await page.locator('#applyPv').click();
 assert.ok(await page.locator('#drawing polygon[data-id]').count()>0);
 assert.match(await page.locator('#inventorySummary').innerText(),/W nominales/);
 await page.locator('#undo').click();
 assert.equal(await page.locator('#drawing polygon[data-id]').count(),0);
 await page.locator('#material').selectOption(starter.materials[0].id+'@'+starter.materials[0].revision);
 await page.locator('#add').click();
 await page.locator('#edit input[name=lengthM]').fill('2');
 await page.locator('#edit input[name=lengthM]').blur();
 await page.locator('summary').filter({hasText:'Despiece de perfiles'}).click();
 await page.getByRole('button',{name:'Calcular despiece'}).click();
 assert.match(await page.locator('#cutOutput').innerText(),/1 barras/);
 assert.equal(await page.locator('#exportCuts').isDisabled(),false);
 await page.locator('summary').filter({hasText:'Interferencias geométricas'}).click();
 await page.getByRole('button',{name:'Comprobar envolventes'}).click();
 assert.match(await page.locator('#overlapOutput').innerText(),/0 posibles interferencias/);
 // Exercise recently added tools in the actual browser, not merely the geometry unit tests.
 await page.reload();
 await page.locator('#leftContextTabs [data-context="all"]').click();await page.locator('#rightContextTabs [data-context="all"]').click();
 await page.locator('#workspaceView').click();await page.locator('#planMode').click();
 await page.locator('#material').selectOption(starter.materials[3].id+'@'+starter.materials[3].revision);
 await page.locator('#add').click();
 await page.locator('#workspaceView').click();await page.locator('[data-view="axon"]').click();
 await page.locator('#transformRotate').click();
 assert.ok(await page.locator('#drawing polygon[data-face]').count()>0);
 assert.equal(await page.locator('#duplicate').isDisabled(),false);
 await page.locator('#duplicate').click();
 assert.equal(await page.locator('#objects option').count(),3);
 await page.locator('#undo').click();
 assert.equal(await page.locator('#objects option').count(),2);
 await page.locator('#cameraAz').evaluate(el=>{el.value='45';el.dispatchEvent(new Event('input',{bubbles:true}))});
 // Validate local WebGL2 with Chromium software graphics, no production data.
 const gpuAvailable=await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'));
 await page.locator('#workspaceSettings').click();await page.locator('#gpuMode').click();
 if(gpuAvailable){
  assert.equal(await page.locator('#gpuMode').getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('#info').innerText(),/WebGL2/);
  assert.equal(await page.locator('#gpuDrawing').isVisible(),true);
  await page.locator('#workspaceSelect').click();await page.locator('#clearSelection').click();
  const center=await page.locator('#drawing').evaluate(svg=>{
   const a=Number(document.getElementById('cameraAz').value)*Math.PI/180,e=Number(document.getElementById('cameraEl').value)*Math.PI/180,x=10,y=6,z=.035;
   const p=new DOMPoint(x*Math.cos(a)+y*Math.sin(a),Math.sin(e)*(x*Math.sin(a)-y*Math.cos(a))-Math.cos(e)*z).matrixTransform(svg.getScreenCTM());return {x:p.x,y:p.y};
  });
  await page.mouse.click(center.x,center.y);assert.notEqual(await page.locator('#objects').inputValue(),'');
  await page.locator('#workspaceSettings').click();await page.locator('#gpuMode').click();assert.equal(await page.locator('#gpuDrawing').isVisible(),false);
 }else{assert.equal(await page.locator('#gpuMode').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('#gpuDrawing').isVisible(),false)}
 await page.locator('#workspaceView').click();await page.locator('#planMode').click();
 assert.equal(await page.locator('#drawing polygon[data-id]').count(),1);
 await page.locator('summary').filter({hasText:'Simulación solar y energética'}).click();
 await page.locator('#sunMode').selectOption('utc');
 await page.locator('#sunLat').fill('23');
 await page.locator('#sunLon').fill('-82');
 await page.locator('#sunDate').fill('2026-06-21');
 await page.locator('#sunProgress').evaluate(el=>{el.value='70';el.dispatchEvent(new Event('input',{bubbles:true}))});
 assert.match(await page.locator('#sunStatus').innerText(),/2026-06-21T/);
 await page.locator('#energyPlanning button').click();
 assert.match(await page.locator('#energyOutput').innerText(),/kWh\/día estimados/);
 await page.locator('#analyzeShade').click();
 assert.match(await page.locator('#shadeSummary').innerText(),/1 módulos analizados/);
 await page.locator('#proposeInventory').click();
 assert.match(await page.locator('#proposalSummary').innerText(),/1 partidas/);
 const portableDownload=page.waitForEvent('download');
 await page.locator('#workspaceFile').click();await page.locator('#saveProject').click();
 const portable=await readFile(await (await portableDownload).path());
 assert.ok(portable.length<=1024*1024);
 assert.equal(JSON.parse(portable).scene.objects.length,1);
 // Exercise the actual child editor protocol from an isolated same-origin parent.
 const scope={dossier:'qa-dossier',project:'qa-project',generation:'qa-generation',site:'qa-site'};
 const envelope=JSON.stringify({format:'ev-proview-scoped-local',schemaVersion:1,scope,design:portable.toString('utf8')});
 const parent=await browser.newPage({viewport:{width:1440,height:900}});
 parent.on('pageerror',e=>errors.push(e.message));
 await parent.goto('http://127.0.0.1:5173/proview/index.html');
 await parent.evaluate(scope=>{
  document.body.replaceChildren();
  window.received=[];
  const frame=document.createElement('iframe');frame.id='qa-child';frame.style='width:100%;height:850px';
  window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===frame.contentWindow)window.received.push(e.data)});
  frame.src='/proview/index.html#'+new URLSearchParams(scope);
  document.body.append(frame);
 },scope);
 const child=parent.frameLocator('#qa-child');
 await child.locator('#material option').nth(3).waitFor({state:'attached'});
 await child.locator('#leftContextTabs [data-context="all"]').click();await child.locator('#rightContextTabs [data-context="all"]').click();
 await child.locator('#workspaceFile').click();await child.locator('#studioReview').click();
 assert.match(await child.locator('#status').innerText(),/espera la conexión/);
 await parent.evaluate(()=>document.querySelector('#qa-child').contentWindow.postMessage({type:'proview-initialize',nonce:'invalid-init',raw:'not-json'},location.origin));
 await parent.waitForFunction(()=>window.received.some(m=>m.type==='proview-init-error'&&m.nonce==='invalid-init'));
 await child.locator('#workspaceFile').click();await child.locator('#studioReview').click();
 assert.match(await child.locator('#status').innerText(),/espera la conexión/);
 assert.equal(await parent.evaluate(()=>window.received.some(m=>m.type==='proview-review')),false);
 await parent.evaluate(raw=>document.querySelector('#qa-child').contentWindow.postMessage({type:'proview-initialize',nonce:'valid-init',raw},location.origin),envelope);
 await parent.waitForFunction(()=>window.received.some(m=>m.type==='proview-initialized'&&m.nonce==='valid-init'));
 await child.getByText('Proyecto completo recuperado',{exact:true}).waitFor();
 await child.locator('#workspaceView').click();await child.locator('#planMode').click();
 assert.equal(await child.locator('#drawing polygon[data-id]').count(),1);
 await child.locator('#workspaceFile').click();await child.locator('#studioReview').click();
 await parent.waitForFunction(()=>window.received.some(m=>m.type==='proview-review'));
 const message=await parent.evaluate(()=>window.received.find(m=>m.type==='proview-review'));
 assert.deepEqual(JSON.parse(message.raw).scope,scope);
 assert.equal(JSON.parse(JSON.parse(message.raw).design).scene.objects.length,1);
 await parent.evaluate(()=>document.querySelector('#qa-child').contentWindow.postMessage({type:'proview-initialize',raw:null},location.origin));
 assert.equal(await child.locator('#drawing polygon[data-id]').count(),1);
 await parent.close();
 // Representative mixed civil + electrical installation, all pieces derived
 // from validated catalog records. Illustrative geometry, not a rated building.
 const {createScene,addObject,objectFromMaterial,editObject}=await import('../src/lib/proview/geometry.js');
 const {planWall,buildWall}=await import('../src/lib/proview/architecture.js');
 const {createMaterialLibrary}=await import('../src/lib/proview/material-library.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const {proposeInventory}=await import('../src/lib/proview/inventory-proposal.js');
 const schema=JSON.parse(await readFile(new URL('../../../docs/proview/material-package.schema.json',import.meta.url),'utf8'));
 const initial=JSON.parse(await readFile(new URL('../../../docs/proview/biblioteca-inicial.evp-materials.json',import.meta.url),'utf8'));
 const wall={...initial.materials[0],id:'ev.proview.test.building.wall',name:'Pared maciza de demostración',category:'architecture',unit:'m3',dimensions:{lengthM:1,widthM:1,heightM:1},densityKgM3:1000,appearance:{color:'#b5b6ae'}};
 const steel=initial.materials[1],roof=initial.materials[2],pv={...initial.materials[3],appearance:{...initial.materials[3].appearance,detail:{style:'pv',frameWidthM:.025,cellRows:6,cellColumns:10}}};
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify({...initial,materials:[wall,steel,roof,pv]}));
 let model=createScene('qa-complete-building',10,9),serial=0;
 const next=()=> 'part-'+(++serial);
 for(const spec of [
  {lengthM:6,originX:2,originY:3,angleDeg:0,openings:[{x:2.4,z:0,widthM:1.2,heightM:2.2}]},
  {lengthM:4,originX:8,originY:3,angleDeg:90,openings:[{x:1,z:1,widthM:1.5,heightM:1.2}]},
  {lengthM:6,originX:8,originY:7,angleDeg:180},
  {lengthM:4,originX:2,originY:7,angleDeg:270}
 ]){
  const options={...spec,heightM:3,thicknessM:.15};
  model=buildWall(model,wall,options,planWall(options).segments.map(next)).scene;
 }
 for(const [x,y] of [[2,3],[8,3],[8,7],[2,7]]){
  const id=next();model=addObject(model,objectFromMaterial(steel,id,{x,y,z:1.5}));
  model=editObject(model,id,{dimensions:{...steel.dimensions,lengthM:3},rotation:{x:0,y:-90,z:0}});
 }
 for(let x=0;x<2;x++)for(let y=0;y<4;y++)model=addObject(model,objectFromMaterial(roof,next(),{x:3.5+x*3,y:3.5+y,z:3.015}));
 for(let x=0;x<3;x++)for(let y=0;y<2;y++)model=addObject(model,objectFromMaterial(pv,next(),{x:3+x*1.9,y:4.35+y*1.3,z:3.13}));
 const inventory=proposeInventory(model,lib);
 assert.equal(inventory.items.length,4);
 assert.equal(inventory.items.find(i=>i.materialRef.id===pv.id).quantity,6);
 const whole=await browser.newPage({viewport:{width:1440,height:900}});whole.on('pageerror',e=>errors.push(e.message));whole.on('dialog',d=>d.accept());
 await whole.goto('http://127.0.0.1:5173/proview/index.html');
 await whole.locator('#leftContextTabs [data-context="all"]').click();await whole.locator('#rightContextTabs [data-context="all"]').click();
 await whole.locator('#material option').nth(3).waitFor({state:'attached'});
 await whole.locator('#projectFile').setInputFiles({name:'building.json',mimeType:'application/json',buffer:Buffer.from(encodeProject(model,lib))});
 await whole.locator('dialog[data-proview-decision] [type=submit]').click();
 await whole.getByText('Proyecto completo recuperado',{exact:true}).waitFor();
 await whole.locator('#workspaceView').click();await whole.locator('#planMode').click();
 assert.equal(await whole.locator('#drawing polygon[data-id]').count(),model.objects.length);
 await whole.locator('#workspaceView').click();await whole.locator('[data-view="axon"]').click();
 await whole.locator('#cameraAz').evaluate(el=>{el.value='135';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await whole.locator('#fit').click();
 assert.ok(await whole.locator('#drawing polygon[data-face]').count()>0);
 if(process.env.EV_VISUAL_EVIDENCE)await whole.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/proview-complete-building-svg.png'});
 if(gpuAvailable){
  await whole.locator('#workspaceSettings').click();await whole.locator('#gpuMode').click();
  assert.equal(await whole.locator('#gpuMode').getAttribute('aria-pressed'),'true');
  assert.match(await whole.locator('#info').innerText(),/WebGL2/);
  if(process.env.EV_VISUAL_EVIDENCE)await whole.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/proview-complete-building-gpu.png'});
 }
 console.log('PROVIEW_COMPLETE_BUILDING '+JSON.stringify({objects:model.objects.length,materialReferences:inventory.items.length,solarModules:6,gpuAvailable}));
 await whole.close();
 // Import distinct actual images through the UI and verify switching, calibration,
 // and persistence without any change to the material count.
 const refs=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 refs.on('pageerror',e=>errors.push(e.message));refs.on('dialog',d=>d.accept());
 await refs.goto('http://127.0.0.1:5173/proview/index.html');
 await refs.locator('#leftContextTabs [data-context="all"]').click();await refs.locator('#rightContextTabs [data-context="all"]').click();
 await refs.locator('#material option').nth(3).waitFor({state:'attached'});
 const pictures=await refs.evaluate(()=>['#005599','#cc6633'].map(color=>{const c=document.createElement('canvas');c.width=96;c.height=64;const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,96,64);return c.toDataURL('image/png').split(',')[1]}));
 await refs.locator('#terrainReference summary').click();
 await refs.locator('#workspaceView').click();await refs.locator('button[data-view="top"]').click();
 await refs.locator('#referenceFile').setInputFiles({name:'top.png',mimeType:'image/png',buffer:Buffer.from(pictures[0],'base64')});
 await refs.locator('#status').filter({hasText:'Imagen privada incorporada a Superior'}).waitFor();
 await refs.locator('#workspaceView').click();await refs.locator('button[data-view="front"]').click();assert.equal(await refs.locator('#referenceView').inputValue(),'front');
 assert.equal(await refs.locator('#referenceRemove').isDisabled(),true);
 await refs.locator('#referenceFile').setInputFiles({name:'front.png',mimeType:'image/png',buffer:Buffer.from(pictures[1],'base64')});
 await refs.locator('#status').filter({hasText:'Imagen privada incorporada a Frontal'}).waitFor();
 await refs.locator('#referenceWidth').fill('10');await refs.locator('#referenceHeight').fill('3');await refs.locator('#referenceApply').click();
 await refs.locator('#workspaceView').click();await refs.locator('button[data-view="front"]').click();
 const front=refs.locator('[data-view-reference="front"]');assert.equal(await front.count(),1);
 const frontData=await front.getAttribute('href');assert.equal(await front.getAttribute('height'),'3');
 await refs.locator('#workspaceView').click();await refs.locator('button[data-view="back"]').click();assert.equal(await refs.locator('[data-view-reference]').count(),0);
 await refs.locator('#workspaceView').click();await refs.locator('button[data-view="front"]').click();
 await refs.locator('#referenceOpacity').fill('35');await refs.locator('#referenceRotation').fill('30');await refs.locator('#referenceLocked').check();await refs.locator('#referenceApply').click();
 assert.equal(await front.getAttribute('opacity'),'0.35');assert.match(await front.getAttribute('transform'),/rotate\(-30 /);
 assert.equal(await refs.locator('#referenceFile').isDisabled(),true);assert.equal(await refs.locator('#referenceRemove').isDisabled(),true);assert.equal(await refs.locator('#referenceCalibrate').isDisabled(),true);
 for(const [v,label] of [['back','Posterior'],['left','Izquierda'],['right','Derecha'],['bottom','Inferior']]){
  await refs.locator('#workspaceView').click();await refs.locator('button[data-view="'+v+'"]').click();assert.equal(await refs.locator('#referenceView').inputValue(),v);
  await refs.locator('#referenceFile').setInputFiles({name:v+'.png',mimeType:'image/png',buffer:Buffer.from(pictures[0],'base64')});
  await refs.locator('#status').filter({hasText:'Imagen privada incorporada a '+label}).waitFor();
  await refs.locator('#referenceOpacity').fill('60');await refs.locator('#referenceApply').click();
  assert.equal(await refs.locator('[data-view-reference="'+v+'"]').getAttribute('opacity'),'0.6');
 }
 await refs.locator('#workspaceView').click();await refs.locator('button[data-view="front"]').click();assert.equal(await refs.locator('#referenceLocked').isChecked(),true);
 await refs.locator('#referenceLocked').uncheck();await refs.locator('#referenceApply').click();assert.equal(await refs.locator('#referenceRemove').isDisabled(),false);

 await refs.locator('#workspaceView').click();await refs.locator('button[data-view="top"]').click();assert.equal(await refs.locator('#referenceWidth').inputValue(),'20');
 await refs.locator('#referenceDistance').fill('8');
 await refs.locator('#referenceCalibrate').click();
 const anchors=await refs.locator('#drawing').evaluate(svg=>[[2,2],[6,2]].map(([x,y])=>{const p=new DOMPoint(x,-y).matrixTransform(svg.getScreenCTM());return {x:p.x,y:p.y}}));
 await refs.mouse.click(anchors[0].x,anchors[0].y);await refs.mouse.click(anchors[1].x,anchors[1].y);
 await refs.locator('#status').filter({hasText:'Imagen calibrada con dos puntos'}).waitFor();
 assert.ok(Math.abs(Number(await refs.locator('#referenceWidth').inputValue())-40)<.1);
 const dlRefs=refs.waitForEvent('download');await refs.locator('#workspaceFile').click();await refs.locator('#saveProject').click();
 const refBytes=await readFile(await (await dlRefs).path()),refScene=JSON.parse(refBytes).scene;
 assert.equal(refScene.references.front.data,frontData);
 assert.equal(Object.keys(refScene.references).length,6);
 assert.equal(refScene.references.front.opacity,.35);assert.equal(refScene.references.front.rotation,30);assert.equal(refScene.references.front.locked,false);
 for(const v of ['back','left','right','bottom'])assert.equal(refScene.references[v].opacity,.6);

 assert.notEqual(refScene.references.top.data,frontData);assert.equal(refScene.objects.length,0);
 await refs.locator('#projectFile').setInputFiles({name:'references.json',mimeType:'application/json',buffer:refBytes});
 await refs.locator('dialog[data-proview-decision] [type=submit]').click();
 await refs.getByText('Proyecto completo recuperado',{exact:true}).waitFor();
 await refs.locator('#workspaceView').click();await refs.locator('button[data-view="front"]').click();assert.equal(await front.getAttribute('href'),frontData);
 await refs.locator('#referenceRemove').click();assert.equal(await front.count(),0);
 await refs.locator('#workspaceView').click();await refs.locator('button[data-view="top"]').click();assert.equal(await refs.locator('#referenceRemove').isDisabled(),false);
 // Test direct drag in the normal 3D workspace with a top camera preset.
 await refs.locator('#referenceRemove').click();await refs.locator('#material').selectOption(initial.materials[3].id+'@'+initial.materials[3].revision);await refs.locator('#add').click();
 await refs.locator('#transformMove').click();
 const beforeX=Number(await refs.locator('#edit input[name=x]').inputValue()),beforeY=Number(await refs.locator('#edit input[name=y]').inputValue());
 await refs.locator('#workspaceSelect').click();await refs.locator('#clearSelection').click();
 const gesture=await refs.locator('#drawing').evaluate((svg,p)=>{const m=svg.getScreenCTM();return [[p.x,p.y],[p.x+1,p.y+.5]].map(([x,y])=>{const a=new DOMPoint(x,-y).matrixTransform(m);return {x:a.x,y:a.y}})},{x:beforeX,y:beforeY});
 await refs.mouse.move(gesture[0].x,gesture[0].y);await refs.mouse.down();await refs.mouse.move(gesture[1].x,gesture[1].y,{steps:8});await refs.mouse.up();
 assert.ok(Math.abs(Number(await refs.locator('#edit input[name=x]').inputValue())-beforeX-1)<.11);
 assert.ok(Math.abs(Number(await refs.locator('#edit input[name=y]').inputValue())-beforeY-.5)<.11);
 // Place a second panel by clicking the calibrated top plane, then transform both together.
 await refs.locator('#placementDepth').fill('2');
 await refs.locator('#placePointer').click();
 const placement=await refs.locator('#drawing').evaluate(svg=>{const p=new DOMPoint(4,-4).matrixTransform(svg.getScreenCTM());return {x:p.x,y:p.y}});
 await refs.mouse.click(placement.x,placement.y);
 await refs.locator('#status').filter({hasText:'Pieza colocada con el ratón'}).waitFor();
 assert.equal(Number(await refs.locator('#edit input[name=x]').inputValue()),4);
 assert.equal(Number(await refs.locator('#edit input[name=y]').inputValue()),4);
 assert.ok(Math.abs(Number(await refs.locator('#edit input[name=z]').inputValue())-(2+initial.materials[3].dimensions.heightM/2))<1e-8);
 await refs.locator('#workspaceSelect').click();await refs.locator('#selectAllVisible').click();
 assert.match(await refs.locator('#selectionInfo').innerText(),/2 elementos seleccionados/);
 assert.equal(await refs.locator('[data-transform-gizmo]').count(),1);
 assert.equal(await refs.locator('#transformScale').isDisabled(),false);
 const beforeGroup=refs.waitForEvent('download');await refs.locator('#workspaceFile').click();await refs.locator('#saveProject').click();const groupA=JSON.parse(await readFile(await (await beforeGroup).path(),'utf8')).scene.objects;
 const handle=await refs.locator('line[data-transform-axis="x"][data-transform-mode="move"]').evaluate(el=>{const m=el.getScreenCTM(),p=new DOMPoint(Number(el.getAttribute('x2')),Number(el.getAttribute('y2'))).matrixTransform(m),q=new DOMPoint(Number(el.getAttribute('x2'))+1,Number(el.getAttribute('y2'))).matrixTransform(m);return {p:{x:p.x,y:p.y},q:{x:q.x,y:q.y}}});
 await refs.mouse.move(handle.p.x,handle.p.y);await refs.mouse.down();await refs.mouse.move(handle.q.x,handle.q.y,{steps:8});await refs.mouse.up();
 const afterGroup=refs.waitForEvent('download');await refs.locator('#workspaceFile').click();await refs.locator('#saveProject').click();const groupB=JSON.parse(await readFile(await (await afterGroup).path(),'utf8')).scene.objects;
 for(let i=0;i<2;i++){assert.ok(Math.abs(groupB[i].position.x-groupA[i].position.x-1)<.11);assert.deepEqual(groupA[i].dimensions,groupB[i].dimensions)}
 await refs.locator('#workspaceSelect').click();await refs.locator('#clearSelection').click();
 await refs.locator('#boxSelect').click();
 const box=await refs.locator('#drawing').evaluate(svg=>{const m=svg.getScreenCTM();return [[1,1],[15,9]].map(([x,y])=>{const p=new DOMPoint(x,-y).matrixTransform(m);return {x:p.x,y:p.y}})});
 await refs.mouse.move(box[0].x,box[0].y);await refs.mouse.down();await refs.mouse.move(box[1].x,box[1].y,{steps:6});await refs.mouse.up();
 assert.match(await refs.locator('#selectionInfo').innerText(),/2 elementos seleccionados/);
 console.log('PASS independent reference images, calibrated two-point scaling, direct 3D manipulation, calibrated pointer placement and group box selection');
 await refs.locator('#material').selectOption(initial.materials[1].id+'@'+initial.materials[1].revision);
 await refs.locator('#placementDepth').fill('3');
 await refs.locator('#traceProfile').click();
 const tracePoints=await refs.locator('#drawing').evaluate(svg=>[[2,8],[5,8]].map(([x,y])=>{const p=new DOMPoint(x,-y).matrixTransform(svg.getScreenCTM());return {x:p.x,y:p.y}}));
 await refs.mouse.click(tracePoints[0].x,tracePoints[0].y);await refs.mouse.move(tracePoints[1].x,tracePoints[1].y);
 assert.ok(await refs.locator('[data-trace]').count()>0);
 await refs.mouse.click(tracePoints[1].x,tracePoints[1].y);
 await refs.locator('#status').filter({hasText:'Perfil trazado entre dos puntos'}).waitFor();
 assert.equal(Number(await refs.locator('#edit input[name=lengthM]').inputValue()),3);
 assert.equal(Number(await refs.locator('#edit input[name=z]').inputValue()),3);
 await refs.locator('#traceProfile').click();await refs.keyboard.press('Escape');
 assert.equal(await refs.locator('#traceProfile').getAttribute('aria-pressed'),'false');
 const tracedFile=refs.waitForEvent('download');await refs.locator('#workspaceFile').click();await refs.locator('#saveProject').click();
 const traced=JSON.parse(await readFile(await (await tracedFile).path(),'utf8')).scene;
 assert.equal(traced.objects.length,3);assert.equal(traced.objects[2].materialRef.id,initial.materials[1].id);
 // Load the previously validated architecture material, then trace a new wall.
 await refs.locator('#projectFile').setInputFiles({name:'building.json',mimeType:'application/json',buffer:Buffer.from(encodeProject(model,lib))});
 await refs.locator('dialog[data-proview-decision] [type=submit]').click();
 await refs.getByText('Proyecto completo recuperado',{exact:true}).waitFor();
 await refs.locator('#material').selectOption(wall.id+'@'+wall.revision);
 await refs.locator('details').filter({has:refs.locator('#wallBuilder')}).first().locator('summary').click();
 await refs.locator('#wallBuilder input[name=height]').fill('3');await refs.locator('#wallBuilder input[name=thickness]').fill('0.15');
 await refs.locator('#traceWall').click();
 const wallPoints=await refs.locator('#drawing').evaluate(svg=>[[1,1],[5,1]].map(([x,y])=>{const p=new DOMPoint(x,-y).matrixTransform(svg.getScreenCTM());return {x:p.x,y:p.y}}));
 for(const p of wallPoints)await refs.mouse.click(p.x,p.y);
 await refs.locator('#status').filter({hasText:'Pared trazada sobre el terreno'}).waitFor();
 assert.match(await refs.locator('#wallResult').innerText(),/1\.800 m³/);
 console.log('PASS traced catalog profile and traced bulk wall from two clicks');
 const roofScene=addObject(createScene('roof-array-browser',20,12),{...objectFromMaterial(wall,'roof-array',{x:10,y:6,z:4}),dimensions:{lengthM:6,widthM:4,heightM:.15},rotation:{x:0,y:-20,z:35}});
 await refs.locator('#projectFile').setInputFiles({name:'roof.json',mimeType:'application/json',buffer:Buffer.from(encodeProject(roofScene,lib))});
 await refs.locator('dialog[data-proview-decision] [type=submit]').click();
 await refs.getByText('Proyecto completo recuperado',{exact:true}).waitFor();
 await refs.locator('#objects').selectOption('roof-array');
 await refs.locator('#material').selectOption(pv.id+'@'+pv.revision);
 await refs.locator('#roofPv summary').click();
 await refs.locator('#roofPreview').click();
 const layoutText=await refs.locator('#roofResult').innerText();const count=Number(layoutText.match(/^(\d+) paneles/)?.[1]);
 assert.ok(count>0);assert.match(layoutText,/0 posiciones con interferencias/);
 await refs.locator('#roofApply').click();await refs.locator('#status').filter({hasText:'Paneles incorporados sobre cubierta'}).waitFor();
 const roofFile=refs.waitForEvent('download');await refs.locator('#workspaceFile').click();await refs.locator('#saveProject').click();const roofSaved=JSON.parse(await readFile(await (await roofFile).path(),'utf8')).scene;
 assert.equal(roofSaved.objects.length,count+1);assert.ok(roofSaved.objects.slice(1).every(o=>o.materialRef.id===pv.id));
 await refs.locator('#objects').selectOption('roof-array');await refs.locator('#roofPreview').click();
 assert.match(await refs.locator('#roofResult').innerText(),/^0 paneles/);assert.equal(await refs.locator('#roofApply').isDisabled(),true);
 console.log('PASS inclined roof PV array and duplicate layout prevention');
 await refs.close();
 assert.deepEqual(errors,[]);
 console.log('PASS Chromium: five-view editing, draft guard, move, history, polygon, export/import and responsive width');
}finally{await browser.close()}
