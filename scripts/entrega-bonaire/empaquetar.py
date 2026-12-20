"""Assemble the tested release. No network, credentials or deployment here."""
import argparse,hashlib,json,shutil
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
 old,_=validated(a.previous,'7c5ae775c33dded3b109a524812d744532a61eb5f871f270c3c11bb6a01b4601')
 api,apih=validated(a.api,'354a9c6548614eb9005e5a72fe6d102b1c345eed51959366659a6390dd79b050')
 web,webh=validated(a.web,'31d5f4ece91f3da2b98cf0deb8d9a96652c0853c61fb78e7d22a9611e4981c4f')
 assert web['candidate']==api['candidate']=='0fe2e461b872c75caf9175cd488ae91970a5ff07'
 assert old['candidate']=='f419c9ccfcc90970a0024e477537fbdce993e4ed'
 assert all(name in web['files'] for name in ['dist/proview/index.html','dist/studio-engineering/app.js','functions/api/[[path]].js','dist/evpro/vidcut/favicon.svg','dist/evpro/vidcut/projects.js','dist/evpro/vidcut/engine.js','dist/conectividad.html'])
 names=sorted(x.split('/')[-1] for x in api['files'] if x.startswith('migrations/'))
 assert len(names)==41 and all(n.startswith(f'{i:03}_') for i,n in enumerate(names,1))
 cfg=dict(candidate=web['candidate'],previous=old['candidate'],tag='bonaire-'+web['candidate'][:12],account='466af6f26fce494d6dc640128e200e24',database='bbb91e7a-37c6-4290-aa9c-29a8022226b4',studioDb='f134b175-6670-4a6a-8ce3-35d5b2c288c5',worker='6483222e-4377-4e64-9c50-2d1d3a21974f',studioWorker='9890e956-e615-49e7-97dd-50af241f138e',generation='migration-4fbe7f1d-5a5c-4afb-a4b7-dc7636922a5e',names=names,manifests={'web':webh,'api':apih},live=public(old),next=public(web))
 (lib/'release.json').write_text(json.dumps(cfg,indent=2)+'\n',encoding='utf8')
 for f in ['session.mjs','wrangler-auth.mjs','control.mjs','servicios.mjs']:
  shutil.copyfile(root/f,lib/f)
 shutil.copyfile(a.api,p/'api.zip')
 shutil.copyfile(a.web,p/'web.zip')
 pins={x.relative_to(p).as_posix():sha(x.read_bytes()) for x in sorted(p.rglob('*')) if x.is_file()}
 source=(root/'publicar.mjs').read_text(encoding='utf8').replace('/*RELEASE_PINS*/null',json.dumps(pins,indent=2))
 (p/'publicar.mjs').write_text(source,encoding='utf8')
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
node "%~dp0publicar.mjs" --{option}
set "rc=%errorlevel%"
echo.
pause
popd
exit /b %rc%
:extraer
echo Extrae todo el ZIP principal en una carpeta nueva. No extraigas los dos ZIP interiores.
pause
popd
exit /b 1
'''
  (p/(cmd+'.cmd')).write_bytes(body.replace('\n','\r\n').encode())
 shutil.copyfile(root/'LEEME.txt',p/'LEEME.txt')
 with ZipFile(p.with_suffix('.zip'),'x',ZIP_DEFLATED) as archive:
  for f in sorted(p.rglob('*')):
   if f.is_file():archive.write(f,f.relative_to(p).as_posix())
 print('Verified web, API, prior assets, final assets:',len(web['files']),len(api['files']),len(cfg['live']),len(cfg['next']))
 print('ZIP:',sha(p.with_suffix('.zip').read_bytes()))
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 for name in ['web','api','previous','out']:parser.add_argument('--'+name,required=True,type=Path)
 build(parser.parse_args())
