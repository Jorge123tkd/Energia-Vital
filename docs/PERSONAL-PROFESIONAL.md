# Personal y permisos — ampliación profesional
## Regla de negocio
Un cliente contratado conserva su cuenta de comprador: no se cambia su contraseña, historial, solicitudes ni pedidos. Administrador y moderador mantienen exactamente sus permisos anteriores. Gestor, marketing, diseñador, ingeniero y operario entran en el espacio profesional del mismo panel /admin/equipo, con sesión independiente y caducidad máxima de ocho horas. No se les entrega un JWT administrativo ni acceso implícito a Studio, pagos, D1 o R2.

| Cargo | Implementado en esta fase | Fuera de este permiso |
|---|---|---|
| Administrador | Alta desde cliente o correo independiente, asignar tareas, revisar entregas, reactivar, desactivar y cambiar cargos de la misma familia; administra catálogo existente | No convierte automáticamente un comprador en administrador |
| Moderador | Comportamiento previo | Administración de personal y cobros |
| Gestor | Agenda, tareas de operaciones; puede consultar título y descripción de una solicitud activa vinculada explícitamente por un administrador; entrega avances | No todos los datos de clientes, no modifica estados comerciales automáticamente |
| Marketing | Agenda, encargos, alta real de producto inactivo en catálogo USD, revisión por administrador | No publica ni destaca, no vende/cobra ni configura pasarelas |
| Diseñador | Agenda y entregas de diseño asignadas | Sin acceso automático a expedientes o almacenamiento privado |
| Ingeniero | Agenda y entregas técnicas asignadas | Sin acceso automático al Worker Studio ni edición de ingeniería |
| Operario | Agenda, tareas de montaje, notas, entrega | No ve expedientes, roles ni pago |

El calendario general muestra horarios y estados de citas y fechas de solicitudes sin datos de identidad, contacto, ubicación, título o identificador. Cada persona ve sus propias fechas de entrega. El calendario todavía es una agenda de listas, no el calendario visual del administrador. Las tareas tienen control de propietario, cargo actual, versión y sesión. La revisión de una entrega no publica productos ni aprueba un presupuesto. Un producto de marketing queda inactivo, sin existencias ni destacado, y debe seguir el flujo de publicación del administrador.

## Contratos, almacenamiento y autorización
- Migración aditiva 041: specialist_users, specialist_sessions, specialist_work_items. No modifica tablas anteriores ni migra usuarios. Disparadores rechazan contratar la misma identidad a la vez en ambas familias de personal.
- API /api/specialists/admin/*: sólo administrador principal autenticado. La API profesional nunca recibe la contraseña de la cuenta cliente como credencial.
- /login limita intentos, emite credencial aleatoria opaca con huella SHA-256 almacenada en D1. /workspace/* comprueba vigencia, cuenta activa y cargo en cada petición. El cierre, cambio de contraseña, cambio de rol y desactivación revocan sesiones. El nuevo token no es un JWT de legado y no permite acceso a páginas/servicios administrativos existentes.
- No intercambiar privilegios de la familia profesional con admin/operador automáticamente. Una futura conversión debe tratar identidad, auditoría, asignaciones y sesiones de forma explícita; tampoco se habilita un rol de pago por cambiar un selector.
- El formulario desde Clientes > Contratar como personal reutiliza el flujo unificado; desde Personal se puede buscar por ID, nombre o correo. No se almacenan claves en documentación, artefactos ni códigos de prueba reales.
- El personal puede cambiar su propia contraseña de trabajo; se cierran las sesiones. El restablecimiento administrativo de cuenta profesional queda pendiente.

## Pruebas
La migración y sus consultas SQL se contrastan localmente con SQLite en memoria. La prueba de integración usa Hono, todas las migraciones, cuentas sintéticas, permisos cruzados, aislamiento de solicitudes, calendario, producto inactivo, revisión y revocación. El test de Chromium usa endpoints simulados y vista móvil. Resultados remotos sólo se declaran tras recibir la conclusión de GitHub Actions. No usar producción para probar clientes reales.

## Publicación
Esto exige nueva versión coordinada de D1, Worker comercial y Pages. No subir exclusivamente Pages esperando que los cargos funcionen ni ejecutar migración remota a ciegas. Confirmar versión activa, inventario y copia recuperable actuales, aplicar 041 después de las previas requeridas, certificar versión del Worker y verificar que el rollback antiguo no recibe tokens profesionales. Validar sesión real de prueba con el operador antes de abrir acceso. No tocar Worker Studio, D1 Studio ni Windows para esta etapa.
