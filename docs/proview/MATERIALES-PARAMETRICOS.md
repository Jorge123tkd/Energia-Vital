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

## Próximos lotes solicitados (no implementados aún)
1. Edición directa por extremos y vértices controlados, ensamblaje de viga/base/cubierta, parámetros de onda por instancia, variantes de perfiles.
2. Inversor base verde dimensionable; variantes genéricas de montaje y conexiones visuales. Baterías individuales y bancos modulares de baterías e inversores; filas, columnas y separación. Brequeras de gabinete dimensionable y cantidad configurable de breakers sin inferir calibres ni esquema eléctrico.
3. Fachadas con patrones y líneas; viales de uno, dos o tres carriles o cantidad configurable, marcas y bordes. Vehículos portátiles como objetos del catálogo; postes de luz, vegetación, piedras y rocas ligeras.
4. Vista energética soleada/nublada: recuperar y reutilizar controles existentes, separar representación de clima de simulación energética; no atribuir producción al aspecto visual.
5. Pruebas de escenas completas y rendimiento; documentación por familia y compatibilidad de lectura antes de una entrega nueva.

## Compatibilidad
La revisión certificada db80125 y su publicador permanecen en feat/proview-universal-transform. El desarrollo vive en feat/proview-parametric-materials con gate bloqueado. Los lectores antiguos estrictos pueden rechazar visual.pump y fichas waveRoof/basePlate. No realizar rollback automático tras guardar estos diseños. No hay cambios de producción, Workers, D1, R2 ni Windows.
