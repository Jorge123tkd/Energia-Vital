# Continuidad EV Pro Studio V2 — 08/12/2026

## Punto de continuidad
Web en línea y acceso a adjuntos bajo demanda; Windows conserva funcionamiento offline. No modificar producción, Windows, D1/R2, datos de clientes ni flags en esta fase.

- 6d12711: StudioContracts consulta el estado contractual mediante GET del presupuesto aprobado seleccionado; valida ID de presupuesto, solicitud vinculada y estado de aprobación; muestra únicamente estado de borrador, aprobación, emisión o firma. No muestra el cuerpo contractual ni descarga evidencia. Reinicia contexto visible y descarta respuestas de cargas obsoletas; no acepta una vinculación de otro proyecto.
- d5d2a22: regresión Chromium de consulta válida, respuesta contractual de otra solicitud, vínculo de otro proyecto y ausencia de escrituras comerciales. La prueba no acredita todavía carreras de red reales.
- En la primera consulta de Actions, los runs de Bonaire 48208826076 (Chromium), 48208826132 (QA) y 48208826242 (validación rama) estaban en ejecución. No afirmar PASS hasta consultar conclusiones.
- EV-Pro-Estudio main 78172cf: run 48167330020 fallido; jobs validate y núcleo Windows fallidos sin pasos disponibles en la consulta. Causa no confirmada. No certificar el Worker ni reintentar indefinidamente sin diagnóstico.

## Pendientes
1. Confirmar las tres ejecuciones Bonaire de d5d2a22 y analizar errores con logs, no solo estado de Actions.
2. Completar mutaciones comerciales V2 con prueba de pertenencia y revisión vigente, preservando la aprobación, los documentos emitidos y firmas inmutables; no eliminar la compuerta QA para simular éxito. ZIP comercial debe mantener separación explícita de copias privadas y entregas aprobadas. El centro de contratos todavía obtiene metadata del expediente completo; falta endpoint comercial selectivo que preserve datos de empresa y guardas de archivo sin transferir proyectos hermanos.
3. Miniaturas independientes; medir solicitudes de imagen y tamaño, verificar autorización por proyecto y separación de originales.
4. Certificar biblioteca, alternativas/historial, ZIP y PDF privados, revisión Chromium completa, Worker, prueba remota QA, respaldo/restauración y procedimiento de publicación local aprobado. El gate permanece bloqueado. No cambiar el gate JSON a aprobado por este avance.

## Continuación — consulta comercial selectiva y diagnóstico
- Bonaire d5d2a22: runs 48208826242 y 48208826132 success; Chromium 48208826076 failure, job 147979539976, logs accesibles. Superó 22 vistas, visor, contratos guiados, presupuesto, rutas, eliminación, biblioteca, recuperación, adjuntos bajo demanda. Timeout en botón PDF técnico privado QA antes de probar estado contractual. No declarar aprobado PDF, ZIP, alternativa o la nueva prueba comercial. Artefacto visual 16238118952 generado, no revisado individualmente.
- Worker EV-Pro-Estudio 78172cf: ambos logs de jobs fallidos devuelven 404 BlobNotFound; causa sin confirmar. No publicar.
- EV-Pro-Estudio main 2bd281c, 293bfaa, dda8684: GET individual con view=commercial, devuelve contexto acotado de empresa y materiales, sin hermanos, documentos, notas ni costos internos. Conserva autorización/generación/revisión; rechaza PUT con vista y parámetros duplicados. R2 todavía lee y verifica el expediente completo internamente: mejora transferencia al navegador, no partición física. Sin migraciones ni cambios de flags. Pruebas de aislamiento y proyección añadidas; ejecución pendiente de comprobar.
- Bonaire fb0d6f9, 75bb1ff: StudioContracts QA usa GET individual con view=commercial; valida empresa, proyecto y revisión; conserva modo solo lectura. Chromium incluye mock de proyección y verifica que no hay GET adicional del expediente completo. Prueba PDF usa navegación real y diagnóstico de página/botones/inert si vuelve a fallar; no se ha confirmado la causa ni corregido el fallo funcional. Pendiente validar ambas ramas y coordinar publicación Worker antes de Pages cuando exista autorización.
