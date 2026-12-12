# Auditoría funcional del bot de Telegram de Bonaire — 2026-12-01

## Alcance
Revisión estática de la rama de trabajo y pruebas automatizadas con datos sintéticos. No se enviaron mensajes a clientes, no se consultaron conversaciones privadas de producción, no se modificó D1, el webhook, secretos, Pages ni Windows. La publicación residencial anterior tiene evidencia indirecta de almacén protegido (401 anónimo), no comprobación integral con cuentas reales.

## Contrato de comportamiento
- Visitante: menú explícito residencial, estatal, privado, proveedores, asesor solar, productos, servicios, citas, cuenta y atención humana. Consultas generales sin registro.
- Captación: necesidad, ubicación, tipo de cliente, titular/entidad, forma prevista de pago, moneda si se conoce, presupuesto USD o por definir. No pedir anticipos, saldo, autorizaciones ni inventar disponibilidad.
- Resumen: identificar datos faltantes, corregir campos sin reiniciar, confirmar explícitamente; no crear solicitud ni cita por una conversación orientativa.
- Cliente vinculado: solicitud persistida con su titularidad y clasificación original; referencia estable e idempotencia. Consultar solicitudes, citas, notificaciones, cotizaciones emitidas y documentos propios. Confirmación comercial no confirma cita.
- Contacto sin cuenta: elección explícita de teléfono, validar nombre y WhatsApp; registrar solicitud sin cuenta ficticia y explicar contacto previsto en hasta 72 horas. No autorizar lecturas privadas ni adjuntos por teléfono. Se conserva la política existente que también admite contacto empresarial sin cuenta; si se exige cuenta obligatoria para empresas, debe decidirse explícitamente.
- Alta: recoger nombre, teléfono, email, dirección, municipio y provincia; contraseña únicamente en Mini App con identidad Telegram firmada. No pedir contraseña en texto del chat. Código de vinculación de cliente distinto del código de personal.
- Proveedores: propuesta de suministro, distribución o asociación; no convertir en instalación residencial ni compromiso contractual.
- Citas: fecha y hora Cuba, solicitud de una hora con confirmación explícita, estado pendiente, conflicto horario bloqueado; requiere cliente vinculado. No prometer brigada ni visita confirmada.
- Gestores: leer configuración publicada sales_managers, botones wa.me, nunca inventar números ni enviar a otro bot.
- Personal: verificar vínculo activo, agenda/pendientes y avisos opt-in; distinguir agenda general de asignaciones.
- Archivos: JPEG/PDF/DOCX/XLSX, hasta 8 MB, con referencia de solicitud y titularidad verificada. Audios/videos no admitidos. Cotizaciones no deben presentar borradores como emitidos.
- Seguridad: webhook secreto, chat privado, no aceptar grupos o bots, códigos temporales, límites de uso, registros de actualizaciones, protección de documentos.

## Cambios de esta auditoría
- Clasificación Residencial visible en lugar de Privado; etiquetas e IDs internos compatibles. Entradas directas de los tres sectores, sin repetir clasificación.
- Menú de visitante con Crear cuenta/Vincular cuenta; separar alias de vinculación personal y cliente.
- Preservar borrador ante otro sector, permitir corrección de tipo explícita y volver a confirmación al corregir datos después de elegir contacto.
- Distinguir asesoría general de solicitud comercial; conservar intención de reparación, distinguir visita de servicio.
- Evitar interpretar comandos de menú como campos del registro; permitir atención humana mientras registro pendiente. Citas durante captura de contacto no consumen nombre/teléfono. Confirmación de cita con botones.
- Ampliar pruebas de conversaciones, reactivar prueba de seguridad webhook y gestores en CI. Corregir QA de estado de almacén: rutina acepta 401/503 protegido; publicador conserva comprobación estricta de estado explícito.

## Estado de verificación
Run 46585660525: pasos de conversaciones y seguridad de cuenta pasaron, incluyendo tres sectores, contacto invitado, citas, no duplicación, recuperación y enlaces. Fallo posterior de comprobación remota porque almacén devolvió 401 en lugar del antiguo 503; no fue un fallo de conversación. Corrección f28b4ec. Últimos commits de menú, smoke y compuerta todavía requieren confirmación de todos los runs; no publicar por nombre de workflow solamente.

## Pendientes de auditoría / prioridad
1. Confirmar CI del último commit, incluida prueba webhook y WhatsApp. Verificar con una cuenta administradora webhook-info: URL canónica, max_connections=1, cola de actualizaciones y último error. No exponer token ni secreto.
2. Prueba en Telegram con visitantes y cuentas QA controladas: alta/vinculación, 3 sectores, proveedor, preguntas intermedias, correcciones, cancelación, teléfono, duplicación, citas, cotizaciones, documentos, notificaciones y gestores. Confirmar registros correspondientes en /admin. No usar clientes reales como datos de prueba.
3. Robustez de entrega: processUpdate actualmente envía respuesta antes de persistir sesión e historial; si el envío/guardado falla o llegan mensajes concurrentes, puede repetirse un paso. Revisar persistencia transaccional y reintentos con identificador de actualización estable; no afirmar entrega exactamente una vez. Probar retrasos y dos mensajes seguidos.
4. Citas de cliente actualmente guardan request_id NULL. Integrar selección de solicitud propia y disponibilidad/brigadas sin asignar automáticamente. No vincular por texto sin comprobar titularidad.
5. Agenda personal: hoy el bot ofrece agenda general del equipo, incluso cuando el usuario dice mi agenda; revisar permisos y alcance por asignación/brigada antes de ampliar consultas privadas.
6. Historial: últimos mensajes del hilo; nuevo chat reinicia el borrador. Revisar recuperación de borradores y separación de conversaciones al cambiar de cuenta. Verificar privacidad y no reutilizar datos de otro titular.
7. Cotizaciones: consulta de emitidas disponible; revisar aceptación/rechazo, contrato, avance, entrega y garantía mediante portal o acciones expresamente autorizadas. Integrar vínculo solicitud→proyecto con EV Pro sin crear expedientes duplicados.
8. Asesor solar: verificar las etapas, cargas, autonomía, horas solares pico, sistema nuevo/existente, 110/220 V; cotizar con catálogo y señalar incertidumbre. Verificar cambio de tema, disponibilidad real, tasas El Toque y fallos del proveedor.
9. Revisar avisos y recuperación de envíos fallidos sin duplicar notificaciones. Confirmar números reales de gestores configurados por administrador.
10. Publicar solo Worker Bonaire tras CI y prueba autorizada; preservar variables/almacén, no migrar D1 ni tocar Studio/Windows. Revalidar Telegram real tras publicación.
