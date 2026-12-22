"""Assemble the tested release. No network, credentials or deployment here."""
import argparse,hashlib,json,shutil,re
if not __debug__:raise RuntimeError("Se requiere validación de archivos")
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
root=Path(__file__).resolve().parent
def sha(b):
 return hashlib.sha256(b).hexdigest()
def validated(path,digest):
 assert sha(path.read_bytes())==digest
 with ZipFile(path) as z:
  assert z.testzip() is None
  raw=z.read('manifest.json')
  doc=json.loads(raw)
  assert doc['status']=='PREPARED_NOT_PUBLISHED'
  assert len(z.namelist())==len(doc['files'])+1
  assert set(z.namelist())==set(doc['files'])|{'manifest.json'}
  for name,entry in doc['files'].items():
   assert not name.startswith('/') and '..' not in name and ':' not in name and '\\' not in name
   data=z.read(name)
   assert entry['bytes']==len(data) and entry['sha256']==sha(data)
  return doc,sha(raw)
def public(doc):
 return {k:v['sha256'] for k,v in doc['files'].items() if k.startswith('dist/') and (k.endswith(('.html','.js','.css')) or (k.startswith('dist/evpro/vidcut/') and k.endswith(('.svg','.png'))))}
def build(a):
 p=a.out
 p.mkdir(parents=True,exist_ok=False)
 lib=p/'lib'
 lib.mkdir()
 pinsOld=[
  ('0fe2e461b872c75caf9175cd488ae91970a5ff07','31d5f4ece91f3da2b98cf0deb8d9a96652c0853c61fb78e7d22a9611e4981c4f'),
  ('bd290beec2a862fbc5a6b368263f523de3701e08','ee2b23bf65ec30df1f03a2e129fd635fa51cbdade6fc7271d214909122d4beb3'),
  ('6ecf07e0c29fbf78916e635e5fcd81f0675b213c','ce950bf25be5d37d6eeb4ea907bd8b22a708b2e4972d3eaeaf686c1cbd7e9693'),
  ('880690ddf18922c3df4b8d73e582b38efc92f5e4','162f4495a186a573f1698014296a5c5304f808357240e49f397f667e0982effd')]
 priors={}
 for path,(commit,digest) in zip([a.previous,a.patch,a.cloud,a.gestion],pinsOld,strict=True):
  old,_=validated(path,digest)
  assert old['candidate']==commit
  priors[commit]=public(old)
 assert re.fullmatch('[a-f0-9]{40}',a.candidate) and all(re.fullmatch('[a-f0-9]{64}',x) for x in (a.web_sha,a.api_sha))
 api,apih=validated(a.api,a.api_sha)
 web,webh=validated(a.web,a.web_sha)
 priorApi,_=validated(a.gestion_api,'1e756c82460d079a4097ae37b171b67dc960911a44d937aaf16da87916fe7e8d')
 assert priorApi['candidate']==old['candidate'] and priorApi['files']==api['files']
 # Outside VidCut the new Pages build must be equivalent to the last full release.
 def stable(doc):
  return {k:v for k,v in doc['files'].items() if not k.startswith(('dist/evpro/vidcut/','compiled/'))}
 assert stable(web)==stable(old)
 assert 'dist/evpro/vidcut/motion.js' in web['files']

 assert web['candidate']==api['candidate']==a.candidate and a.candidate not in priors
 with ZipFile(a.web) as z,ZipFile(a.cloud) as cloud:
  assert z.read('wrangler.toml')==cloud.read('wrangler.toml')
  assert b'evpro-vidcut-private' in z.read('wrangler.toml')
 assert 'functions/api/vidcut/[[path]].js' in web['files'] and 'dist/evpro/vidcut/cloud.js' in web['files']
 assert all(name in web['files'] for name in ['dist/proview/index.html','dist/studio-engineering/app.js','functions/api/[[path]].js','dist/evpro/vidcut/favicon.svg','dist/evpro/vidcut/projects.js','dist/evpro/vidcut/engine.js','dist/conectividad.html'])
 names=sorted(x.split('/')[-1] for x in api['files'] if x.startswith('migrations/'))
 assert len(names)==43 and all(n.startswith(f'{i:03}_') for i,n in enumerate(names,1))
 assert names[-2:]==['042_studio_economy.sql','043_product_intake.sql']
 cfg=dict(compatibleTag='bonaire-'+old['candidate'][:12],privateVidcut=True,predecessors=priors,previousTag='bonaire-'+pinsOld[0][0][:12],candidate=web['candidate'],previous=old['candidate'],tag='bonaire-'+web['candidate'][:12],account='466af6f26fce494d6dc640128e200e24',database='bbb91e7a-37c6-4290-aa9c-29a8022226b4',studioDb='f134b175-6670-4a6a-8ce3-35d5b2c288c5',worker='6483222e-4377-4e64-9c50-2d1d3a21974f',studioWorker='9890e956-e615-49e7-97dd-50af241f138e',generation='migration-4fbe7f1d-5a5c-4afb-a4b7-dc7636922a5e',names=names,manifests={'web':webh,'api':apih},live=public(old),next=public(web))
 (lib/'release.json').write_text(json.dumps(cfg,indent=2)+'\n',encoding='utf8')
 with ZipFile(a.api) as z:
  config=z.read('wrangler.toml').decode()
  assert cfg['database'] in config and 'name = "energia-vital-api"' in config and 'service = "evpro-sync-api"' in config
 for f in ['vidcut-private.mjs','session.mjs','wrangler-auth.mjs','control.mjs','servicios.mjs']:
  shutil.copyfile(root/f,lib/f)
 shutil.copyfile(a.api,p/'api.zip')
 shutil.copyfile(a.web,p/'web.zip')
 pins={x.relative_to(p).as_posix():sha(x.read_bytes()) for x in sorted(p.rglob('*')) if x.is_file()}
 source=(root/'publicar.mjs').read_text(encoding='utf8').replace('/*RELEASE_PINS*/null',json.dumps(pins,indent=2))
 (p/'publicar.mjs').write_text(source,encoding='utf8')
 prompt='''echo Se publicara VidCut en bnergiv.com. Con Gestion 880690d solo cambia Pages.
echo Desde versiones anteriores tambien se instalara Gestion, el Worker y D1 hasta 043.
echo Si falta, se creara el contenedor privado de VidCut en R2. El uso puede generar cargos.
choice /C SN /N /M "Confirmas la publicacion y el almacenamiento privado [S/N]? "
if not "%errorlevel%"=="1" goto :cancelar
'''
 for option,cmd in [('publicar','PUBLICAR-TODO'),('revisar','REVISAR')]:
  body=f'''@echo off
setlocal
chcp 65001 >nul
title Bonaire - {cmd} - {web["candidate"][:7]}
pushd "%~dp0" || exit /b 1
if not exist "api.zip" goto :extraer
if not exist "web.zip" goto :extraer
if not exist "lib\\release.json" goto :extraer
if not exist "publicar.mjs" goto :extraer
{prompt if option=='publicar' else ''}node "%~dp0publicar.mjs" --{option}
set "rc=%errorlevel%"
echo.
pause
popd
exit /b %rc%
:cancelar
popd
exit /b 0
:extraer
echo Extrae todo el ZIP principal en una carpeta nueva. No extraigas los dos ZIP interiores.
pause
popd
exit /b 1
'''
  (p/(cmd+'.cmd')).write_bytes(body.replace('\n','\r\n').encode())
 (p/'LEEME.txt').write_text((root/'LEEME.txt').read_text(encoding='utf8').replace('{{VERSION}}',a.candidate[:7]),encoding='utf-8-sig')
 with ZipFile(p.with_suffix('.zip'),'x',ZIP_DEFLATED) as archive:
  for f in sorted(p.rglob('*')):
   if f.is_file():archive.write(f,f.relative_to(p).as_posix())
 print('Verified web, API, prior assets, final assets:',len(web['files']),len(api['files']),len(cfg['live']),len(cfg['next']))
 print('ZIP:',sha(p.with_suffix('.zip').read_bytes()))
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 for name in ['web','api','previous','patch','cloud','gestion','gestion-api','out']:parser.add_argument('--'+name,required=True,type=Path)
 for name in ['candidate','web-sha','api-sha']:parser.add_argument('--'+name,required=True)
 build(parser.parse_args())
