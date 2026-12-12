# EV ProView — hoja de ruta y aceptación
Estado 2026-12-12: P0 documentación/contratos propuestos, ejemplos en GitHub. P1–P7 pendientes. Ningún código productivo cambiado.
| Fase | Entrega | Aceptación mínima |
|---|---|---|
| P0 | Especificación, formato JSON, ejemplos y continuidad | Documentos legibles, contrato consistente, ejemplos revisados y trazabilidad |
| P1 | Motor geométrico y prototipo local | 5 proyecciones de un modelo; cambiar altura y posición en una vista actualiza otras; rotación/medición, selección, undo/redo, guardar/reabrir JSON, sin conexión productiva |
| P2 | Biblioteca | CRUD por rol, importación 1 y 500 fichas, duplicados/revisiones, edición instancia vs global, errores atómicos, exportación/reimportación, conjunto repetible |
| P3 | Civil integrada | Proyecto/sede correctos; guardado CAS y conflicto, permisos, recuperación, cotas y exportación de 5 vistas, despiece por geometría, sin duplicar inventario |
| P4 | Capa energía y sol | Instalar paneles sobre cubierta, arrays y zonas prohibidas, edición W/V/A, sol manual/real, 5 h de reloj vs 5 HSP, sombra poste de 3 m a 45° = 3 m, simulación cancelable, no perder modelo civil |
| P5 | Energía y entregables | Validar con referencia posición/irradiancia y energía, escenarios clima, efectos de sombras separados de pérdidas eléctricas, enlace a carga/inventario, revisiones, PDF preliminar |
| P6 | Perspectiva 3D, UX y escala | 6.ª vista opcional, sombra visual, capas, planos técnicos y propuesta, pruebas móvil/tablet/PC modestos, 100/1k/10k objetos con métricas y límites medidos |
| P7 | Ingeniería avanzada y Windows | Estudio de solver/licencias, contrastes técnicos y revisión profesional; adaptación Windows tras web estable, seguridad offline y paridad |
## Próximo bloque exacto (P1)
1. Auditar repositorios actuales y punto de integración V1/V2, contrato de almacenamiento, permisos y dependencias. No activar V2 ni modificar producción.
2. Diseñar tipos/validador puro de modelo geométrico, transformaciones, proyecciones y fixtures sintéticos; pruebas antes de UI.
3. Prototipo aislado de editor con terreno, instancia de madera/perfil/teja/panel, inspector, cinco cámaras ortográficas; revisar si SVG/Canvas para fallback y Three.js para motor render.
4. Implementar historial y export/import JSON local sin persistencia productiva; ejecutar tests y prueba Chromium.
5. Mostrar captura/resultado real y registrar evidencia; cerrar P1 solo al cumplir criterios. Elegir alcance inicial de librerías y verificar licencias/versiones.
## Registro de decisiones y evidencias
- D001 aceptada: un modelo, cinco vistas ortográficas inicialmente y sexta 3D posterior.
- D002 aceptada: biblioteca ampliable por paquetes generados desde chats, geometría y datos eléctricos editables.
- D003 aceptada: reutilizar escena civil en energía, sol animado, sombras y conexión al simulador de EV Pro Studio.
- D004 propuesta técnica: instancias con overrides y revisiones de biblioteca fijadas; no sobrescritura global implícita.
- D005 propuesta técnica: unidades SI/ENU, HSP separado de horas reloj, resultados versionados.
- D006 decisión de ejecución: rama feat/ev-proview independiente para no cambiar candidato de publicación Bonaire; web primero, Windows después.
- Evidencia P0: especificación maestra 742534e, esquema 72c524d, ejemplo aaf543f; cuatro IDs únicos y Pmax ilustrativo 32 V × 10 A = 320 W comprobados. No hay editor ni importador ejecutado, falta validación formal del esquema en CI.
- Mantener este registro con fecha, estado, commits, pruebas PASS/FAIL, pendientes y próxima acción. No reutilizar datos reales en fixtures ni copiar secretos.

## 12/12/2026 — Plan técnico ampliado y prioridad S0
- S0 mantenimiento independiente: carga inicial sin binarios de adjuntos, según AUDITORIA-CARGA-STUDIO.md. Causa en código confirmada, solución pendiente. S0.1 es siguiente acción de mantenimiento (auditar Worker y todos consumidores, establecer baseline); no activar V2 ni lazy flag improvisada.
- P1 sigue siendo siguiente acción del módulo nuevo, en rama aislada. PLAN-TECNICO-Y-CALIDAD.md incluye investigación, evaluación de dependencias, pruebas y métricas provisionales. S0 puede publicarse por separado antes de ProView, cuando supere sus propios criterios.
- D007 decisión propuesta: SVG/Canvas2D inicialmente, motor geométrico independiente, Three.js para 3D tras benchmark; Worker para cálculo, pvlib SPA como referencia de contraste. No dependencias instaladas.
- Evidencia: plan técnico fbd51bc, auditoría de adjuntos e2e5842. Sin cambios de código funcional ni despliegues.

## 12/12/2026 — Inicio efectivo P1 y normas de continuidad
- Reglas permanentes 4408149: objetivo cero costo adicional, reutilización, convenciones, plantilla de material basada en contrato y receta de mejora. Un solo producto, rama temporal.
- P1 abierto: núcleo geométrico 7ac0bcb, historial a9951dc y fixture local 3575f0d/366a81a; pruebas e428002 y 9352d06. Ocho casos PASS en evaluador V8 con adaptador de aserciones; sintaxis fixture válida; Node nativo y navegador pendientes. Detalles P1-MOTOR-GEOMETRICO.md (16c8257).
- Próximo: pruebas reales Node/Chromium, corregir UX de borradores de propiedades, terreno poligonal, cotas/medición y biblioteca validada. S0 sigue prioridad de mantenimiento del mismo producto, aún no implementada; auditar autorización Worker y consumidores antes de cambiar guardado.
- Sin instalaciones de dependencias, Cloudflare, datos reales, cambios Windows ni publicación. No se ha cerrado P1.

## 12/12/2026 — P1.2 terreno irregular, mediciones y pruebas de navegador
Implementados terreno poligonal, área/perímetro, validación exacta de intersecciones a precisión mm, distancia 3D y protección de formularios en laboratorio. d9aedbf, 5361d08, f98a83d, 8b2e51a. 11 casos PASS en evaluador V8, no equivalen a Node ni navegador. Suite Chromium 268963b; CI 72d3cb9, run 49015567240 en curso al consultar. Próximo: resultados CI, arrastre con coordenadas de modelo y cancelación, cotas, selección múltiple. S0 adjuntos sigue pendiente; sin cambios Cloudflare, Windows ni publicación. Nuevas referencias técnicas documentadas en P1-MOTOR-GEOMETRICO.md. No usar CI de forma indiscriminada: cuota Actions compartida, no se conoce saldo.

**Evidencia posterior (12/12/2026):** GitHub Actions [49015567240](https://github.com/Jorge123tkd/Energia-Vital/actions/runs/49015567240), commit 72d3cb9fcfbdd224e27634a57f22c644286f76b8, conclusión success. Jobs geometry y browser ambos success; pasos node --test (11 casos), node --check, npm ci, Chromium aislado y Editor local con datos sintéticos superados. Capturas desktop/móvil generadas por suite; paso de subida success, no inspección visual humana efectuada. No certificación productiva ni prueba de escala. Próximo arrastre, cotas, selección múltiple. No desplegar.

## 12/12/2026 — P1.3 edición interactiva y operaciones agrupadas
Motor 78afc6a: moveObjectsInView, duplicateObjects, removeObjects y snapDelta, con validación previa de toda selección, IDs independientes, referencias fijadas y conservación del eje oculto en cinco vistas. Laboratorio 8f08a07: selección individual/múltiple (Shift/Ctrl o casilla), arrastre Pointer Events con transformación inversa SVG getScreenCTM, captura de puntero, cancelación Escape/pointercancel, ajuste de desplazamiento libre/1 cm/10 cm/50 cm/1 m, preview local y una entrada de historial al soltar; duplicación desplazada 0,5 m en ambos ejes visibles, bloqueo/desbloqueo, cotas de envolvente proyectada y lados de terreno. No es ajuste a bordes ni dimensionamiento constructivo exacto; arrastre conserva separación y profundidad. Sin nuevas dependencias ni recursos. Pruebas 84f6384 y ec7842e; CI d7b51b3 run 49016507611 en curso al consultar. 15/15 casos del núcleo PASS en evaluador V8 con aserciones adaptadas, no confundir con Node/Chromium. Pendiente verificar CI, captura visual, cancelación/gestos táctiles y UX a escala; siguiente matriz repetitiva, medición por puntos, zoom/pan e importador biblioteca. S0 adjuntos sigue pendiente; no producción ni Windows.

## 12/12/2026 — P1.4 matrices, regla y encuadre
P1.3 run 49016507611: browser SUCCESS, geometry 14/15 por deepStrictEqual de -0 vs 0 en proyección lateral (log job 150767802805). Evaluador anterior ocultó la diferencia por serialización JSON. Corregido en 879fc62 (finite y neg normalizan cero), sin cambiar geometría. Añadida arrayObjects: selección original celda 0,0, filas/columnas 1..1000, paso firmado entre centros/grupos en ejes de vista, IDs nuevos en orden fila-columna-selección, límite total 10000, validación atómica, bloqueo y referencias preservadas; distanceInView para medida proyectada 2D, no distancia espacial de puntos de profundidad desconocida. Fixture 5d3ab18: matriz, regla de dos puntos, zoom 25–1600%, pan por botones, encuadre, cámara no persiste ni crea historial, puntero transformado por CTM inversa. Matrices son copias independientes, no asociativas; sin comprobación de solapes o encaje en terreno todavía. Pruebas fcee647/198e170; run 49017956673 job geometry SUCCESS (18 casos), browser en curso en última consulta. Investigación MDN https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/viewBox y https://developer.mozilla.org/en-US/docs/Web/API/SVGGraphicsElement/getScreenCTM; referencia conceptual de matriz asociativa https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-DidYouKnow/files/GUID-11F6539E-DFA2-4DC9-8146-50C95799675C.htm . Sugerencias posteriores: matriz paramétrica editable por grupo, paso vs luz libre, preview y colisiones, puntos de ajuste geométricos, pan por gesto. Siguiente P2 validar paquetes de materiales con esquema y reglas semánticas, importación local incremental idempotente y variantes; P1 aún requiere evidencia browser actual y UX/escala. S0 adjuntos sigue pendiente. Cero nuevos servicios/dependencias de producción; no despliegue, Windows ni datos reales.

Validación P1.4: run 49017956673 geometry success (18 casos); browser failure por selector Playwright no exacto getByLabel('Horizontal (m)'), que coincidía con Paso horizontal (m), no fallo geométrico confirmado. Corregido selector de pruebas horizontal/vertical en c2bfd20; nueva CI pendiente. No afirmar que la auditoría nueva pasó. Los cambios de producción no están desplegados.
