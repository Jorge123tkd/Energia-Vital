"""Build the VidCut package from immutable, verified Pages releases."""
from empaquetar import validated,public,sha,root,Path,ZipFile,ZIP_DEFLATED,json,shutil,argparse
import re

def build(original,old,web,candidate,digest,out):
 start,_=validated(original,'31d5f4ece91f3da2b98cf0deb8d9a96652c0853c61fb78e7d22a9611e4981c4f')
 prev,_=validated(old,'ee2b23bf65ec30df1f03a2e129fd635fa51cbdade6fc7271d214909122d4beb3')
 current,manifest=validated(web,digest)
 assert start['candidate']=='0fe2e461b872c75caf9175cd488ae91970a5ff07'
 assert prev['candidate']=='bd290beec2a862fbc5a6b368263f523de3701e08'
 assert re.fullmatch('[a-f0-9]{40}',candidate) and current['candidate']==candidate
 files={k:v['sha256'] for k,v in current['files'].items()}
 new={'dist/evpro/vidcut/cloud.js','functions/api/vidcut/[[path]].js'}
 assert set(files)-set(prev['files'])==new
 assert not set(prev['files'])-set(files)
 for name in prev['files']:
  if name.startswith(('dist/evpro/vidcut/','compiled/')) or name=='wrangler.toml':continue
  assert files[name]==prev['files'][name]['sha256'],name
 with ZipFile(web) as z,ZipFile(old) as baseline:
  config=z.read('wrangler.toml')
  assert config.startswith(baseline.read('wrangler.toml'))
  assert config.endswith(b'[[env.production.r2_buckets]]\nbinding = "VIDCUT_PRIVATE"\nbucket_name = "evpro-vidcut-private"\n')
  assert b'cloud.js?' in z.read('dist/evpro/vidcut/index.html')
 files['manifest.json']=manifest
 cfg={'candidate':candidate,'previous':prev['candidate'],'account':'466af6f26fce494d6dc640128e200e24',
      'predecessors':{release['candidate']:public(release) for release in (start,prev)},
      'privateVidcut':True,'next':public(current),'files':files}
 out.mkdir(parents=True,exist_ok=False)
 lib=out/'lib';lib.mkdir()
 (lib/'release.json').write_text(json.dumps(cfg,indent=2),encoding='utf8')
 for name in ['wrangler-auth.mjs','session.mjs','servicios.mjs','control.mjs','vidcut-private.mjs']:
  shutil.copyfile(root/name,lib/name)
 shutil.copyfile(web,out/'web.zip')
 pins={f.relative_to(out).as_posix():sha(f.read_bytes()) for f in sorted(out.rglob('*')) if f.is_file()}
 code=(root/'actualizar-web.mjs').read_text(encoding='utf8').replace('/*PINS*/null',json.dumps(pins,indent=2))
 (out/'actualizar-web.mjs').write_text(code,encoding='utf8')
 prompt="""echo Se publicara VidCut en bnergiv.com y se creara evpro-vidcut-private si falta.
echo El uso de Cloudflare R2 puede generar cargos segun tu plan y consumo.
choice /C SN /N /M "Publicar y activar el almacenamiento privado [S/N]? "
if not "%errorlevel%"=="1" exit /b 0
"""
 for name,arg in [('ACTIVAR-VIDCUT','actualizar'),('REVISAR','revisar')]:
  body=f'''@echo off
setlocal
chcp 65001 >nul
title Bonaire - {name} - {candidate[:7]}
if not exist "%~dp0web.zip" goto :extraer
if not exist "%~dp0lib\\release.json" goto :extraer
if not exist "%~dp0actualizar-web.mjs" goto :extraer
{prompt if arg=='actualizar' else ''}pushd "%~dp0" || exit /b 1
node "%~dp0actualizar-web.mjs" --{arg}
set "rc=%errorlevel%"
echo.
pause
popd
exit /b %rc%
:extraer
echo Extrae el ZIP exterior completo en una carpeta nueva. Deja web.zip cerrado.
pause
exit /b 1
'''
  (out/(name+'.cmd')).write_bytes(body.replace('\n','\r\n').encode())
 (out/'LEEME.txt').write_text(f"""Bonaire · EV Pro VidCut · {candidate[:7]}

Para Windows con Node.js 20 o posterior, npm y sesión de Wrangler autorizada para Pages y R2. Se admiten las versiones 0fe2e46 y bd290be. El paquete incluye las correcciones anteriores de VidCut y ProView. Si la versión activa es otra, se detendrá para proteger los cambios. No ejecuta migraciones ni modifica los Workers ni los expedientes de Studio.

1. Conserva tus proyectos, los medios y los respaldos. Cierra las ediciones. Extrae el ZIP exterior completo en una carpeta nueva. Deja web.zip cerrado.
2. REVISAR.cmd consulta la versión y el almacenamiento sin publicar. Si faltan permisos de Cloudflare, revisa tu sesión. No compartas claves.
3. Para publicar, abre ACTIVAR-VIDCUT.cmd y pulsa S solo si aceptas la publicación y el almacenamiento R2 de tu cuenta. El consumo puede generar cargos. El instalador crea evpro-vidcut-private si falta y comprueba que no tenga dominios públicos antes de enviar Pages. Si se interrumpe después de crearlo, el contenedor puede quedar vacío. Mantenlo privado, sin dominios ni reglas de borrado automático. No reutilices este contenedor para otras aplicaciones.
4. Espera ACTUALIZACION_WEB_VERIFICADA o YA_PUBLICADO_Y_VERIFICADO. En caso de duda, usa REVISAR.cmd. No repitas el envío tras un fallo. Conserva los mensajes y el registro en Bonaire-Web-{candidate[:7]} de tu perfil.
5. Entra con tu cuenta del equipo y abre https://bnergiv.com/evpro/vidcut/ desde el mismo navegador y perfil que usas para editar. No borres los datos del sitio. Prueba primero un proyecto pequeño. Elige Proyecto → Guardar en Bonaire y confirma la primera subida. Espera Local + Bonaire, o abre Proyecto y verifica Guardado en Bonaire. En otro equipo con la misma cuenta, usa Inicio → Mi nube. Verifica los originales y prueba un cambio antes de confiarle material importante.

Privacidad y límites
El almacenamiento privado se habilita por proyecto. En el primer envío se transfieren todos los medios importados, incluso los que aún no aparecen en el montaje. Se guardan la edición y los originales. Cada miembro del equipo accede a su propia nube. El contenido local está en el perfil de tu navegador. Usa un perfil personal. Para otro usuario, cambia de perfil. La descarga .vidcut sigue siendo una copia portátil de la edición sin originales.

Hasta 10 proyectos por cuenta, 1 GiB y 512 bloques únicos de hasta 8 MiB por proyecto, 1 MiB de instrucciones. Los bloques de medios eliminados siguen reservados hasta borrar la copia en la nube. Las subidas parciales también ocupan espacio. Si falla la conexión, abre la copia local y pulsa Sincronizar ahora. Espera la confirmación antes de cerrar la pestaña. Si otro equipo guardó antes, usa Guardar como nuevo para conservar ambas ediciones. Eliminar de Bonaire borra solo la copia en la nube. Desvincular detiene la sincronización.

Calidad de vista previa
Auto adapta el lienzo. Fluida usa 360p, Media 540p y Detalle 720p. La exportación precisa usa la resolución y los FPS elegidos, con los originales. El navegador sigue decodificando los videos. Un equipo lento puede tener dificultades con 4K, muchos efectos o audio extenso.
""",encoding='utf8')
 print(len(files)-1,len(cfg['next']),candidate)
 with ZipFile(out.with_suffix('.zip'),'x',ZIP_DEFLATED) as z:
  for f in sorted(out.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(out).as_posix())

if __name__=='__main__':
 p=argparse.ArgumentParser()
 for item in ['original','old','web','candidate','digest','out']:p.add_argument(item,type=str if item in ['candidate','digest'] else Path)
 build(**vars(p.parse_args()))
