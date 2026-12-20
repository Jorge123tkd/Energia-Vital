# EV Pro VidCut · Primer montaje

**19 de diciembre de 2026 · Primera versión web y portátil**

Abre **EV-Pro-VidCut.html** en Chrome o Edge de escritorio. Si recibiste un ZIP, extráelo en una carpeta nueva y abre el HTML desde allí. No hace falta instalar un programa, iniciar un servidor ni tocar las carpetas de Bonaire. Puedes practicar con el ejemplo animado de 12 segundos que se abre al empezar.

En la versión integrada, el acceso está en **Mi cuenta → EV Pro VidCut**. El editor procesa los archivos en el navegador. La ruta estática del editor no depende de un expediente, de la sesión de Studio ni de los datos de sus clientes. El acceso en producción depende de la publicación de la web.

## Un texto que aparece detrás de una persona

Para una primera prueba elige una toma de cuatro segundos en la que alguien camine de izquierda a derecha con la cámara fija.

1. En **Medios → Importar videos** abre la toma. El primer video reemplaza el ejemplo. En **Lienzo** elige la proporción y fija el encuadre antes de trazar la silueta.
2. Lleva el cabezal al comienzo. En **Texto → Añadir texto**, escribe **ENERGÍA**, define el inicio en 0 y el final en 4 segundos. Elige **Barrido** y, en **Animación y posición**, ajusta la duración del efecto a 3 segundos. Para dejar la palabra fija mientras la persona pasa delante, elige **Sin efecto**.
3. Avanza hasta que se vea la palabra. Arrástrala en la vista previa hacia donde pasará la persona. Abre **Capas**, selecciona la frase y pulsa **Detrás**.
4. Vuelve con la regla de tiempo al inicio. Pulsa **Trazar a mano**, toca puntos alrededor de cabeza, hombros, brazos y tronco y pulsa **Cerrar contorno**. La parte que coincide con la silueta queda oculta. El óvalo sirve para probar rápidamente la posición.
5. Avanza medio segundo con la regla. Arrastra el punto central del contorno para acompañar el movimiento. Mueve los vértices para seguir hombros y brazos. Cada ajuste guarda una marca. Añade otra cuando cambie la postura. El editor interpola el centro y los vértices entre marcas. La opción **Marcar posición actual** permite mantener una pose hasta ese instante.
6. Reproduce y corrige las zonas donde se vean letras sobre la persona. Si quieres que la palabra viaje con ella, activa **Mover el texto con la máscara**. Para una segunda frase superpuesta elige **Delante**.

**La silueta se traza a mano.** Hay una máscara compartida por los textos situados detrás. Trazar un contorno nuevo reemplaza la forma en toda la secuencia. Para cambiar solo una pose, arrastra los puntos existentes. El ejemplo utiliza una figura dibujada en una capa independiente. En metraje real conviene revisar cada cambio de plano y de encuadre.

## Montaje y subtítulos

- **Medios** añade uno o varios videos compatibles con el navegador. Selecciona un tramo para recortar, cambiar su orden, dividirlo o eliminarlo. Termina primero los cortes. Después revisa las marcas de la silueta y las frases, en especial si reordenas los clips.
- **Vista previa** permite reproducir, pausar, silenciar el audio, modificar el volumen y ampliar el visor. Espacio alterna la reproducción, las flechas avanzan o retroceden 1/30 de segundo, S divide y Supr elimina la selección. Ctrl Z y Ctrl Y deshacen y rehacen.
- **Línea de tiempo** muestra video, texto y subtítulos. Pulsa la regla para ir a un instante. Arrastra la parte central de un texto o subtítulo para moverlo. Sus extremos ajustan el inicio y el final. Si el tramo es muy corto, amplía la escala o escribe los tiempos en segundos.
- **Subtítulos** permite añadir y corregir frases, abrir SRT o WebVTT de texto sencillo con **Abrir SRT** y descargar un SRT con **SRT ↓**. La importación sustituye la pista previa con confirmación. Se omiten las frases fuera del montaje. Límite de importación de 3 MB y 2500 frases. La transcripción de voz queda pendiente.
- **Estilo** incluye fuente, tamaño, color, negrita, cursiva, borde, fondo, opacidad y posición. Prueba fundido, subida, escritura, rebote, barrido, deslizamiento o pulso. Puedes aplicar el estilo al conjunto de los subtítulos. El archivo SRT conserva los textos y tiempos. La película exportada integra los efectos y las frases visibles en la imagen.

## Formatos y salida

| Uso previsto | Lienzo | Con 1080p |
|---|---|---|
| YouTube horizontal | 16:9 | 1920 × 1080 |
| Shorts, Reels e historias | 9:16 | 1080 × 1920 |
| Instagram y Facebook vertical | 4:5 | 1080 × 1350 |
| Publicación cuadrada | 1:1 | 1080 × 1080 |
| Horizontal clásico | 4:3 | 1440 × 1080 |
| Panorámica | 2:1 | 2160 × 1080 |

**Llenar y recortar** ocupa el lienzo. **Ver el video completo** conserva la toma entera y rellena el espacio libre con el fondo elegido. Revisa los márgenes después de cambiar de formato.

En **Exportar**, elige 720p, 1080p o 1440p y el tipo disponible. Pulsa **Crear video** y, al finalizar, **Descargar video**. El navegador ofrece WebM o MP4 según los codificadores que admita. Mantén la pestaña visible y el equipo despierto durante toda la reproducción. Ocultar la pestaña cancela la exportación. Para equipos modestos o tomas largas, prueba un tramo a 720p primero. Reproduce el resultado y revisa sonido y sincronía.

## Cómo continuar otro día

En **Proyecto → Guardar proyecto .vidcut** descarga el montaje. Conserva también los videos originales, con los mismos nombres y sin modificar. El proyecto contiene cortes, textos, tiempos, formas y ajustes. Para reanudar, usa **Proyecto → Abrir proyecto**, abre el archivo .vidcut y selecciona juntos los videos originales solicitados. La vinculación se basa en nombre y tamaño. Evita mezclar originales con nombres y tamaños idénticos. Guarda antes de cerrar la pestaña.

## Continuidad técnica

El código se encuentra en apps/web/public/evpro/vidcut/. La prueba apps/web/tests/shop-vidcut.mjs genera un HTML autónomo con los mismos recursos de la compilación y utiliza un video sintético con audio. Las mejoras siguientes son probar archivos reales largos, MP4 y Safari en iPad, ofrecer varias máscaras por escena, estudiar el seguimiento automático de personas y la transcripción local, y preparar el instalador de escritorio. La versión actual tiene una pista secuencial de video con su sonido y pistas de títulos y subtítulos.

## Efectos y audio · 19 de diciembre

- Efectos: cada tarjeta de transición muestra una animación A/B usando el mismo compositor que el proyecto. Seleccionar el clip de origen, escoger corte, fundido negro/blanco, cortina, desplazamiento o zoom, definir duración y reproducir el paso al siguiente clip. El efecto es un corte con dos mitades (salida y entrada) sin solapar ni retimar video o audio; por ahora no hay disolución cruzada de dos videos simultáneos.
- Croma: elegir el color, tolerancia y suavidad. La imagen procesada se superpone al fondo del lienzo y a los textos colocados detrás. El procesamiento se limita a 960 px en el eje mayor de la máscara para reducir consumo; no es segmentación de personas por IA. La máscara manual y sus marcas de movimiento se conservan.
- Texto: las miniaturas usan las animaciones existentes. Se mantienen fuente, posiciones, contorno y estilos.
- Audio: voces locales que el dispositivo comunica a Web Speech, con selección de idioma, velocidad y tono, botón escuchar/detener y copia del guion de subtítulos. Las voces no locales se omiten para no transmitir el texto a un proveedor externo. Si no hay voces instaladas, se informa. La voz de este reproductor **no se graba** automáticamente en el montaje.
- Audio importado: WAV/MP3 y formatos compatibles, hasta 40 MB / 10 min por archivo, inicio, recorte de origen, duración, volumen independiente, eliminación y deshacer. La pista se mezcla con el video mediante Web Audio y se agrega a MediaRecorder. Para reabrir, seleccionar originales de video y audio. Los proyectos previos sin pista siguen abriendo.
- Pendiente de validación de recursos: síntesis que genere un archivo de voz local, segmentación de personas por modelo IA, transcripción de audio del video, vistas de efectos con video real, rendimiento iPad y MP4 según códec. Sin modelo ni servidor de pago agregado.
