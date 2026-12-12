#!/usr/bin/env node
'use strict';
// Verificador estricto del informe npm audit --json sobre el lockfile candidato.
// No usa credenciales ni modifica dependencias. Rechaza salida de red incompleta.
const fs = require('node:fs');

function assess(report) {
  if (!report || typeof report !== 'object' || report.error ||
      !report.metadata || !report.metadata.vulnerabilities) {
    throw new Error('npm audit no produjo un informe válido; se bloquea la salida');
  }
  const counts=report.metadata.vulnerabilities;
  for(const severity of ['critical','high','moderate','low']) {
    if(!Number.isSafeInteger(counts[severity]) || counts[severity]<0) {
      throw new Error('Conteo npm audit inválido: '+severity);
    }
  }
  const blocked=counts.critical+counts.high+counts.moderate;
  return {critical:counts.critical,high:counts.high,moderate:counts.moderate,
    low:counts.low,ready:blocked===0};
}

if(require.main===module) {
  try {
    const report=JSON.parse(fs.readFileSync(0,'utf8'));
    const result=assess(report);
    console.log('Resumen audit del candidato:', JSON.stringify(result));
    if(!result.ready){
      // Report the affected dependencies and remediation metadata without printing credentials or environment.
      for(const [name,entry] of Object.entries(report.vulnerabilities||{})){
        if(!['critical','high','moderate'].includes(entry.severity))continue;
        console.log('Dependencia bloqueada:',JSON.stringify({name,severity:entry.severity,range:entry.range,fixAvailable:entry.fixAvailable,advisories:(entry.via||[]).map(v=>typeof v==='string'?v:{title:v.title,url:v.url,range:v.range})}));
      }
      process.exitCode=2;
    }
  } catch(error) {
    console.error(error.message);
    process.exitCode=3;
  }
}
module.exports={assess};
