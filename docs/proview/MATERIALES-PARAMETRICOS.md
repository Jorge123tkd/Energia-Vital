# Biblioteca paramétrica de EV Pro View
## Reglas de desarrollo y catálogo ampliable
- Metros, ejes locales del objeto; rotar no altera su ficha. Los parámetros visuales por instancia no cambian referencias ni inventario técnico.
- Materiales nuevos con ID estable, revisión y licencia; no reemplazar una revisión utilizada. Exportar las fichas necesarias con el diseño.
- Generar geometría ligera por perfiles y módulos repetidos; evitar texturas externas y mallas pesadas. WebGL y SVG comparten superficies; las vistas de precisión mantienen envolventes. El presupuesto gráfico puede simplificar detalles.
- Toda ficha conceptual es ilustrativa: no certifica resistencia, cargas, anclajes, capacidad de combustible, potencia ni protecciones eléctricas. Las dimensiones finales se verifican con fabricante y proyecto.
- Las modificaciones deben cubrir edición, selección, undo/redo, duplicación, guardado, recuperación, exportación, límites, inventario y vistas. No publicar materiales nuevos con una autorización de otra revisión.

## Primer lote (desarrollo, no publicado)
| Material | Valores iniciales | Edición y reglas |
| --- | --- | --- |
| Estación de combustible existente | 6.058 × 2.438 × 2.591 m; nicho inicial 1.5 m | Apariencia > Dispensador: frontal (−X), lateral izquierdo (−Y), derecho (+Y); posición 0–100% de izquierda a derecha mirando desde fuera; ancho solicitado del nicho 1–2.4 m, limitado al tramo disponible. Nuevo campo opcional visual.pump. Los proyectos antiguos sin campo conservan el modelo inicial. El equipo mantiene 0.68 m de ancho y su silueta; el hueco reemplaza la pared, no estira el equipo. Altura limitada por envolvente. Los pliegues mantienen el paso de la ficha y se recortan en el hueco. No incluye tanque ni tuberías. |
| Viga rectangular de acero | 6 × 0.18 × 0.30 m, pared 0.006 m | Perfil hueco real en el visor, longitud, sección, espesor, orientación y color editables mediante herramientas existentes. Montaje horizontal/vertical mediante rotación; trazado por extremos existente para stock lineal. Sin cálculo resistente. |
| Placa base con cuatro pernos | 0.30 × 0.30 × 0.045 m | Cuatro cabezas hexagonales visibles, placa independiente dimensionable y color por cuerpo/herrajes. Se puede colocar bajo viga con herramientas de posición y encaje existentes. No dimensiona anclajes, ni calcula cargas; ensamblaje automático queda pendiente. |
| Teja ondulada | 3 × 1 × 0.045 m, espesor 0.0006 m; paso 0.22 m, altura de onda 0.035 m | Alterna tramos planos y ondas, sección con espesor visual; al ampliar ancho añade módulos conservando paso, última onda recortada. Paso/altura en ficha de material; dimensiones y rotación por objeto. Máximo 128 ondas para representación detallada; sobre ese límite se simplifica a envolvente. No CAD de vértices libre. |

## Segundo lote: equipos eléctricos (en validación)
| Material | Dimensiones de referencia | Parámetros y reglas |
| --- | --- | --- |
| Inversor verde | 0.52 × 0.22 × 0.82 m | Carcasa, pantalla, rejillas; largo/ancho/alto, rotación y colores de partes. Ficha conceptual, no potencia nominal. |
| Batería individual | 0.48 × 0.38 × 0.22 m | Carcasa, indicador y dos bornes decorativos; dimensiones y colores editables. No capacidad, tensión o química inferida. |
| Brequera modular | 0.55 × 0.16 × 0.68 m | Gabinete abierto con filas 1–8, espacios por fila 1–18 y cantidad 1–filas×espacios (máximo 144). Apariencia > Distribución de breakers; configuración persistida en visual.breakers. No calibre ni conexión eléctrica. |
| Banco de inversores o baterías | Seleccionar unidad existente | Apariencia > Crear banco: filas, columnas, separación libre 0–2 m y distribución vertical (X/Z locales) u horizontal (X/Y locales). Incluye unidad original, máximo 100 por operación, unidades independientes con referencia, posición, rotación y apariencia propias. Undo/redo atómico. Sin rack ni cableado automático. |
- Los equipos conservan geometría detallada al redimensionar; la simplificación de detalle del visor sigue vigente. Los bancos sí incrementan cantidad de unidades en inventario, la distribución visual de breakers no genera partidas independientes.
- Nuevo paquete equipos-electricos.evp-materials.json, licencia CC0, estilos inverter/battery/breakerCabinet y visual.breakers. Lectores antiguos pueden rechazar estos estilos/campos. No publicar ni revertir automáticamente.
- Pendiente: variantes de montaje y modelos de fabricantes con datos verificados, rack físico, integración con recorridos eléctricos y aprobación técnica. No afirmar que existe cálculo eléctrico.

## Edición de perfiles existentes (desarrollo)
- Selecciona un único perfil lineal de acero o madera, abre Geometría > Editar extremos de la viga. Introduce A y B en coordenadas XYZ globales (m). Modificar solo B mantiene A fijo. Aplicar actualiza longitud, centro y orientación de una pieza existente; conserva sección, espesor, giro X local, color, ID y revisión de material.
- Longitud mínima 1 mm y máxima largo comercial de la ficha. Los extremos corresponden al eje central, no a las esquinas. No permite deformar arbitrariamente la sección ni calcula resistencia. El arrastre directo de vértices y el ensamblaje automático siguen pendientes.
- Una operación de historial por aplicación; validación de bloqueo, coordenadas, referencia y longitud; pruebas unitarias y de Chromium añadidas, resultado de ejecución pendiente. No se modifica el formato persistido.

## Ensamblaje rectangular con placas y cubierta (desarrollo)
- Se amplía el generador existente en Ingeniería. Perfiles lineales de acero/madera medidos en metros; opcionalmente placa base de cuatro pernos y teja ondulada por unidad. Se conserva el modo anterior sin accesorios.
- Sobre terreno rectangular vacío: genera columnas, vigas longitudinales y transversales, una placa bajo cada columna (la columna empieza en la cara superior de la placa, no en la cabeza de los pernos), y cubierta horizontal de tejas recortadas en una cuadrícula. Valida dimensiones, espacio para las placas y límite de objetos antes de aplicar.
- Ejemplo 6 × 4 m, altura de columna 3 m, 2 vanos, teja 3 × 1 m: 13 perfiles, 6 placas, 8 tejas. Las 27 piezas tienen ID y referencia individual; despiece comercial solo de perfiles. Inventario por unidad para placas y tejas; undo/redo único para la inserción.
- No es cálculo estructural: los encuentros de vigas siguen siendo de ejes, no uniones diseñadas. Cubierta sin solapes, pendiente, fijaciones ni estanqueidad calculada. No hay ensamblaje automático en una escena ocupada ni actualización asociativa al modificar una pieza después. Pruebas unitarias y de Chromium incorporadas, ejecución pendiente de confirmación.

## Placas libres y ondas por pieza (desarrollo)
- En herramientas de construcción, selecciona hasta 100 columnas verticales desbloqueadas en una escena existente y una placa base de biblioteca. Añadir placas bajo selección conserva sus referencias y genera una placa independiente por columna. Si no hay altura libre, solo eleva las columnas con autorización explícita; no mueve vigas ni conexiones. Comprueba que la sección quepa y que no se superpongan placas reconocidas. No es una comprobación general de colisiones ni de cimentación. Una operación de historial.
- En Apariencia > Colores por partes y acabados > Ondas de la teja, modifica paso (0.01–5 m) y altura visual (0.001–1 m), limitados por altura, espesor y 128 ondas detalladas. Restablecer elimina la personalización. Redimensionar posteriormente puede limitar la altura o simplificar la representación, sin cambiar la ficha ni inventario.
- Nuevo campo opcional visual.roofWave; lectores anteriores estrictos pueden rechazarlo. No autoriza producción ni rollback automático. Pruebas unitarias añadidas, ejecución pendiente de confirmación.

## Perfiles adicionales y vigas entre columnas (desarrollo)
- Paquete perfiles-acero.evp-materials.json, seis fichas CC0 independientes: tubo cuadrado, circular, angular L, canal U, perfiles I y H. Longitud, sección y espesor editables; tubo circular con ancho/alto distintos se representa como sección oval. Espesor uniforme, sin radios comerciales. I/H usan la misma familia de sección con proporciones iniciales distintas.
- Las formas nuevas mantienen la envolvente compatible hollowRect para selección, transformaciones y validación de espesor; la ficha fija la sección visual detallada, y el inventario usa su área nominal específica. La representación simplificada en escenas grandes puede volver a una envolvente rectangular hueca. El tubo redondo tiene 24 segmentos; el área nominal es analítica, no el área poligonal de render. No se calculan inercias, resistencia ni masas de fabricante.
- Desde herramientas de construcción, selecciona dos columnas verticales desbloqueadas con igual cota superior y un perfil lineal de biblioteca. Colocar viga entre columnas genera una pieza horizontal independiente sobre los ejes, con cara inferior a la cota superior de las columnas. Respeta longitud comercial, rechaza coincidencia de ejes y no altera las columnas. No es una unión estructural diseñada ni una comprobación global de colisiones.
- Paquete de perfiles cargado por defecto y al recuperar proyectos; se mantiene el perfil rectangular anterior como selección inicial del generador. Nuevos estilos de ficha pueden ser rechazados por lectores antiguos. Pruebas unitarias de sección, volumen, persistencia, colocación y undo añadidas; ejecución aún no confirmada.

## Cubiertas inclinadas y a dos aguas (desarrollo)
- El generador rectangular existente admite techo horizontal, una agua o dos aguas, con pendiente por faldón de 1–45°. Altura de referencia al alero bajo; pendiente en dirección de la anchura del edificio, cumbrera longitudinal centrada para dos aguas.
- Genera perfiles de columna de altura correspondiente, vigas inclinadas y longitudinales, más viga longitudinal de cumbrera en dos aguas. Tejas independientes orientadas a la caída, con dimensiones recortadas a partir de su ficha. Se mantienen los objetos, referencias, historial y guardado existentes; techo horizontal conserva el algoritmo anterior.
- Ejemplo 6 × 4 m, alero bajo 3 m, dos vanos, pendiente 15°: desnivel una agua 1.072 m, dos aguas 0.536 m, superficie inclinada 24.85 m² en ambos casos; 31 o 36 piezas respectivamente con placa y teja de referencia. Despiece comercial redondeado hacia arriba al mm; la geometría conserva la longitud exacta. Rechaza stock insuficiente.
- Alcance geométrico preliminar: terreno rectangular vacío, sin cálculo de cargas, arriostramiento, uniones, correas adicionales, solapes, cumbrera de sellado ni estanqueidad. Las superficies se ajustan al plano superior conceptual de las vigas; no se realiza detección global de interferencias o verificación de linderos para el espesor inclinado. Pruebas unitarias y de Chromium añadidas; ejecución pendiente. No publicación.

## Fachadas y revestimientos (desarrollo)
- Paquete fachadas.evp-materials.json: cuatro fichas conceptuales CC0 (listones verticales, horizontales, paneles y ladrillo alternado). Envolvente editable de referencia 3 × 0.12 × 2.7 m; revestimiento frontal local -Y. La geometría se mantiene dentro de la envolvente y no requiere texturas externas.
- Apariencia > Colores por partes y acabados > Patrón de fachada: distribución, paso X/Z de 0.03–10 m, junta inferior al paso, relieve de 0.001–1 m y menor que el grosor de la pieza. Cuerpo = color de revestimiento; Relleno = color de fondo. Máximo 512 celdas candidatas por pieza. Si un redimensionamiento posterior supera el presupuesto geométrico, se simplifica a la envolvente.
- Parámetros opcionales visual.facade persistidos por instancia; no alteran referencia, cantidades ni propiedades técnicas de ficha. Undo/redo y exportación incluidos en pruebas. Lectores antiguos estrictos pueden rechazar los nuevos estilos/campos. No calcula anclaje, aislamiento ni sistema constructivo. Pruebas unitarias y de Chromium añadidas, ejecución pendiente de confirmación.

## Urbanización y señalización (desarrollo)
- Paquete urbanizacion.evp-materials.json, diez fichas conceptuales CC0: calles de uno, dos y tres carriles; asfalto, hormigón, acera, bordillo, paso peatonal, estacionamiento en batería y flecha. Se mantienen las herramientas de transformación, colocación y exportación.
- Apariencia > Configuración vial: calles de 1–12 carriles, líneas continuas/discontinuas/ninguna, borde, bordillos de 0–3 m por lado, ancho de línea, segmento y separación, flechas en sentido X local. Ancho útil por carril = (ancho total - 2 × bordillo)/carriles. Estacionamiento de 1–100 plazas y franjas de paso peatonal ajustables. Cuerpo = pavimento; Relleno = pintura; Marco = bordes.
- Marcas limitadas a 512 candidatas por pieza; si las dimensiones exceden el presupuesto se simplifica la representación. Parámetros visual.road opcionales, persistidos en cada instancia sin cambiar su ficha. Elementos independientes rectos: no hay curvas, cruces automáticos, sentido individual por carril, reglas de tráfico ni cumplimiento normativo. Flecha y paso peatonal son piezas delgadas con fondo, no calcomanías transparentes.
- Pruebas unitarias y de Chromium añadidas; ejecución pendiente. No se publica a producción; lectores antiguos pueden rechazar nuevos estilos/campos.

## Vehículos y mobiliario exterior (desarrollo)
- Paquete exteriores.evp-materials.json con siete fichas CC0: sedán, SUV, motocicleta, camión de caja, poste de iluminación, banco y bolardo. Modelos originales de baja complejidad, sin imágenes ni archivos externos. Se cargan en Complementos y se recuperan junto con las fichas de proyecto.
- Dimensiones, orientación y colores por instancia editables con herramientas existentes. Ruedas de 12 segmentos; carrocerías, cristales, luces y estructuras conceptuales. No son modelos de fabricante, ni simulan conducción, fotometría, anclajes o seguridad. La geometría se simplifica según el presupuesto del visor.
- Pruebas unitarias de envolvente, color, rotación, referencia y exportación añadidas. La ejecución 49715476904 anterior al bloque exterior aprobó geometría, integración Studio y guardas de publicación, pero falló Chromium por buscar la pestaña Todas en modo edición. Se corrigió el recorrido de prueba a modo objeto y se inicializa la carpeta de evidencias. Falta confirmar la nueva ejecución completa.

## Paisajismo (desarrollo)
- Paquete paisajismo.evp-materials.json: árbol de copa ancha, palmera, arbusto, césped, piedra, conjunto de rocas y jardinera. Geometría conceptual CC0 de baja complejidad, dimensiones y colores independientes.
- Apariencia > Variación de paisaje: semilla determinista de 0 a 65535; densidad máxima de 48 para césped, 16 para palmera/rocas y 12 para otras formas repetidas. Piedra simple sin controles de variación. La semilla modifica disposición de detalles y se conserva al guardar. Colores de copa, tronco, tierra y maceta según pieza. No requiere archivos externos.
- Pruebas unitarias de envolventes, determinismo, límites, undo/redo y exportación añadidas; todavía no confirmadas en CI. No son modelos botánicos ni cálculo de sombra exacta, crecimiento o vegetación real. Lectores anteriores pueden rechazar visual.landscape y los nuevos estilos. No publicación.

## Ambiente visual 3D (desarrollo)
- Cuatro modos en la barra de cámara: Original, Soleado, Nublado y Nocturno. Fondo y multiplicadores cromáticos visuales; en WebGL2 cambian uniforms sin regenerar la malla. SVG aplica los mismos multiplicadores a las caras. Planos de precisión conservan sus colores y fondos anteriores.
- Luminarias visibles en modo Nocturno: marca emisiva exclusivamente en la lente del poste de iluminación. No proyecta luz sobre suelo u objetos, no simula lux, sombras nuevas, irradiancia ni meteorología. Las referencias de terreno conservan su representación sin tinte en GPU. Selección por ID conserva sus colores de picking.
- Ajuste de visualización de sesión, no guardado en el diseño ni contabilizado en inventario. No toca los controles astronómicos, estimación de energía o posiciones de sombra; conserva la apariencia Original como predeterminada. Pruebas unitarias y de Chromium añadidas; pendiente ejecución confirmada.

## Arrastre de extremos de perfiles en 3D (desarrollo)
- Selecciona un perfil lineal civil desbloqueado, abre Geometría > Editar extremos de la viga y activa Editar extremos con el ratón en 3D. Aparecen los manejadores A/B de su eje central. Plano de cámara o restricción X/Y/Z global. Seleccionar otra herramienta de transformación sale del modo de extremos.
- Se conserva el otro extremo, sección, giro local X, referencia comercial y apariencia; longitud mínima 1 mm y máxima de ficha. Imán busca extremos de otros perfiles visibles por distancia tridimensional; con restricción de eje no desplaza coordenadas bloqueadas. No se crean vínculos persistentes ni uniones resistentes. En vistas de canto se requiere girar la cámara.
- Previsualización durante el gesto, una sola operación de historial al soltar; Escape o cancelación restablecen la escena. No se guarda el proyecto durante el arrastre. Pruebas de imán y Chromium añadidas, pendientes de confirmación. No es edición libre de malla ni deformación de las caras de un perfil.

## Próximos lotes solicitados (pendientes)
1. Edición por coordenadas XYZ de ambos extremos implementada en el panel de geometría; validación CI pendiente. Generador rectangular con placas y cubierta incorporado. Restan arrastre directo de extremos/vértices controlados, ensamblaje libre de placas y ondas por instancia incorporados; perfiles adicionales y vigas horizontales entre columnas incorporados; cubiertas inclinadas incorporadas; arrastre directo de extremos de perfiles incorporado; restan vértices controlados de otras geometrías y conexiones adicionales.
2. Ampliar variantes de equipos eléctricos, racks físicos, montaje, y conexiones visuales verificables; mantener la separación de inventario y datos técnicos.
3. Fachadas con patrones y líneas, viales configurables, marcas, bordes y estacionamientos incorporados. Vehículos portátiles, postes de luz, banco y bolardo incorporados. Vegetación, piedras y rocas ligeras incorporadas.
4. Ambiente visual soleado, nublado y nocturno incorporado, independiente de simulación energética; iluminación física y fotometría no implementadas.
5. Pruebas de escenas completas y rendimiento; documentación por familia y compatibilidad de lectura antes de una entrega nueva.

## Compatibilidad
La revisión certificada db80125 y su publicador permanecen en feat/proview-universal-transform. El desarrollo vive en feat/proview-parametric-materials con gate bloqueado. Los lectores antiguos estrictos pueden rechazar visual.pump y fichas waveRoof/basePlate. No realizar rollback automático tras guardar estos diseños. No hay cambios de producción, Workers, D1, R2 ni Windows.
