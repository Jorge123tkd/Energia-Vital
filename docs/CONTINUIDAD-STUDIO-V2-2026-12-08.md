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
