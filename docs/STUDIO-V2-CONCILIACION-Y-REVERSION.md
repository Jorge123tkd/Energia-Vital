# Studio V2 — conciliación y reversión (plan QA, sin despliegue)

## Alcance y límites
La herramienta `scripts/studio-reconcile-links.mjs` solo analiza dos archivos JSON locales. No llama a Cloudflare, no altera registros, no obtiene secretos, no autoriza publicación. Un resultado sin discrepancias no demuestra que las dos D1 formen una transacción distribuida. No usar datos reales hasta autorizar la captura y su protección.

## Captura coordinada en QA
1. Identificar los dos recursos QA de D1 y el R2 de Studio. Verificar que no son producción. Anotar SHA exactos de web y Worker (Windows se documenta solo como cliente existente), generación activa, versiones de esquema y fecha. Detener escrituras durante toda la captura, incluidas operaciones comerciales, técnicas, sincronización nativa, migraciones y cambios de permisos.
2. Extraer únicamente metadatos de ambas D1. No incluir nombres, teléfonos, notas, precios ni binarios. Consultas de lectura para revisar y ejecutar solo contra QA:

```sql
-- Bonaire: vínculos y estado, sin datos personales.
SELECT l.project_id, l.request_id, r.status
FROM warehouse_project_links l
LEFT JOIN requests r ON r.id = l.request_id
ORDER BY l.project_id;
```

```sql
-- Studio: generación activa compartida, metadatos de proyecto y revisión.
SELECT p.id AS project_id, p.dossier_id, p.generation, h.revision,
       d.archived, EXISTS(
         SELECT 1 FROM engineering_v2_deleted_dossiers x
         WHERE x.scope=p.scope AND x.generation=p.generation
         AND x.dossier_id=p.dossier_id
       ) AS deleted
FROM engineering_v2_projects p
JOIN engineering_v2_generations g
 ON g.scope=p.scope AND g.generation=p.generation AND g.state='active'
JOIN engineering_v2_dossiers d
 ON d.scope=p.scope AND d.generation=p.generation AND d.id=p.dossier_id
LEFT JOIN engineering_v2_heads h
 ON h.scope=p.scope AND h.generation=p.generation AND h.dossier_id=p.dossier_id
WHERE p.scope='@company'
ORDER BY p.id;
```

Extraer además todos los IDs del registro Studio (pueden corresponder a asignaciones, no solo vínculos comerciales):

```sql
SELECT id FROM studio_projects ORDER BY id;
```

3. Confirmar que la captura está completa, sin truncar ni omitir páginas, y que la generación no cambió. Normalizar los indicadores SQLite 0/1 a booleanos. Una revisión ausente o un estado NULL (solicitud huérfana) invalida la captura. No utilizar INNER JOIN para ocultar esos vínculos. Usar el mismo identificador único de captura en ambos archivos; no marcar complete=true hasta verificarlo. Formatos:
   - enlaces.json: format=bonaire-links-v1, capture, complete, items (project_id, request_id, status).
   - indice.json: format=studio-index-v2, capture, complete, scope=@company, generation, items (project_id, dossier_id, generation, revision, archived, deleted), registrations (array completo de IDs de studio_projects).
4. Ejecutar `node scripts/studio-reconcile-links.mjs enlaces.json indice.json`. Código 0: sin discrepancias bloqueantes en la captura; 1: entrada inválida; 2: vínculos activos incompatibles. Un vínculo activo sin registro de protección en Studio bloquea la revisión. Los registros sin vínculo se reportan como unlinkedRegistrations: pueden ser reservas pendientes o asignaciones legítimas; requieren revisión humana, nunca eliminación automática. Un vínculo histórico a un expediente retirado no se elimina automáticamente. Guardar el reporte en almacenamiento privado; contiene identificadores internos.
5. Repetir al restaurar, antes y después del cambio de generación. No resolver discrepancias mediante borrado masivo ni creación automática de solicitudes. Revisión humana y evidencia de la reconciliación obligatorias.

## Reversión propuesta y prohibiciones
- Mientras V2 comercial esté activo, no retirar simultáneamente las tres banderas comerciales de Bonaire: eso reabriría el flujo legacy. Ante una incidencia, mantener el bloqueo base STUDIO_COMMERCIAL_V2_ENABLED y deshabilitar capacidades de borradores y entrega; cerrar también la prueba comercial del Worker. No cambiar las banderas en producción sin verificar candidatos y procedimiento operativo.
- Conservar la generación anterior, sus objetos R2 inmutables, el historial y las copias externas verificadas. No restaurar un snapshot antiguo sobre escrituras posteriores sin identificar y reconciliar todas las operaciones confirmadas (incluidos documentos, firmas, pagos y sincronización Windows).
- Registrar IDs de despliegues previos de Pages y ambos Workers, migraciones D1, estado de compatibilidad de clientes Windows existentes, copias cifradas externas y huellas. Ensayar restauración en recursos separados y probar permisos y revisión, conflictos, reintentos, descarga privada, documentos aprobados e integridad.
- Si hay operaciones posteriores no reconciliadas, la reversión automática queda bloqueada. Mantener lectura/consulta segura y conservar evidencia. Requerir aprobación del operador para el candidato exacto y para cualquier reversión efectiva.
- El gate web sigue BLOQUEADO hasta certificar web y Worker, D1/R2 real, escala, visual web y recuperación. Windows se certificará por separado después; los escritores existentes incompatibles deben permanecer bloqueados. Este documento no es evidencia de restauración remota ni de rollback ejecutado.

## Reserva y reconciliación de la vinculación V2
La vinculación inicial verifica el contexto, solicita la reserva persistente de ID en Studio con la revisión y digest confirmados, y solo después escribe en Bonaire. Si la solicitud falla tras reservar, la fila se conserva; la misma operación se puede reintentar. Las operaciones comerciales de un vínculo existente requieren prueba de registro. Para un vínculo activo sin protección, el administrador puede confirmar el mismo vínculo en la UI V2, sin crear otra solicitud. La reserva usa el registro existente de proyectos que comprueba la retirada de expedientes; no representa una transacción distribuida ni una autorización de pago, entrega o trabajo. No retirar reservas automáticamente. Falta comprobar ambos Workers y conciliación sobre capturas QA reales.
