# EV Pro Studio web — plan de ingeniería multidisciplinaria

Estado: propuesta de arquitectura para revisión del propietario; no constituye aprobación de diseño estructural ni activación V2. Prioridad exclusiva web hasta estabilización; Windows queda pospuesto. Referencia de partida: apps/web/public/studio-engineering/app.js, MAIN/SUB, emptySite, renderNav, rutas y datos existentes. Actualmente existen 14 vistas de proyecto planas; no hay un módulo civil estructural completo.

## 1. Principio de diseño
Un expediente contiene proyectos; cada proyecto contiene una o varias instalaciones. Una instalación puede activar disciplinas eléctrica, civil y coordinación/desarrollo de ingeniería según el alcance real. No crear un segundo proyecto por disciplina, no duplicar identificadores ni clientes, ni exigir obra civil para un trabajo exclusivamente eléctrico. La administración económica/comercial y el historial son transversales. El resumen general muestra estado por disciplina, instalación, tareas pendientes, advertencias y dependencias.

## 2. Menú objetivo
- Resumen del proyecto y levantamiento general: identidad, objetivo, sedes, alcance, medidas compartidas, restricciones, roles, estado, galería de condiciones existentes, viabilidad global.
- Ingeniería eléctrica: levantamiento eléctrico; equipos y estudio de cargas; dimensionamiento FV, inversores, baterías y respaldo; simulación energética; strings/MPPT y compatibilidad; diseño AC/DC, conductores, protecciones y tierra; recarga eléctrica cuando proceda; esquemas unifilares; inventario eléctrico; memoria y pruebas eléctricas.
- Ingeniería civil: levantamiento físico y medidas; cubierta/terreno, soporte existente, estado y restricciones; geometría y distribución de paneles; propuesta visual, planos, cortes y alternativas; estructuras, cimentaciones, anclajes y materiales; cargas, viento, corrosión, drenaje y rutas de acceso; memoria y revisión civil. No generar cálculo certificado por defecto. Separar medición, supuesto, cálculo preliminar y validación por especialista.
- Desarrollo de ingeniería (coordinación y ejecución): requisitos y dependencias; alternativas integrales; compatibilidad civil-eléctrica; matriz de interfaces; proveedores/RFQ y logística; cronograma con dependencias, brigadas, seguridad, calidad, pruebas, puesta en servicio, observaciones y revisiones. Puede incorporar otras especialidades futuras sin mezclarlas en el motor eléctrico.
- Gestión económica/comercial: inventario consolidado por instalación/disciplina; presupuesto privado con costos, mano de obra, transporte e importación; presupuesto de presentación independiente en precios pero referenciado al alcance; contratos, ofertas, entregas, presentación/PDF/ZIP y control de revisiones.
- Historial y recuperación: revisiones de proyecto, alternativas, copia privada, archivo/retirada y recuperación protegida.

## 3. Reutilización sin pérdida
| Vista existente | Destino propuesto |
| --- | --- |
| overview | Resumen del proyecto |
| survey | Levantamiento general, vistas eléctrica y civil referenciadas |
| loads / simulation / engineering | Eléctrica |
| materials | Inventario por disciplina y consolidado sobre las mismas partidas |
| originals | Galería de levantamiento común |
| visuals | Civil por defecto para propuestas de estructura/distribución; también planos y propuestas eléctricas o generales según clasificación explícita |
| docs | Documentación común filtrada por disciplina |
| schedule / versions | Desarrollo y coordinación |
| budget | Gestión privada |
| export | Presentación y entrega |
| projectBackup | Historial y recuperación |

No eliminar páginas antiguas ni cambiar sus IDs inicialmente. La navegación agrupada conserva rutas existentes, selección de instalación, enlaces profundos, permisos, guardados pendientes, diálogos y auditoría de acciones. Las nuevas vistas tendrán identificadores estables y serán probadas en la lista SUB y el puente de rutas. Propuestas visuales anteriores no se clasifican todas automáticamente como civil: pueden incluir esquemas eléctricos, imágenes generales o evidencia. Mostrar categoría pendiente hasta revisión; conservar vínculo original/derivada.

## 4. Modelo lógico propuesto
Los campos que siguen son una propuesta, no esquema publicado: discipline = electrical/civil/development/shared/unclassified; registros vinculados a project_id y site_id con ID estable; estado, fuente, unidad, revisión y autorización. Crear extensiones civil/development versionadas, con límites y validación tanto cliente como Worker. No reutilizar campos del motor eléctrico para dimensiones estructurales. El conjunto de campos actuales permanece intacto. Leer datos antiguos sin mutación y clasificar explícitamente; incorporar migración idempotente, exportación y restauración de prueba antes de activar. En V2 verificar allowlists de escritura selectiva y conservación de claves desconocidas; no guardar indiscriminadamente el snapshot completo. Listado de metadatos paginado, recursos bajo demanda, miniaturas separadas, archivos originales solo al abrir/descargar. No forzar carga de todas las disciplinas ni del expediente global.

Materiales: una fuente de partidas confirmadas por instalación con ID, disciplina responsable, familia, unidad, cantidad, origen (manual, catálogo, sugerencia), ficha, estado de verificación, costo privado opcional, vínculo de referencia y revisión. Compartidos se imputan una vez; no consolidar por coincidencia de nombre; agrupar para presentación solo con compatibilidad de unidades/especificaciones y decisión expresa. Sugerencias no son compromisos ni stock. Consolidación derivada, no copias editables independientes. Ofertas y contratos guardan una instantánea versionada de partidas aprobadas; nunca exponen costo privado ni sustituyen automáticamente una versión ya emitida. Biblioteca única con filtros eléctricos/civiles/desarrollo y tipos de equipo/material/servicio.

Dependencias: diseño civil (área útil, capacidad verificada, ubicación y orientación) informa cantidad/disposición eléctrica; diseño eléctrico aporta peso/dimensiones, potencia y trazado; coordinación detecta cambios y marca resultados dependientes desactualizados, sin recalcular/validar automáticamente supuestos críticos. Presupuesto, contrato y cronograma referencian revisiones aprobadas. Separar estimación preliminar y validación por responsable competente. No afirmar cumplimiento normativo o seguridad sin datos, normativa aplicable y revisión profesional.

## 5. Implementación por lotes
A. Cerrar/validar integración V2 web actual; documentar mapa de rutas, dependencias, capacidades y fixtures. Introducir menú agrupado con submenús accesibles, acordeón, búsqueda y selección de disciplina/instalación; conservar vistas y acciones actuales. Pruebas desktop-browser y móvil, recarga, navegación atrás, guardado/conflicto, permisos. No exigir Electron.
B. Incorporar taxonomía de disciplinas y filtro común de inventario, galería, documentos, biblioteca. Lectura compatible de datos antiguos; migración no destructiva con reporte de no clasificados. Pruebas de IDs, cantidades, unidades, privacidad y consistencia del presupuesto. Extender V2 escritura selectiva solo para campos validados.
C. Implementar ingeniería civil por entregables funcionales: mediciones y restricciones, planos/propuesta visual, estructuras/anclajes/cimentación, inventario civil, comprobaciones preliminares y revisión técnica. Evitar calculadoras falsas; todas las cantidades sin validar deben estar identificadas. Añadir ejemplo de terraza FV, proyecto solo eléctrico y electrolinera mixta.
D. Completar coordinación: dependencias, cronograma, logística, RFQ por disciplina/consolidada, brigadas, calidad, alternativas y aprobaciones. Mantener contratos/solicitudes existentes y sus identidades. 
E. Consolidar presupuestos, documentos, contratos, reportes, ZIP y exportaciones. Separar privacidad de comercialización, asegurar que informes no omitan partidas requeridas ni incluyan costos internos. Probar salida por disciplina y general, revisiones, control de acceso y recuperación.
F. Certificar integración web completa en QA aislada, rendimiento, adjuntos, red lenta, inspección visual, migración/conciliación/respaldos externos, rollback y escritores legacy. Activar producción mediante gate web/Worker, no mediante un enlace o bandera QA. Windows se adaptará una vez estable la web.

## 6. Criterios de aceptación
- Entrar en un proyecto desde el directorio V2 sin recuperar otros proyectos ni sus adjuntos; menú agrupado, responsive, estado activo, submenús funcionales y URL estable.
- Un proyecto exclusivamente eléctrico no exige datos civiles; proyecto mixto admite ambas disciplinas por instalación.
- Abrir, editar y guardar sin pérdida de campos, con control de revisión y reintento; cambio de disciplina/sede no descarta edición sin aviso.
- Galería muestra miniaturas bajo demanda, visor original, clasificación, permisos; ningún archivo se duplica por aparecer en dos vistas.
- Cada material confirmado aparece una vez en totales consolidados, con unidades correctas y trazabilidad hasta su origen. Costos internos protegidos.
- Reporte/contrato/ZIP permiten alcance por disciplina y consolidado, citan revisiones y no emiten como aprobado un cálculo pendiente.
- Pruebas de cambio civil que invalida supuestos eléctricos, de permisos, archivo/recuperación, enlaces históricos, restauración y volumen. Ninguna sección meramente decorativa.
- Estabilización web en producción antes de volver a desarrollo Windows.

## 7. Límites y decisiones
Tres disciplinas son propuesta de organización: desarrollo de ingeniería significa coordinación técnica y ejecución, no un segundo motor de cálculo ni software de CAD/BIM completo. Las herramientas CAD, cálculo avanzado estructural y normas concretas son ampliaciones que deben definirse según necesidades y validación técnica. No incluir civil como obligación para toda instalación. No activar V2 ni cambiar datos productivos con este documento. La arquitectura de disco/servidor seguirá independiente del menú. Priorizar implementación por lotes probados sobre reescritura total.
