# Instrucciones de continuidad — Bonaire
Este repositorio implementa la web Bonaire aunque su nombre técnico sea Energia-Vital.

Al comenzar o retomar una tarea, leer docs/CONTINUIDAD.md en la rama de trabajo y contrastar su estado con Git y los resultados disponibles.

Por instrucción explícita del usuario del 11 de noviembre de 2026:
- Después de cada paso completado o bloqueado, actualizar docs/CONTINUIDAD.md y guardar el cambio en GitHub.
- Registrar lo hecho, resultado, evidencia, último paso, pendientes y siguiente acción concreta.
- Distinguir código preparado, pruebas locales, cambios remotos y despliegue comprobado.
- No afirmar que algo se desplegó o verificó sin evidencia.
- No guardar credenciales, respaldos de bases de datos ni información privada en el registro.
- Mantener esta instrucción para futuros chats; usar GitHub como registro persistente.

Rama de trabajo: feat/cloudflare-customer-accounts-hardening. No sustituirla por main ni confundirla con la rama configurada para producción en Cloudflare Pages. Mantener cambios locales del usuario.

## EV ProView — rama de desarrollo separada
En feat/ev-proview, leer primero docs/EV-PROVIEW.md, docs/proview/ROADMAP.md y docs/proview/FORMAT-MATERIALES.md. El esquema y paquete inicial están en docs/proview/. Mantener estos documentos y docs/CONTINUIDAD.md después de cada bloque o nueva solicitud. Registrar evidencia y decisiones, no reiniciar desde cero. Esta rama no es autorizada para publicación Bonaire. No activar almacenamiento V2, no desplegar ni modificar Windows por un prototipo. Para publicar la web existente, volver al flujo original y verificar candidato. Si se crea una ficha desde un chat, seguir el contrato versionado y marcar procedencia y estado técnico; no inventar especificaciones. La biblioteca global no se modifica al editar una instancia.

Antes de implementar cualquier bloque ProView, leer también docs/proview/PLAN-TECNICO-Y-CALIDAD.md y docs/proview/AUDITORIA-CARGA-STUDIO.md. S0 de carga de adjuntos es mantenimiento independiente prioritario, no esconder spinner ni activar V2 para resolverlo. Investigar alternativas y documentación oficial conforme avance el desarrollo; añadir sugerencias como propuestas, con riesgos, beneficios y criterios de aceptación, no como funcionalidades ya terminadas.

## Reglas permanentes y motor ProView
Leer primero docs/proview/REGLAS-PERMANENTES.md y docs/proview/P1-MOTOR-GEOMETRICO.md además de los documentos anteriores. Reutilizar API canónica apps/web/src/lib/proview/; no crear nuevos motores para materiales o vistas. Un único producto e infraestructura, cero costo adicional objetivo, sin compras o nuevas dependencias de pago no autorizadas. Los archivos de materiales siguen contrato común. Cada mejora actualiza pruebas, documentos y continuidad; las ramas son temporales, no productos independientes.
