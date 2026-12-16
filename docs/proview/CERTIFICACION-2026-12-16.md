# Certificación aislada ProView — 16 de diciembre de 2026

## Evidencia reproducible
- Commit exacto probado: `d9f3b37a4c1f03f62fc4e11fbd5b990625b09986`.
- [GitHub Actions 49719871571](https://github.com/Jorge123tkd/Energia-Vital/actions/runs/49719871571): cuatro trabajos completados con éxito. Geometry 153160591306: 102/102, cero fallos. Browser 153160591195: editor compilado e integración iframe Studio con API sintética, PASS. Studio-integration 153160590833: typecheck, compilaciones aisladas, puente y disciplinas, candidato de producción construido sin publicar y verificación de aislamiento, PASS. Publication-guards 153160591424: PASS.
- [Evidencia visual](https://github.com/Jorge123tkd/Energia-Vital/actions/runs/49719871571/artifacts/16961649862): proview-p1-visual, 2 845 033 bytes, retención 3 días; no se ha realizado inspección visual manual de las capturas.
- Comparación del commit probado con `1d6a045248478d230a73d8c42b03e3e952b9b791`: únicamente seis líneas añadidas a docs/proview/MATERIALES-PARAMETRICOS.md. Este informe tampoco altera ejecutables.

## Escala medida (runner Linux, Node 22)
| Objetos | Cinco vistas | Proyecto portable |
|---:|---:|---:|
| 100 | 206 ms | 37 583 bytes |
| 1 000 | 54 ms | 368 788 bytes |
| 10 000 | 368 ms | 3 698 838 bytes |

No son benchmarks de FPS; el calentamiento de ejecución explica que las cifras pequeñas no sean monótonas. No extrapolar a red lenta, imágenes grandes, dispositivos reales o memoria total.

100 parcelas de césped: alto detalle 36 006 vértices / 1 872 312 bytes; automático 3 606 vértices / 187 512 bytes; reducción 89,98 % de bytes de arrays de vértices. 100/100 aciertos de caché al repetir la construcción. Los IDs se conservan.

## Decisión
PASS técnico aislado de ProView. NO-GO de publicación: docs/STUDIO_RELEASE_GATE.json permanece BLOQUEADO. No se extiende la autorización anterior a este candidato; no se ha ejecutado el publicador, modificado Worker, D1, R2 o Windows. El paquete de QA usa API sintética; la compilación de candidato productivo no equivale a validar la operación real. Pendientes inspección visual, prueba en entorno real aislado, red/adjuntos, compatibilidad de expedientes guardados, restauración y rollback, preflight y autorización del operador para los commits exactos. No se declara aprobación de resistencia estructural, fotometría, ni memoria/CPU/GPU de equipos reales.

## Revisión de evidencias y preparación del siguiente candidato
Se descargó el ZIP real de 16 PNG (2 845 033 bytes), SHA-256 `b68898ab86dc6e5e93a4aa88f2951b434e3214340538bb9b7125874a38dcf8fa`, idéntico al digest de GitHub. Se revisó un mosaico de las 16 imágenes y a tamaño completo la captura del banco de inversores. El editor de QA integrado y el modelo de edificio se ven en las capturas, sin equivaler a aceptación autenticada de producción. Dos evidencias insuficientes: cubierta ondulada parcialmente oculta por otro objeto y banco de inversores ampliado sobre una sola pieza, visto desde detrás. No es un fallo funcional demostrado. Commit `0ce895dfa5bdd8f0e740c7f6ff9f35bb88098e72`: aislar cubierta al capturar; encuadrar todo el banco y orientar cámara hacia el frente; añadir capturas de cubierta a dos aguas, fachada, calle, ambientes y manejadores. Pendiente revisar los nuevos PNG.

Commit `2b67ef1960a53c600f8fd527ee6fda42305c7afa`: prueba sintética de recuperación de un proyecto v1 con las cuatro fichas históricas reales de la biblioteca de `db80125d8bf1e5d3868e20c9f2e149e351dc479c` (blob `6fc2e0acaa9ea2caca224ded9c3a348898883611`), conservación de referencias y bloqueo, incorporación de calle y exportación scoped. Pendiente resultado CI. No se han utilizado expedientes de clientes ni se garantiza que los lectores anteriores admitan los nuevos estilos.

### Preflight y reversión: bloqueos vigentes
- El publicador controlado fija la rama `feat/ev-proview` para ProView; el candidato actual está en `feat/proview-parametric-materials`. No cambiar este guardia para forzar la publicación. Primero integrar mediante revisión de cambios en una rama de release autorizada y certificar el commit resultante.
- El gate permanece BLOQUEADO y su candidato web anterior no corresponde al candidato actual. No reutilizar el permiso histórico. Registrar el nuevo candidato únicamente con pruebas y autorización explícita para ese árbol y el Worker compatible.
- En el PC autenticado del operador, realizar preflight de solo lectura y confirmar Pages previo, esquema comercial D1, Worker y respaldos recuperables; no se ha realizado desde esta sesión. No ejecutar publicación ni migraciones.
- Antes de permitir nuevas escrituras, cerrar sesiones de edición, verificar expedientes antiguos y guardar evidencia. Si se requiere reversión antes de nuevas escrituras, confirmar el despliegue Pages previo exacto. Después de escrituras con materiales nuevos, contener el acceso de escritura y comprobar compatibilidad antes de revertir: los lectores anteriores pueden rechazar los estilos nuevos. No restaurar D1/R2 automáticamente ni reactivar V1 a ciegas. Preservar expedientes nuevos.
- Decisión: NO-GO de publicación; la ejecución funcional anterior sigue siendo PASS para su commit exacto. Los nuevos cambios solo afectan pruebas y documentación, y tienen una validación pendiente.
