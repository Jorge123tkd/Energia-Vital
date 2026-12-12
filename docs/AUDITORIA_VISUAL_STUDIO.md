# EV Pro Studio · Registro de supervisión visual

Estado inicial: **pendiente de inspección humana**. No se aprueba una vista por compilar ni por producir capturas automáticas.

## Evidencia exigida
Registrar revisión de código, entorno/versión, tamaño de ventana, captura real, observaciones, correcciones, nueva captura, revisión funcional y resultado. Resoluciones web: 1920×1080, 1366×768, 768×1024, 390×844. Windows: escritorio, escalado DPI y ventana reducida. Las imágenes/PDF deben usar datos ficticios; nunca publicar datos privados. Los documentos se revisan página por página, con tablas largas, logos, gráficos, pies y saltos de página. Incluir estados vacíos, carga, error, guardado pendiente, offline y permisos limitados. 
Estados: PENDIENTE / EN REVISIÓN / RECHAZADA / APROBADA. Solo el último requiere inspección visual humana documentada y pruebas funcionales satisfactorias.

## Registro inicial
| Área | Pantallas / salidas | Estado |
| --- | --- | --- |
| Estructura común | Menú, cabecera, usuario, sesión, autoguardado, guardado manual, sincronización | EN REVISIÓN |
| General | Inicio, expedientes, ficha expediente, proyectos, biblioteca, calculadoras, plantillas, respaldos, configuración | PENDIENTE |
| Diagnóstico | Expediente técnico, levantamiento, cargas, galería original | PENDIENTE |
| Diseño | Simulación, ingeniería, inventario, propuesta visual | PENDIENTE |
| Planificación | Cronograma, presupuesto privado, alternativas y revisiones | PENDIENTE |
| Entrega | Documentación, presentación y ZIP, respaldo del proyecto | PENDIENTE |
| Comercial | Colaboración, catálogo, copias compartidas, almacén y compras, finanzas, publicaciones, tarifas, presupuestos, contratos, residencial | PENDIENTE |
| Operaciones | Brigadas, orden de trabajo, entrega, garantía | PENDIENTE |
| Flujos | Alta/edición de cliente, expediente, proyecto, instalación, material, equipo, catálogo, oferta, contrato, compra, citas, asignación, entrega; confirmaciones, errores y modales | PENDIENTE |
| Impresión | Resumen ejecutivo, informe técnico, resumen expediente, alternativas, oferta, contrato, RFQ, materiales, memorias, acta, garantía | PENDIENTE |
| Exportaciones | HTML, ZIP interactivo, RFQ Excel, respaldos privados, revisiones archivadas | PENDIENTE |
| Windows | Inicio, carga, explorador rápido, configuración, desconectado, sincronización, impresión, actualización, errores y cierre | PENDIENTE |

## Fase 01
CSS compartido para cabecera y navegación, estado de guardado legible, menú accesible y explorador local coherente. No cambia autorización, cálculos, persistencia ni contratos. Capturas automáticas web de las 22 vistas principales a cuatro resoluciones; no constituyen aprobación visual. Sin publicación automática de Bonaire.

## Fase 02 · Directorios
Panel principal, expedientes, ficha de expediente y proyectos: filtros rotulados, tarjetas coherentes, estado y cantidad de resultados, selección múltiple y acciones preservadas. Las capacidades de las tarjetas corresponden a la primera instalación (se identifica cuando hay varias). La terminología y el filtro residencial difieren todavía entre la web y la versión Windows; no se ha modificado su lógica de negocio. Pendiente de inspección visual. Fase 01: Chromium y eliminación múltiple aprobados automáticamente en la ejecución 47258368617/47258368551; evidencias disponibles en el artefacto 15805544548 (no inspeccionado visualmente).

## Fases 03–05 · Revisión de capturas y componentes técnicos
Inspección directa de las 23 vistas en las hojas de contacto de 1366×768 y 390×844 del artefacto 15805734025: cabecera móvil demasiado alta; tarjetas estrechas en directorios; formularios técnicos largos; observaciones de inventario dominantes; entrega plana sin jerarquía. Se corrigen cabecera, tamaños mínimos, controles, navegación por apartados, diálogos y diseño de entrega. Se conservan cálculos, permisos y mecanismos de autorización de la exportación. No equivale a aprobación: faltan nuevas capturas, revisión completa del contenido desplazable, estados alternativos, impresión y Windows.

## Fase 06A · Módulos comerciales
Estilos compartidos acotados a Studio, identidad visible, cabeceras y controles coherentes, ajustes de vista de informes. Sin cambios en permisos ni transacciones. Pendiente de validación y evidencia visual de los módulos reales.

## Fase 06B · Documentos comerciales
Oferta, contrato, acta y garantía comparten una cabecera corporativa, logo existente, estilos de impresión A4 y pie de página. Se conservan las plantillas de ingeniería/RFQ y los documentos históricos. Pendiente de generar PDF y revisar cada página; sin cambios en acuerdos, cifras, firma ni datos.

## Fase 08 · Cierre de cobertura
Artefacto 15807165923: 92 capturas verificadas (23 vistas × 4 resoluciones). Inspección de hojas de contacto 390×844, 768×1024 y 1366×768: diseño general coherente, pero solo primera vista de cada página; faltan inspección del contenido desplazable, modales y estados alternativos. Validaciones web 47261295310, 47261295254 y 47261295280 correctas. Se añade generación de PDF real desde contrato, oferta de 60 partidas, acta y garantía, además de conservar los cuatro PDF técnicos existentes. Se adapta entrega/garantía a los mecanismos nativos de vista previa y guardado de Windows, sin alterar autorización ni firma. Pendiente confirmar nueva ejecución y examinar PDF página por página. No se autoriza producción.

## Fase 09 · Inspección de PDF reales
Artefacto 15807036700, commit e86bc46c66cf7bc8af588fee82ab91b1ebe40c39. Ocho PDF, 16 páginas renderizadas: contrato 4, oferta 5, entrega 1, garantía 1, resumen integral 2, prueba de RFQ 1, informe energético 1 y prueba de marca extensa 1. Cabeceras, numeración y repetición de encabezados visibles. Defectos: columna de condiciones de oferta demasiado estrecha; palabras partidas en encabezados del resumen integral; RFQ anterior era una muestra simplificada. Se corrigen columnas y se sustituye la prueba RFQ por el generador real. Añadida aserción de separación de etiquetas y conservación de 60 filas. Revisión de nuevos PDF pendiente. Los flujos oficiales Windows 47261413368 y 47261413403 y pruebas base 47261413417 finalizaron correctamente; 47261413366 y 47261413367 fallaron exclusivamente al subir artefactos por cuota de GitHub. No se borran artefactos ni se cambia el proceso de publicación sin autorización. No se autoriza producción: falta supervisión integral, datos reales no expuestos.

## Fase 10 · RFQ y formularios
Validaciones web 47262676066, 47262675807, 47262675824 y 47262675851 correctas; piloto oficial Windows 47262730201 correcto. Artefacto 15807886682: oferta y resumen integral corregidos y examinados; RFQ real de seis páginas revisada. Se detectó división de identificadores y unidades de tabla y exceso de espacio por inicio de sección forzado. Se ajusta presentación RFQ sin alterar cantidades ni cálculo. Se añade evidencia de desplazamiento a 1366 y 390 px, con registro explícito de tramos no cubiertos si exceden ocho capturas adicionales, y 10 modales reales en dos tamaños (sin confirmar ninguna operación). Pendiente revisar nueva ejecución, corregir cualquier defecto y cubrir estados alternativos y ventanas restantes. No se autoriza producción.

## Fase 11 · Formularios largos y evidencia comercial
Fase 10: cuatro validaciones web satisfactorias; piloto Windows 47333553688 correcto. Artefacto 15840472102: 292 PNG, 8 PDF, 46 registros de desplazamiento, 20 instancias de modal. Ocho recorridos incompletos por límite anterior de ocho capturas. Se inspeccionaron las hojas de contacto de modales de portátil y móvil: título/cierre desaparecían al desplazar, selector de equipos excesivamente largo y tabla de fuentes estrecha. Corrección: título y acciones fijos, selector paginado de 12 resultados, tabla desplazable de fuentes. Se amplía el límite de captura a 32 tramos y se incorporan ocho estados comerciales reales en dos resoluciones, incluidos error de pago, reserva, contrato y entrega. Pendiente validar nuevas pruebas y examinar evidencias. No se autoriza producción. Las vistas comerciales de administración completas y sus permisos no quedan aprobadas por estas capturas parciales.


## Fase 12 · Calidad de evidencia y apertura de formularios
Artefacto 15840399973: 376 PNG, 8 PDF, 46 recorridos y 20 instancias de modal. El registro anterior marca los 46 recorridos completos por cantidad planificada, no por posiciones efectivas. Inspección de hojas de contacto: cabeceras y acciones de modales permanecen visibles, pero ficha de material y edición de proyecto conservan desplazamiento previo; capturas comerciales aisladas carecen del CSS global y ámbito real, por lo que no se aprueban. Se reinicia desplazamiento de cada modal y se incorpora CSS de producción, ámbito comercial, comprobación de estilos y registro de geometría, posiciones reales e intermedias de modales. Pendiente nueva ejecución, revisión completa, permisos y Windows nativo. No se autoriza producción.


## Fase 13 · Integridad y entrada comercial real
Fase 12: Chromium 47339449048 correcto; tres validaciones fallaron por huella app.js desactualizada. Se registra el SHA del blob 93b8bf80fe1db5dc7b99c8b1511070af98cc99bd comprobado en Git, sin retirar la prueba de integridad. Artefacto 15844201744: 389 PNG, 8 PDF, 46 recorridos y 20 modales registrados completos; 16 registros comerciales sin desbordamiento horizontal. Inspección de hoja móvil: estilos ahora aplicados. Se evita iniciar consultas comerciales privilegiadas desde entrada alojada para trabajadores y se limpian listados no confirmados al fallar consultas. Se añade prueba del componente StudioEntrance real con identidad ficticia y API interceptada: trabajador asignado, acceso administrativo denegado sin consultas extra, catálogo disponible/error/vacío y sesión denegada. Pendiente ejecución, inspección de capturas y pruebas de autorización del servidor y módulos restantes. No se autoriza producción.


## Fase 14 · Revocación de acceso y estados de expedientes asignados
Fase 13: cuatro validaciones web satisfactorias (47340612799, 47340612983, 47340613036, 47340612849); piloto oficial Windows fase 12 47339356044 correcto. Se corrige StudioProjectReader: una denegación 401/403 al consultar o guardar elimina el registro anterior de pantalla y deshabilita sus controles, incluyendo denegación al consultar la revisión de un conflicto. Se diferencia carga, error y vacío confirmado. Se añade actualización explícita de proyectos asignados; si el proyecto ya no figura, se desmonta su lector. No se modifica la autorización del servidor ni se amplían permisos. Pruebas Chromium: ocho rutas administrativas denegadas al trabajador antes de consultas adicionales, sección permitida, revocación al abrir/guardar y retirada de asignación; pruebas del puente verifican cinco operaciones administrativas denegadas sin reenviar al servidor. El caso de pérdida de conexión y conflicto conserva la lógica existente. Pendiente ejecutar nuevas validaciones y revisión de evidencias, prueba de extremo a extremo con backend de permisos real y módulos comerciales restantes. Sin publicación en producción.


## Fase 15 · Módulos comerciales completos y estados
Fase 14: tres ejecuciones satisfactorias (47474778598, 47474778588, 47474778580). Se valida forma de respuesta y cursor repetido de almacén, tarifas y sugerencias; fallos temporales de páginas adicionales conservan cursor para reintento y denegación elimina datos visibles. Se distingue ausencia confirmada de error y carga. Publicaciones conserva el mensaje de escritura confirmada si falla la consulta posterior, sin volver a enviar automáticamente. Tarifas separa errores de servicios y listado y ajusta tarjetas móviles. Se amplía prueba Chromium de StudioOperations completo con datos ficticios: inventario, compras, proveedores, catálogo, faltantes, economía, tarifas y publicaciones, formularios y estados. No se prueban aquí todas las escrituras de cada módulo, ni Windows nativo; pendiente ejecución, inspección de evidencias y pruebas adicionales. No se modifica la autorización del servidor ni se publica en producción.


## Fase 16 · Personal, asignaciones y colaboración
Fase 15: QA y Cloudflare correctas; Chromium 47475329263 se detuvo en el selector de proyecto de Faltantes (timeout de etiqueta exacta). Evidencia parcial 15913752270. Se añaden etiquetas explícitas de proyecto y tipo para controles comerciales. Personal: se separa confirmación de membresía de confirmación del listado de asignaciones; no se habilita asignar/retirar con consulta fallida o parcial; se limpia información al recibir 401/403 y se distingue escritura confirmada de verificación posterior. Compartir: se invalida una selección previa al consultar nueva revisión de ingeniería y se rechazan respuestas incompletas de secciones. Conflictos: JSON inválido conserva propuesta y no envía petición; confirmación explícita antes de resolver. Se añade prueba Chromium de asignación bloqueada por error, reconsulta, asignación y retirada con datos ficticios. Pendiente validación, evidencia visual, revisión completa de compartir y conflictos; no se modifica autorización del servidor ni producción.


## Fase 17 · Autoguardado, sincronización y sesión
Fase 16: tres ejecuciones correctas (47475602936, 47475602894, 47475602905). Se evita mostrar 100 % cuando acaba una sincronización fallida; el tiempo queda congelado al finalizar y la barra solo aparece durante actividad real. No se aplica una revisión encima de campos activos ni formularios abiertos, incluso en sincronización manual; el cierre del puente espera la sincronización y revalida operaciones del padre. Se añade prueba Chromium de guardado manual fallido, conservación de estado pendiente, reintento, error de sincronización y foco activo. Huellas de app.js e index.html registradas con blobs reales; mismo ajuste visual del renderizador Windows commit 92e3667. Pendiente ejecución, supervisión de Windows nativo, funcionamiento offline y recuperación. No se cambia almacenamiento ni producción.


## Fase 18 · Reconexión y confirmaciones perdidas
Fase 17: Chromium 47476385931 correcto; tres validaciones web fallaron por aserción de cierre desactualizada. Se refuerza aserción para exigir cero operaciones y comprobación de cierre del renderer. Se registra la revisión de escritura online no confirmada en memoria; al reintentar se consulta la revisión del servidor, se reconoce la escritura previa si coincide y se conservan nuevas ediciones; si cambió independientemente se bloquea por conflicto. No se crea almacenamiento persistente de datos sensibles en navegador. Prueba Chromium de respuesta perdida tras commit y nueva edición posterior, sin duplicación ni falso conflicto. Windows commit 12b02e5 incorpora prueba de reapertura del almacén temporal y sincronización tras desconexión, y protección adicional de campos activos antes de descargar. Pendiente ejecución y revisión nativa; no se simula cifrado Windows real ni se publica producción.


## Fase 19 · Respaldo y restauración segura
Fase 18 web: cuatro validaciones correctas (47477351457, 47477351474, 47477351515, 47477351458). La importación de copias nunca asocia automáticamente un expediente recuperado a una empresa preexistente solo por coincidencia de ID si la empresa original no figura en el archivo; se crea una empresa recuperada separada. Se distingue incorporación a memoria de guardado confirmado, se aclara el alcance de preferencias y se permite volver a seleccionar el mismo archivo. Nueva prueba Chromium de AES-GCM real del renderer, contraseña incorrecta, alteración del cifrado, adjunto y copia aislada. Windows 0e31fe0 bloquea restauración nativa sobre catálogo, plantillas o preferencias existentes y revalida sesión antes de escritura. Pendiente ejecución, pruebas nativas y recuperación integral con carga real. No producción.


## Fase 20 · Directorio rápido y escalabilidad
Fase 19: tres validaciones web y piloto oficial Windows correctos; Chromium detectó cambio de marca de actualización del proyecto activo al importar copia. Se separa el contexto de proyecto antes de marcar importación pendiente, sin reducir la aserción. Web abre directorio de solo lectura paginado a 50 sin descargar adjuntos; el usuario abre editor completo explícitamente. Proyección de metadatos y prueba sintética de 300000 expedientes; prueba navegador con 125 expedientes y adjunto no solicitado. Consultas comerciales de registro cargan primera página solamente, mantienen bloqueo de vinculación mientras listado parcial. No se certifica 300000 expedientes completos: servidor aún entrega manifiesto global y editor mantiene lectura/escritura integral. Pendiente particionar datos y validar límites, rendimiento real y edición por expediente. No producción.


## Fase 21 · Concordancia de entrada web y Windows
Fase 20 Chromium 47479119968 correcto; Cloudflare 47479120013 y QA 47479119957 fallaron por aserción textual anterior y declaración de tipos faltante. Se exige la confirmación de importación antes de separar el contexto activo y asignar el estado, en ambas rutas; se añade declaración tipada al directorio y revalidación del token después de leer. Pendiente validación. No producción.


## Fase 22 · Salidas documentales
Fase 21: seis validaciones correctas, web y Windows. Evidencia Chromium 15915740439 descargada: ocho PDF y 21 páginas renderizadas e inspeccionadas en planchas de contacto (contrato, oferta, entrega, garantía, resumen, RFQ, informe y nombre largo). No es revisión individual de cada texto ni aprobación de documentos reales. La vista previa web espera imágenes y fuentes con límite de espera; PDF directo y HTML imprimible usan el mismo documento estático saneado que se revisa; los controles de salida/cierre se deshabilitan durante generación PDF. Se amplía prueba de HTML sin scripts ni botones. ZIP de simulador interactivo sigue su propio flujo. No producción.


## Fase 23 · Regresiones y revisión de permisos
Fase 22: Chromium 47480393514, Cloudflare 47480474727, QA 47480474752 y tres validaciones Windows correctas. Evidencia 15916061233 contiene 447 PNG, 8 PDF y 2 JSON. Revisión por planchas de páginas principales de ingeniería, modales y módulos comerciales; no equivale a aprobación de cada captura ni de cada dato. Se limpian formularios, datos de consulta y selección cuando una escritura o lectura devuelve 401/403 en publicaciones, tarifas, colaboración, operaciones y conflictos. Nueva regresión Chromium de retirada de permiso durante escritura de publicación. Pendiente ejecución; escalabilidad completa y pruebas de producción no certificadas. No despliegue.


## Fase 24 · Preparación y NO-GO de producción
Fase 23: seis ejecuciones correctas, incluidas UI nativa Electron y compilación de instalador piloto sin distribuir. Candidato web a247e5db02cd5675b6bca447cc637917de5ba4ff y Windows f184554e3559922076d358a79cf3151d21a7422c. Se registra estado BLOQUEADO con seis requisitos y evidencias obligatorias en STUDIO_RELEASE_GATE.json; activación local de Studio exige pasar el gate antes de publicar. Se corrige documentación obsoleta de D1 028 y parámetro inexistente. No se consultó el estado actual remoto ni se verificó un respaldo actual. No producción. Siguiente ampliación: diseño de almacenamiento por expediente, migración reversible en QA, lectura/escritura por revisión, carga de adjuntos selectiva, pruebas de conflicto y escala, inspección visual y ensayo de reversión.


## Fase 25 · Puente de metadatos V2
Fase 24: Cloudflare 47486692949 y QA 47486692960 correctos. Pages permite exclusivamente GET de `/v2/engineering/dossiers` y `/v2/engineering/dossiers/:id/projects`, con sesión administrativa verificada, consulta/cursor preservados y sin caché pública, en canales web y nativo. Worker independiente valida membresía y ámbito; producción conserva V2 deshabilitado. No se cambia el directorio V1 ni se activa V2 antes de migración verificada. Pendiente CI.


## Fase 26 · Puente de expediente V2
GET/PUT de expediente individual por generación, con comprobación administrativa y cuerpo limitado por Worker. Las rutas de índice y proyectos siguen siendo GET-only. No se conecta aún al editor ni se activa V2; la lectura/escritura individual exige migración y flags cerrados en producción. Pendiente CI.


## Fase 28 · Piloto de edición selectiva V2
Fase 27: CI 47525275604 correcta. Componente StudioV2Editor accesible exclusivamente desde fixture Chromium, con índice paginado y carga de un expediente, edición de ocho parámetros técnicos por instalación, guardado individual, reintento de payload/operación idénticos, bloqueo ante conflicto, limpieza ante retirada de permisos, descarga bajo demanda de referencia del proyecto validada por SHA-256. No se solicita manifiesto global; se preservan referencias y campos no editados. No sustituye todavía las 22 pantallas originales. Copia JSON privada incluye referencias, no adjuntos ni cifrado; no equivale a respaldo completo. Integración real, metadatos CRUD, biblioteca, informes, roles y paridad restantes pendientes; V2 no se activa en producción. Pendiente CI.


## Fase 31 · Resultado de certificación NO-GO (05/12/2026)
La base V2 pasó 171 pruebas y 300000 expedientes completos sintéticos en SQLite local + objetos simulados (47526491738, job 145694075544). Web V2 QA 47525903355/358/359 correcta. Instalador 47526169303 compiló y pasó Electron, pero su subida a borrador falló HTTP 403. Se actualiza STUDIO_RELEASE_GATE.json con candidatos auditados y bloqueos concretos; los seis requisitos permanecen no aprobados. Worker nuevo 3ac469135 pendiente CI. No desplegar. Próximo trabajo prioritario: CRUD de expedientes/proyectos con historial, consistencia índice y control de cursores; después conectar las 22 pantallas y todos los módulos, IPC/migración local, QA remota y certificación final. No considerar las 31 fases abordadas como finalización funcional.


## Bloque A1 · Puente de operaciones estructurales V2
Se admite exclusivamente POST /v2/engineering/dossiers/:id/mutations en canales web y nativo con autorización administrativa y límites del Worker. No hay botones activos en producción. El nuevo backend requiere flags V2 y MANAGEMENT y esquema QA; protege bajas comerciales y conserva historial. UI, restauración, relaciones y migración completa pendientes. No despliegue.


## Bloque A2 · Gestión visual V2 en QA
A1: 172/172 pruebas y Miniflare de gestión PASS. Se añade formulario accesible de alta y modificación de expediente/proyecto, archivado/reactivación, selección múltiple y confirmación de retirada completa; operaciones separadas del guardado técnico, reintento exacto conservado mientras se mantiene la pantalla, copia privada del intento y protección de salida; paginación con indexRevision, refresco tras mutaciones. Los formularios están en fixture V2, no en producción. Pendiente Chromium y QA. Duplicación, restauración y conciliación comercial siguen pendientes.


## Bloque A3 · Duplicación técnica y recuperación en QA
A2: tres CI PASS. Puente GET historial/retirados; UI de copia técnica de proyecto, alternativa vinculada y copia de diseños del expediente con IDs nuevos. Lista permitida de parámetros, no copia documentos, adjuntos, costos, cargas detalladas/materiales, contactos, ofertas ni aprobaciones; no se presenta como clon integral. UI historial paginado, inspección y restauración explícita con reintento exacto y copia del intento. La restauración se construye en servidor y vuelve al directorio para recargar; falta prueba Chromium específica de recuperación y revisión visual individual. Backend A3.1 pendiente CI. No producción.


## Bloque A5.1 · Recuperación visual y seguridad de interacción
A3 y A4 CI aprobadas. Historial bloquea edición técnica y operaciones estructurales simultáneas, impide abandonar una restauración pendiente y permite recuperación completa sólo desde última revisión retirada. Chromium añade prueba de expediente retirado, ACK perdido, reintento idéntico y reapertura con contenido técnico conservado mediante fixture. Prueba pendiente; no equivale a E2E con ambas bases reales. A4.2 incorpora auditoría offline de vínculos externos; falta inventario real y revisión visual individual. No producción.


## Bloque B1 · Renderer original con ámbito de expediente (inspección QA)
A5: fallo Chromium por declaración duplicada de recovery; se corrige variable de fixture, sin cambiar prueba. Worker A4.2 aprobado. StudioEngineeringFrame recibe parámetro inspection sólo desde fixture: lee V2 de un expediente, verifica y recupera exclusivamente sus adjuntos, adapta a companies/projects para renderer original; biblioteca/plantillas vacías y preferencias globales no cargadas. Bloquea escrituras y navegación comercial; no es editor V2 completo ni modo de producción. Prueba Chromium recorre 22 vistas y comprueba que edición no efectúa escritura ni lectura global. Adjuntos de expediente se hidratan al abrir, aún no bajo demanda por proyecto. Pendiente CI. B2 debe separar preferencias/biblioteca y conectar escrituras con protección de metadatos. No despliegue.


## B2.1 · Lectura de recursos generales en renderer de inspección
B1 falló chequeo de tipos (`unpack` devuelve unknown) y prueba estática de importación. Se restaura importación explícita de transport y se valida el snapshot hidratado antes de acceder a él. Nuevo puente GET/PUT globals/catalog y globals/preferences, limitado a administrador por la política existente. Fixture B2 lee catálogo y preferencias del usuario por separado, valida forma e hidrata referencias, mantiene bloqueo de guardado del renderer. Prueba Chromium ampliada. No activación productiva. Faltan revisión de sincronización independiente, escritura desde editor, migración de recursos y comprobación de rollback actualizado.


### B2.3c.2 · Catálogo selectivo web (QA)
Se incorpora una copia exacta del controlador de EV-Pro-Estudio (858e318, blob 21984ed0e3b90b9572f1d2ef09b60f7876a1f982) con tipos TS y panel separado dentro del piloto V2, visible únicamente con prop explícita de fixture catalogQa. Consulta y modifica catálogo mediante puente autenticado existente, sin escribir expedientes o manifiesto V1. Edición de nombre preserva ficha original, alta básica y baja confirmada, búsqueda/paginación local, guardado manual, reintento exacto y bloqueo de conflictos; borrador en memoria y descarga privada explícita. No reemplaza formularios técnicos originales, no integra guardado automático, no hidrata adjuntos, no almacena borrador cifrado web ni habilita producción. Ensayo Chromium ficticio añade confirmación perdida y conflicto. Pendiente CI y revisión visual.


### B2.3c.3a · Formularios originales con persistencia selectiva web QA
B2.3c.2: validaciones feature, preflight QA y Chromium 47603771648/54/42 completadas con éxito. Inspección original incorpora capacidad explícita catalogWrites solo en fixture, con revisión independiente y RPC catalog-write autenticado. Formularios originales de materiales, consumidores, plantillas, ejemplos e importación de biblioteca mutan una colección; el guardado manual envía únicamente catálogo con operación exacta, conserva intento no confirmado y bloquea conflictos. Adjuntos existentes se empaquetan como referencias verificables; no se autoriza subida de nuevos adjuntos por esta capacidad. Se mantiene el bloqueo de expediente, preferencias, navegación comercial y V1; no se instala revisión automática sobre el borrador QA. Copia privada explícita. Prueba Chromium con formulario real, ACK perdido y modificación de expediente rechazada. No es paridad nativa, autoguardado, almacenamiento web duradero ni publicación productiva. Pendiente CI y revisión visual.


### B2.3c.3a · Corrección de regresión de prueba
Chromium 47604273505 superó el formulario real, reintento exacto y aislamiento QA. Las tres validaciones restantes fallaron por una única aserción textual de importación en studio-bridge.test.mjs, ya no válida tras separar el guardado. Se sustituye por ensayos de comportamiento V1 y QA: cancelación sin cambios, aceptación con una sola mutación o touch, rechazo de importación integral en QA. Se conserva la comprobación explícita de confirmación integral. Sin cambio de código productivo, pendiente CI.
