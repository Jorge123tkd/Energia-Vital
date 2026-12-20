# VidCut · Medios y exportación

La aplicación web y el HTML portátil utilizan los mismos recursos. La compilación incluye el motor local de medios, sin descargar código de una CDN al abrir el editor. Para usar el HTML portátil hay que descargarlo y abrirlo en un navegador completo. La vista previa de un gestor de archivos puede restringir el editor.

## Medios

- «Importar multimedia» admite selección múltiple. Al arrastrar una selección al editor se aplica el mismo proceso. Imágenes, Videos y Audio abren selectores filtrados.
- Las imágenes y los videos se colocan en orden en la pista visual. Una imagen dura cinco segundos inicialmente. Se puede cambiar su duración, dividirla, moverla, encuadrarla o aplicarle transiciones. GIF y otras imágenes animadas se tratan como imágenes fijas.
- El audio entra en su propia pista. Al importar un lote mixto empieza al comienzo de los nuevos clips. Al importar solo audio se sitúa en el cabezal. Si se empieza por música, se puede escuchar y exportar sin agregar video.
- La pista visual marca la duración del montaje cuando hay clips. El audio que excede su duración se recorta en la línea de tiempo. El original permanece disponible en Medios. Los elementos adicionales que no quepan se quedan en la biblioteca. El botón + reutiliza una fuente, incluso si se quitó de la línea de tiempo. Para música se inserta en el cabezal. Para imágenes y videos se añade al final.
- Se prueban los formatos mediante decodificación real, no solo por extensión. Si falla la apertura directa se intenta recuperar localmente el audio a PCM o el video a WebM cuando se puedan conservar las pistas principales. Se conservan los archivos válidos de una selección parcial. El soporte de HEIC, MOV, AV1, HEVC, AAC y otros códecs varía según el equipo. Los límites de voz y música son 40 MiB y 10 minutos por archivo. Cada video admite hasta cuatro horas si se puede abrir en el dispositivo.
- El .vidcut conserva instrucciones de edición y referencias, no copia los originales. Al volver a abrir selecciona también los archivos de la biblioteca sin uso en la línea de tiempo. Los archivos se reconocen por nombre y tamaño. Evita duplicados con nombre y tamaño iguales. Continúa la lectura de proyectos antiguos sin clase de video declarada. No abras los proyectos nuevos con fotos o solo audio en un editor anterior.

## Salida

- Los FPS seleccionados son fotogramas de salida por segundo. 30 es la opción inicial. 60 y 144 no dependen de la tasa de refresco de la pantalla. Se generan fotogramas a tiempos explícitos. El original se muestrea sin interpolación óptica y se vuelven a dibujar los efectos y textos. No se crea detalle de movimiento inexistente en el material original.
- Resoluciones de 720, 1080 y 1440 píxeles en el lado corto, con la proporción del lienzo. Cada combinación requiere un codificador disponible. MP4 ofrece H.264 con AAC cuando hay sonido. También admite VP9 y Opus en equipos que carecen de los codificadores anteriores, con menor compatibilidad en algunos reproductores. MOV usa AVC con AAC o PCM. WebM usa VP8 o VP9 y Opus. MKV permite VP8, VP9 o AVC y Opus o PCM.
- Audio mezcla el sonido de los clips con voz y música, posición, recorte, ganancia individual y volumen general, a 48 kHz en estéreo. Salidas WAV de 16 bits, Ogg Opus y M4A AAC según el navegador. La voz sintética de escucha previa no se graba automáticamente.
- Fotograma guarda una imagen del cabezal con los efectos y textos visibles en PNG, JPEG o WebP.
- Usar un navegador actualizado. En equipos sin WebCodecs se mantiene la opción de captura en tiempo real hasta 30 FPS cuando MediaRecorder y la captura del lienzo están disponibles. Si falla una combinación, probar WebM, otra resolución, WAV para audio o la captura en tiempo real para video. El archivo final se monta en memoria. Comprobar clips cortos antes de mezclar material largo en dispositivos de memoria limitada. Mantener la pestaña visible durante la exportación.
- Motor de medios integrado en la compilación: [Mediabunny 1.65.2](https://github.com/Vanilagy/mediabunny/tree/v1.65.2), MPL-2.0. El archivo generado engine.js conserva el aviso de licencia y el enlace al código fuente.
