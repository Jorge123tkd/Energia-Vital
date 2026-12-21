"""Build a Pages-only update. Inputs are verified CI artifacts, no credentials."""
from empaquetar import validated,public,sha,root,Path,ZipFile,ZIP_DEFLATED,json,shutil,argparse

def build(old,web,digest,out):
 prev,_=validated(old,'31d5f4ece91f3da2b98cf0deb8d9a96652c0853c61fb78e7d22a9611e4981c4f')
 current,manifest=validated(web,digest)
 assert prev['candidate']=='0fe2e461b872c75caf9175cd488ae91970a5ff07'
 assert current['candidate']=='bd290beec2a862fbc5a6b368263f523de3701e08'
 files={k:v['sha256'] for k,v in current['files'].items()}
 assert len(files)==len(prev['files'])
 for name in files.keys()|prev['files'].keys():
  if name.startswith(('dist/evpro/vidcut/','dist/assets/','dist/proview/','compiled/')) or name in ['dist/index.html','dist/_headers']:continue
  assert files[name]==prev['files'][name]['sha256'],name
 for name in ['dist/evpro/vidcut/index.html','dist/evpro/vidcut/vidcut.css','dist/proview/index.html']:
  assert files[name]!=prev['files'][name]['sha256']
 files['manifest.json']=manifest
 cfg={'candidate':current['candidate'],'previous':prev['candidate'],'account':'466af6f26fce494d6dc640128e200e24','live':public(prev),'next':public(current),'files':files}
 out.mkdir(parents=True,exist_ok=False)
 lib=out/'lib';lib.mkdir()
 (lib/'release.json').write_text(json.dumps(cfg,indent=2),encoding='utf8')
 for name in ['wrangler-auth.mjs','session.mjs','servicios.mjs','control.mjs']:
  shutil.copyfile(root/name,lib/name)
 shutil.copyfile(web,out/'web.zip')
 pins={f.relative_to(out).as_posix():sha(f.read_bytes()) for f in sorted(out.rglob('*')) if f.is_file()}
 code=(root/'actualizar-web.mjs').read_text(encoding='utf8').replace('/*PINS*/null',json.dumps(pins,indent=2))
 (out/'actualizar-web.mjs').write_text(code,encoding='utf8')
 for name,arg in [('ACTUALIZAR-WEB','actualizar'),('REVISAR','revisar')]:
  body=f'''@echo off
setlocal
chcp 65001 >nul
title Bonaire - {name} - bd290be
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
 (out/'LEEME.txt').write_text("""Bonaire · VidCut y ProView · bd290be

Actualiza la web de bnergiv.com desde la compilación 0fe2e46. Este paquete no cambia las bases de datos, los Workers comerciales, los archivos de clientes ni la aplicación de escritorio. Si Pages tiene otra versión, se detiene.

1. Guarda los proyectos y cierra las sesiones de edición. Mantén los respaldos habituales. En el PC con Windows, Node 20 o posterior, npm y sesión de Cloudflare, extrae el ZIP exterior completo en una carpeta nueva. Deja web.zip cerrado.
2. REVISAR.cmd es opcional y consulta sin publicar. ACTUALIZAR-WEB.cmd inicia la publicación real tras las comprobaciones. Ábrelo una sola vez. No hace falta git pull ni ejecutar el publicador general.
3. Espera ACTUALIZACION_WEB_VERIFICADA o YA_PUBLICADO_Y_VERIFICADO. Si ves DETENIDO, conserva el mensaje y los registros en Bonaire-Web-bd290be en tu perfil. No reenvíes a ciegas ni compartas claves. REVISAR.cmd permite comprobar si la versión llegó al dominio.
4. Recarga https://bnergiv.com/evpro/vidcut/ en el mismo navegador y perfil. Evita borrar los datos del sitio, donde se guardan los proyectos. Prueba el botón + entre dos fotos, la duración, la vista previa, Inicio y volver a Bonaire. Las voces del navegador son para escuchar. Importa la narración para exportar con ella.
5. En un expediente de prueba, abre Ingeniería y ProView. Selecciona la oficina y pulsa Añadir bombillo. En Ajustes de vista prueba Noche y Lluvia en GPU. Las lámparas son objetos independientes y se pueden mover o quitar. Comprueba que el expediente vuelve a abrirse.
""",encoding='utf8')
 print(len(files)-1,len(cfg['live']),len(cfg['next']))
 with ZipFile(out.with_suffix('.zip'),'x',ZIP_DEFLATED) as z:
  for f in sorted(out.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(out).as_posix())

if __name__=='__main__':
 p=argparse.ArgumentParser()
 for item in ['old','web','digest','out']:p.add_argument(item,type=str if item=='digest' else Path)
 build(**vars(p.parse_args()))
