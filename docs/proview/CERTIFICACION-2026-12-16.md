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
