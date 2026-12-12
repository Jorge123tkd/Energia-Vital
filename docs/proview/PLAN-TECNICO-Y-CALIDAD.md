# ProView — plan técnico, investigación y calidad
2026-12-12 · revisión 0.1 · planificación, no implementación.
El objetivo es minimizar errores mediante validación incremental; no prometer software sin defectos. Dos líneas independientes: estabilizar carga de Studio existente (prioridad inmediata, rama de mantenimiento separada) y desarrollar ProView en feat/ev-proview. No bloquear una corrección estable por el nuevo módulo. Web primero, Windows después.
## Investigación y elecciones
| Componente | Decisión provisional y alternativa | Evidencia a obtener |
|---|---|---|
| Modelo geométrico | Núcleo TypeScript puro, SI/ENU, transformaciones y proyección ortográfica independiente de render | Casos numéricos y cinco vistas coherentes, tolerancias explícitas |
| Editor 2D | SVG para prototipo y cotas/planos; Canvas2D si densidad lo exige | Medir 100/1k/10k objetos, navegación y selección, no decidir por moda |
| 3D | Three.js, cámaras ortográficas, Raycaster, InstancedMesh para repeticiones; un solo modelo, no cinco renderers permanentes | Comparar WebGL real, memoria, pérdida de contexto y fallback 2D |
| Cálculo | Web Worker con mensajes versionados, cancelación y transferencia de buffers si beneficia; OffscreenCanvas opcional tras prueba de soporte | UI responde durante simulación, no reutilizar buffers transferidos, detener al salir |
| Sol y clima | Referencia NREL SPA vía pvlib para contrastes offline; seleccionar implementación JS tras evaluar licencia, precisión y tamaño | Fixtures UTC/lat/lon, estaciones, DST, horizonte, comparación con referencia independiente |
| Sombras | Proyección geométrica y rayos con índice espacial; separar sombra visual de irradiancia y mismatch eléctrico | Poste 3 m/45°, sombras sobre cubierta inclinada, obstáculos y paneles, convergencia de muestreo |
| Almacenamiento | D1 para índices y control de revisiones; R2 privado para objetos inmutables, adjuntos y escenas grandes; no usar base de datos como almacén de binarios | Límites, costos y permisos reales, CAS, recuperación y referencias íntegras |
| Intercambio | JSON Schema estricto y validación semántica; después evaluar DXF/IFC/GLB, nunca código ejecutable | Importación atómica, claves duplicadas, idempotencia y compatibilidad |
| Ingeniería estructural | No crear solver improvisado; evaluar OpenSees/CalculiX u otro motor solo tras alcance, licencias y casos de contraste | Revisión por especialista; no certificar seguridad por render |
Referencias revisadas 2026-12-12:
- https://threejs.org/docs/pages/InstancedMesh.html (reducir llamadas de dibujo)
- https://threejs.org/docs/pages/Raycaster (selección)
- https://threejs.org/docs/pages/WebGLRenderer (render y liberación de recursos)
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
- https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
- https://pvlib-python.readthedocs.io/en/stable/reference/generated/pvlib.solarposition.get_solarposition.html
- https://github.com/pvlib/pvlib-python/blob/main/pvlib/shading.py
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/r2/api/workers/workers-api-usage/
- https://developers.cloudflare.com/workers/platform/limits/
No se ha instalado, fijado ni validado ninguna nueva dependencia. Antes de instalar: revisar versión, licencia, mantenimiento, tamaño, vulnerabilidades, compatibilidad Node/navegador, alternativas y lockfile; registrar decisión. No depender de CDN externo en ejecución.
## Ciclo de trabajo por bloques
1. Leer especificación, ROADMAP y continuidad; verificar Git y rama. Identificar requisito, riesgo y alcance explícito.
2. Investigar documentación primaria y alternativas; diseñar contrato de datos y criterios verificables. No sustituir funcionalidades existentes.
3. Implementar bloque funcional pequeño con fixtures sintéticos, pruebas unitarias e integración. Mantener protección de datos y compatibilidad.
4. Ejecutar regresiones, revisión de código, navegador, permisos/errores y rendimiento según alcance. Reportar PASS/FAIL/no ejecutado con commit y entorno.
5. Corregir fallos antes de ampliar; actualizar registro, documentación, riesgos y próximo paso. No repetir certificaciones ajenas a cambios salvo justificación.
6. Entrega progresiva con bandera independiente, respaldo y reversión compatible; no activar producto por mock o prueba aislada.
## Pruebas y presupuestos iniciales (objetivos, no mediciones)
- Modelo: dimensiones/rotación, coordenadas negativas, profundidad inalterada, vistas opuestas, precisión numérica, undo/redo, serialización determinista, entradas inválidas, migración de esquema.
- Biblioteca: 1 y 500 fichas, duplicación, conflicto de revisión, límites, editar instancia no modifica otros, importación dañada atómica, datos desconocidos y XSS.
- Rendimiento: fixtures 100/1000/10000 objetos; medir tiempo hasta interacción, latencia p50/p95, bytes, solicitudes, memoria y liberación al cambiar de proyecto. Equipo normal y modesto 2 núcleos/8 GB si disponible; escritorio y móvil. Objetivos iniciales: p95 interacción <=100 ms para 1000 objetos en equipo de referencia por definir; carga diferida; simulación larga cancelable; sin crecimiento sostenido tras 10 ciclos abrir/cerrar. Si no cumple, reducir alcance/render/LOD, medir de nuevo. No prometer estos tiempos en producción.
- Ingeniería: áreas y volúmenes contrastados, reservas explícitas, no duplicar inventario, watts/voltios/amperios consistentes, HSP distinto de horas, comparación solar por fecha/hora y zona, pérdidas y energía verificadas. No emitir aprobación sin datos y revisión.
- Seguridad: roles, sesión caducada, cambio de proyecto, R2 sin acceso público, no exponer costos ni rutas privadas, guardar revisión exacta, reintentos, fallos de red y restauración.
- UI: responsive, teclado, avisos locales, progreso con cancelación, no bloqueo global por carga de archivos, compatibilidad con navegación profunda y autoguardado.
## Innovaciones a evaluar, no comprometidas para primera versión
Biblioteca de conjuntos paramétricos y cortes comerciales; capas existente/demolición/propuesta; importación plano calibrado; planificación de rutas y zonas de mantenimiento; catálogo de variantes; lista de interferencias civil-eléctrica; mapas de exposición solar y zonas excluidas; optimización de distribución FV con restricciones documentadas; comparador de alternativas y costos; historial visual; exportación planos SVG/PDF con escala y cotas; exportación DXF/IFC tras prueba; modo presentación y recorrido 3D; datos de clima con fuente/licencia; perfiles de rendimiento; registro de decisión de ingeniería. Priorizar según utilidad real, riesgo y dependencias, no por número de funciones.
## Orden de trabajo
S0 mantenimiento: eliminar barrera de adjuntos en Studio existente siguiendo docs/proview/AUDITORIA-CARGA-STUDIO.md. Independiente de P1. P1 núcleo geométrico y prototipo aislado; P2 biblioteca; P3 integración civil; P4 energía y sombras; P5 simulación e informes; P6 3D y escala; P7 ingeniería avanzada/Windows. No alterar producción sin revisión de candidato. Mantener referencias cruzadas y evidencia en ROADMAP y continuidad.
