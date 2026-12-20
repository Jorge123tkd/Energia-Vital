// Render actual pinned contract models with synthetic fields, no commercial API or sign operation.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {modelCatalog} from '../../api/src/contract-models.ts';
import {renderModelContract} from '../src/lib/contract-model-print.js';
import {contractStepIssues} from '../src/lib/contract-flow.js';
import {STUDIO_DOCUMENT_BRAND,STUDIO_DOCUMENT_CSS} from '../src/lib/studio-document-style.ts';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const out=process.env.RUNNER_TEMP+'/contract-check';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const groups=[
 {fields:[['supplier','Proveedor'],['customer','Cliente'],['site','Lugar']]},
 {fields:[['scope','Alcance'],['schedule','Plazos'],['obligations','Obligaciones'],['changes','Cambios'],['delivery','Entrega']]},
 {fields:[['warranty','Garantía'],['payment','Pago']]}
];
const shared=['equipment_customer','technical_conditions','guarantee_equipment','notices_supplier','notices_customer'];
const costFields=['cost_materials','cost_labor','cost_fuel','cost_other'].map(k=>[k,k]);
try{
 const page=await browser.newPage({viewport:{width:1024,height:850}});
 await page.route('**/*',r=>r.abort()); // No network at any stage.
 for(const [type,id] of [['persona','simplificado-v1'],['estatal','marco-empresarial-v1']]){
  const catalog=await modelCatalog(type,null);
  assert.deepEqual(catalog.allowed,[id]);const model=catalog.models.find(m=>m.id===id),enterprise=type==='estatal';
  const modelFields=[...shared,...(enterprise?['coordinator_supplier','coordinator_customer']:['guarantee_installation','guarantee_service'])].map(k=>[k,k]);
  const keys=[...groups.flatMap(g=>g.fields),...modelFields].map(([k])=>k);
  const terms=Object.fromEntries(keys.map(k=>[k,'CAMPO_'+k+'_SINTETICO']));
  Object.assign(terms,{subject:'Proyecto <sintético>',document_date:'2026-01-02',template_id:id,template_sha256:model.digest});
  const quote={id:'QUOTE-SYNTHETIC',title:'Proyecto de prueba',total_cents:150000,subtotal_cents:150000,taxes_cents:0,freight_cents:0,discount_cents:0,valid_until:'2026-12-31',items:[{description:'Montaje <prueba>',quantity:2,unit_price_usd_cents:75000,line_total_usd_cents:150000,internal_cost_cents:123,internal_note:'NEVER_PUBLIC_COST'}]};
  const costs={cost_materials:900,cost_labor:500,cost_fuel:100,cost_other:0};
  if(enterprise)Object.assign(terms,Object.fromEntries(Object.entries(costs).map(([k,v])=>[k,String(v*100)])));
  const input={modelId:id,allowedModels:catalog.allowed,legacy:false,reference:'CTR-SYNTHETIC',terms,groups,modelFields,costFields,costs,total:quote.total_cents};
  for(let step=0;step<5;step++)assert.deepEqual(contractStepIssues(step,input),[]);
  assert.ok(contractStepIssues(1,{...input,terms:{...terms,supplier:''}}).length);
  if(enterprise)assert.ok(contractStepIssues(4,{...input,costs:{...costs,cost_labor:499}}).length);
  const draft={reference:input.reference,revision:1,terms};
  assert.throws(()=>renderModelContract({...model,digest:'incorrecto'},draft,quote,false,'',''),/Versión contractual/);
  const html=renderModelContract(model,draft,quote,false,STUDIO_DOCUMENT_BRAND,STUDIO_DOCUMENT_CSS);
  assert.ok(!html.includes('NEVER_PUBLIC_COST'));
  assert.ok(html.includes('&lt;prueba&gt;'));
  assert.ok(html.includes('BORRADOR PARA REVISIÓN'));
  assert.ok(!html.includes('{{coordinator_')&&!html.includes('{{notices_'));
  await page.setContent(html.replace('<body>','<body><p style="border:2px solid red">EJEMPLO SINTÉTICO · NO VÁLIDO PARA FIRMA</p>'));
  const body=await page.locator('body').innerText();
  for(const k of keys)assert.ok(body.includes(terms[k]),'missing '+id+' '+k);
  assert.match(body,/1500\.00 USD/);assert.match(body,/Firma: /);
  assert.equal(await page.locator('.annex').count(),model.annexes.length);
  const pdf=await page.pdf({format:'A4',preferCSSPageSize:true,printBackground:true});
  assert.ok(pdf.subarray(0,5).toString()==='%PDF-'&&pdf.length>10000);
  await writeFile(out+'/'+id+'.pdf',pdf);
  const approved=renderModelContract(model,draft,quote,true,STUDIO_DOCUMENT_BRAND,STUDIO_DOCUMENT_CSS);
  assert.ok(approved.includes('VERSIÓN APROBADA PARA FIRMA')&&!approved.includes('BORRADOR PARA REVISIÓN'));
  console.log('PASS actual',id,'all editable fields, matching total, annexes, printable PDF, approval status and exclusion of private cost');
 }
}finally{await browser.close()}
