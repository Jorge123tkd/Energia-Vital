# Auditoría de interfaz ProView y restauración visual Studio
Fecha: 15/12/2026. Rama aislada feat/proview-universal-transform. Solicitud: revisar controles repetidos, útiles y faltantes del editor, restaurar CSS de vista de expediente y biblioteca del Studio anterior sin tocar el almacenamiento.

## Alcance comprobado
Se inspeccionó apps/web/proview/index.html (105 etiquetas button estáticas inicialmente; 103 después de esta revisión, excluyendo controles dinámicos creados por JS), sus handlers, menús, gestos, estado y tests. No confundir botones de menú que invocan la misma acción con una segunda implementación. Comparación con companyView, companyList, materialLibrary y templates de public/studio-engineering/app.js y las reglas ev-record-card, ev-contact-field y panel de style.css original.

## Decisiones de diseño
| Grupo | Decisión y motivo |
|---|---|
| Mover, rotar, escalar, transformar | Una única barra vertical del visor. Transformar después de Escalar. G/R/S/U. No controles superiores duplicados. |
| Selección | Recuadro B solo como botón directo en visor, alias contextual en menú Seleccionar; seleccionar visibles y limpiar siguen accesibles arriba y en menú; casilla selección múltiple se conserva. Bloqueos y selección múltiple intactos. |
| Navegación | Encuadrar F solo en visor; zoom +/- accesible arriba y rueda; flechas de desplazamiento en Vista. Orientaciones XYZ en navegador visual y Vista/teclado numérico (alternativas deliberadas). Proyección de precisión únicamente en Vista, sin segundo botón superior. |
| Vista y modos | Mantener modo objeto/edición/medición/vista/referencias, GPU y SVG (renderizadores alternativos), panel biblioteca/propiedades, pantalla completa. No confundir presets de modo con un nuevo motor de edición. |
| Historial | Deshacer/Rehacer solo en cabecera; menú Objeto deja de repetirlos, ofrece duplicar, bloquear/desbloquear, eliminar mediante acciones existentes. Estado deshabilitado reflejado al abrir menú. |
| Guardado y archivos | Descarga JSON de geometría y exportación de proyecto completo (incluye fichas) no son equivalentes. Renombrar Guardar proyecto completo -> Exportar proyecto completo; Revisar y guardar en Studio abre revisión/confirmación del padre, no guarda silenciosamente. Preparar partidas preliminares produce propuesta local sin escribir catálogo ni inventario. |
| Materiales y equipos | Conservar añadir/colocar con ratón, alta/edición/variante/historial/restaurar/exportación de fichas, importación con revisión, catálogo compartido con sus permisos y reintentos. Alias en Agregar es acceso deliberado. |
| Arquitectura y referencias | Conservar trazado de perfiles, muros, recorridos, finalizar y vincular, escala/calibración por dos puntos y quitar imagen. Son operaciones diferentes. |
| Propiedades y conjuntos | Mantener edición numérica, duplicar, bloquear, eliminar, matriz, conjunto, visibilidad por capa, colocación sobre soporte. No habilitar escalado conjunto no definido. |
| Ingeniería y salida | Conservar cálculo preliminar FV, sombra, estructura, cortes, distribución, comprobaciones, inventario y exportaciones. No declarar estas funciones certificación eléctrica/estructural. |
| Ayuda | Agregar Controles y atajos en Vista; no otra barra. |
| Siguientes mejoras posibles | Encuadrar selección (distinto de encuadrar escena), ocultar/aislar objetos individuales, indicadores de selección/bloqueo, escala uniforme y planos de desplazamiento; requieren gestos y pruebas específicas, no agregadas todavía. |

## Estilos recuperados
aa11c3e: encabezado de expediente, navegación activa, información de contacto, panel de gestión, tarjetas de proyectos, acciones agrupadas, diálogo. 7ded1dd: catálogo y plantillas en tarjetas usando metadatos existentes (familia, marca, modelo, unidad, validación, módulos); búsqueda ampliada a esos campos, sin cambiar escritura. 03ca20b: CSS de producción acotado .ev-studio-v2-production y responsive. No se cambia bridge, servidor, formato de almacenamiento ni validadores de operaciones. Biblioteca conserva edición selectiva de nombre; no afirmar que ya está conectado el editor técnico completo de fichas del original. No se copiaron funciones legacy que requieren estado global.

## Evidencias y pendientes
- 49463048068 SUCCESS: distribución previa del transformador universal.
- cd69ccf, 69eaef0: deduplicación visible, menú Vista, prueba de ubicación/ayuda; b9583d4: etiquetas de exportación/guardado y disponibilidad contextual.
- 9399bc7: prueba de navegación real de bundle producción con expediente, fichas, búsqueda y plantilla sintéticos, móvil, sin escrituras de catálogo. 75d908f activa workflow en rama aislada.
- 49464607988 y 49464691730: consultar conclusiones. Pruebas de esta intervención sin credenciales ni producción. Publicación todavía no realizada. La autorización exacta anterior de 26006a2 no se transfiere a esta revisión.
