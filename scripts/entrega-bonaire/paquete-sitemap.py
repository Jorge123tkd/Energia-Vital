"""Package only the sitemap change on top of the verified 8c9b14c web release."""
from empaquetar import validated,public,sha,root,Path,ZipFile,ZIP_DEFLATED,json,shutil,argparse
import re

def build(old,web,candidate,digest,out):
 prev,_=validated(old,'12086de8fc04acbd0bd90729a46c8da60d66f1ae55011584ebc58024b9b812c4')
 current,manifest=validated(web,digest)
 assert prev['candidate']=='8c9b14c21bfa81804918c63d50b301ad991d08e4'
 assert re.fullmatch('[a-f0-9]{40}',candidate) and current['candidate']==candidate
 assert public(prev)==public(current)
 changes={k for k in current['files'].keys()|prev['files'].keys() if current['files'].get(k)!=prev['files'].get(k)}
 assert {k for k in changes if not k.startswith('compiled/')}=={
   'dist/_headers','dist/_routes.json','dist/robots.txt','functions/sitemap.xml.js'
 },changes
 with ZipFile(web) as z:
  cfgRoutes=json.loads(z.read('dist/_routes.json'))
  assert cfgRoutes==dict(version=1,include=['/api/*','/compartir/*','/sitemap.xml'],exclude=[])
  assert b'Sitemap: https://bnergiv.com/sitemap.xml' in z.read('dist/robots.txt')
  assert b'ADMIN_SESSION_API' in z.read('functions/sitemap.xml.js')
 files={k:v['sha256'] for k,v in current['files'].items()}
 files['manifest.json']=manifest
 cfg=dict(candidate=candidate,previous=prev['candidate'],account='466af6f26fce494d6dc640128e200e24',
   live=public(prev),next=public(current),sitemap=True,files=files)
 out.mkdir(parents=True,exist_ok=False)
 lib=out/'lib'
 lib.mkdir()
 (lib/'release.json').write_text(json.dumps(cfg,indent=2),encoding='utf8')
 for name in ['wrangler-auth.mjs','session.mjs','servicios.mjs','control.mjs','verificar-sitemap.mjs']:
  shutil.copyfile(root/name,lib/name)
 shutil.copyfile(web,out/'web.zip')
 pins={f.relative_to(out).as_posix():sha(f.read_bytes()) for f in sorted(out.rglob('*')) if f.is_file()}
 code=(root/'actualizar-web.mjs').read_text(encoding='utf8').replace('/*PINS*/null',json.dumps(pins,indent=2))
 (out/'actualizar-web.mjs').write_text(code,encoding='utf8')
 for name,arg in [('PUBLICAR-SITEMAP','actualizar'),('REVISAR','revisar')]:
  body=f'''@echo off
setlocal
chcp 65001 >nul
title Bonaire - {name} - {candidate[:7]}
pushd "%~dp0" || exit /b 1
if not exist "web.zip" goto :extraer
if not exist "lib\\release.json" goto :extraer
if not exist "actualizar-web.mjs" goto :extraer
node "%~dp0actualizar-web.mjs" --{arg}
set "rc=%errorlevel%"
echo.
pause
popd
exit /b %rc%
:extraer
echo Extrae el ZIP exterior completo en una carpeta nueva. Deja web.zip cerrado.
pause
popd
exit /b 1
'''
  (out/(name+'.cmd')).write_bytes(body.replace('\n','\r\n').encode())
 (out/'LEEME.txt').write_text(f"""Bonaire · Sitemap para Google · {candidate[:7]}

1. En el PC Windows con Node.js 20 o posterior, npm y la sesión de Wrangler que usas para Bonaire, extrae el ZIP exterior en una carpeta nueva. Deja web.zip cerrado.
2. Ejecuta REVISAR.cmd. Comprueba los archivos de la versión activa y el acceso público al catálogo sin publicar. Si aparece REVISION_CORRECTA_SIN_CAMBIOS, ejecuta PUBLICAR-SITEMAP.cmd una sola vez. El programa comprueba de nuevo la versión y publica solo la web en Cloudflare Pages. Conserva el servidor comercial, la base de datos y los archivos de los clientes.
3. Espera ACTUALIZACION_WEB_VERIFICADA o YA_PUBLICADO_Y_VERIFICADO. Si ves DETENIDO, conserva el mensaje. REVISAR.cmd puede comprobar lo que está en línea sin repetir el envío. El registro de envío queda en la carpeta Bonaire-Web-{candidate[:7]} de tu perfil. Si hay una versión diferente a 8c9b14c o a esta entrega, se detiene para proteger los cambios.
4. Abre https://bnergiv.com/sitemap.xml en una ventana privada. Deben aparecer direcciones dentro de etiquetas <loc> sin pedir acceso. https://bnergiv.com/robots.txt anuncia la misma dirección.
5. En Google Search Console, elige la propiedad verificada de bnergiv.com, entra en Sitemaps y pega https://bnergiv.com/sitemap.xml en Añadir un sitemap. Si ya aparece el prefijo del sitio, escribe solo sitemap.xml. Pulsa Enviar. Revisa el estado de lectura. Google decide qué páginas indexa y cuándo.
El mapa incluye Inicio, Catálogo, Servicios, Galería y Asesor solar, más las fichas activas de las tres colecciones públicas. Se actualiza al consultarlo, con hasta cinco minutos de caché. No necesitas volver a publicar la web al cambiar el catálogo.
""",encoding='utf8')
 print(len(files)-1,len(cfg['live']),sorted(changes))
 with ZipFile(out.with_suffix('.zip'),'x',ZIP_DEFLATED) as z:
  for f in sorted(out.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(out).as_posix())

if __name__=='__main__':
 p=argparse.ArgumentParser()
 for item in ['old','web','candidate','digest','out']:p.add_argument(item,type=str if item in ['candidate','digest'] else Path)
 build(**vars(p.parse_args()))
