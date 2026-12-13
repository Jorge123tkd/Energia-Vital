# ProView — protocolo de cierre y reversión (NO-GO)

Alcance: web Bonaire y Worker Studio. Windows se difiere. No desplegar una web de prueba en Cloudflare. Este documento no autoriza ningún cambio remoto.

## Evidencia disponible
- Certificación local del candidato 638ffad9fc3b840b9198095dbf4bbffa6b680de5 y Worker 9bbf0747d3c64a6feab5d3e2c4d107405f87c373: 8/8 PASS, nueve hashes verificados.
- Producción: lectura de metadatos confirma Bonaire 36/36, cuatro triggers comerciales; Studio sin tablas V2.
- Copias inventariadas antiguas; C: y D: mismo disco físico. Pendiente respaldo actual, restauración y copia independiente. Nunca subir datos privados o contraseñas al repositorio.
- Publicador ProView preparado, no aprobado; cambios de herramientas requieren nueva certificación exacta.

## Secuencia obligatoria
1. Exportar D1 de ambos servicios, cifrar y restaurar en memoria. Comprobar integridad y claves foráneas. Inventariar R2 de los cuatro buckets autorizados y obtener copia completa cifrada de los datos necesarios, verificando contenido, metadatos y referencias, no solo cantidad de objetos. Usar disco independiente disponible; no confundir D: con respaldo independiente. Conservar respaldos originales.
2. Ensayar SQL 001–005 en una restauración desechable. Exigir 13 tablas, 3 índices explícitos y 4 triggers previstos, no alterar filas originales. No aplicar archivos QA directamente a producción. Preparar migración productiva específica, con revisión y aprobación separadas.
3. Inventariar todos los ámbitos reales V1, incluido @company si existe y preferencias por usuario. Congelar escritores de V1 y V2, incluidos clientes nativos, rutas comerciales y cambios de relaciones; confirmar el cierre de escrituras en el servidor, no solo ocultar botones en Pages. El mecanismo QA actual no constituye un bloqueo operativo productivo. Verificar que no queden operaciones en curso; tomar instantáneas coherentes después del cierre.
4. Preparar generación de staging sin tocar V1. Validar referencias R2, huellas, expedientes, proyectos, revisiones, recursos globales, asignaciones y relaciones comerciales de Bonaire. La función stageQaMigration está restringida a ámbitos qa- y no debe recibir ámbitos reales mediante bypass. Diseñar y certificar una herramienta explícita de producción antes de ejecutar este paso.
5. Comparar reconstrucción y origen congelado, reconciliar inventarios completos y confirmar ausencia de pérdidas/duplicaciones. No eliminar registros por discrepancias. La evidencia de staging verificada no activa una generación por sí sola.
6. Solo con respaldo y reconciliación aprobados: preparar Worker compatible en modo lectura, comprobar V2, habilitar una sola vía de escritura con exclusión de V1, publicar Pages una vez y comprobar permisos, artefactos, CSP y operaciones reales con cuenta autorizada. La secuencia exacta de activación requiere una barrera de escritura demostrada, confirmación del operador y controles antes y después.

## Reversión
- Antes de escrituras V2: se puede considerar volver al estado previo únicamente si la barrera confirma que no se aceptaron operaciones nuevas y el origen sigue idéntico.
- Después de escrituras V2: no activar escritor V1 ni restaurar D1 antiguo automáticamente. Congelar las escrituras, preservar recibos y objetos, reconciliar cambios de ambos servicios y mantener recuperación en V2 si no existe conversión sin pérdida.
- exportFrozenQaRollback requiere generación QA retirada y permite exportación, no reactivación de V1. Límite de 8 MiB para el documento V1 y límites de inventario; no garantiza reversión de grandes proyectos. La reversión a una versión anterior de Pages es únicamente una medida de interfaz y no revierte D1/R2 ni autoriza habilitar escritores incompatibles.
- Si falla una comprobación tras publicar: detener nuevas escrituras incompatibles según el procedimiento certificado, preservar estado y evidencias; no repetir automáticamente despliegue, migración o restauración.
- Antes de aprobar: demostrar recuperación aislada con cambios posteriores a la migración (incluidas altas, retiros, revisiones y recursos globales), conservación de relaciones comerciales y ausencia de escrituras cruzadas.

Estado: bloqueado; faltan respaldo actual verificado, mecanismo de migración productiva certificado, reconciliación, barrera de escritura, aprobación explícita y verificación del publicador.
