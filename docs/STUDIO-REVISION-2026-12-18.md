# EV Pro Studio · Revisión de navegación y cierre anual

**Bonaire · 18 de diciembre de 2026 · Web · Versión 2e8e8fd**

## 1. Qué cambió

El objetivo inicial era abrir el directorio sin esperar a que se descargaran imágenes y documentos de todos los expedientes. El editor anterior conservaba el menú empresarial. La versión para abrir un solo proyecto pasó a usar otra pantalla de entrada y dejó varios accesos sin destino. El tarifario seguía en el código y conservaba su propia ruta de administración.

| Referencia del repositorio | Qué aporta a la revisión |
|---|---|
| b4eaec3 | El navegador permitía volver a ingeniería y a las pantallas empresariales. Es la referencia de navegación histórica. |
| db2cfc5 | El directorio selectivo de pruebas conectó un solo proyecto con el editor. Dejó la navegación general de operaciones restringida. |
| ff31615 | La misma entrada se hizo seleccionable en producción. Explica por qué se puede tener el formulario de tarifas en el código y perder el camino hasta él. |
| 59a074c | Añadió accesos independientes a ProView en Bonaire y el modo de entrada directa. |
| ac69612 | Versión de partida usada para preparar esta entrega. Permitía acceder al visor desde varios lugares, incluido el encabezado. |

Se conservan la carga de adjuntos bajo demanda, los identificadores, la revisión de cada expediente y el control de permisos. No se restaura un manifiesto global ni se modifica el programa de Windows.

## 2. Dónde hacer cada tarea

| Lugar | Acción y alcance |
|---|---|
| Bonaire → Mi cuenta | Entrar a EV Pro Studio. En pantalla pequeña, usar el menú móvil. |
| Studio → Expedientes | Abrir el expediente del cliente. El menú de tres puntos permite editar, duplicar diseños, archivar, recuperar, preparar copias y compartir. |
| Expediente → Cotizar con proveedor | Si no se marca ningún proyecto, se proponen todos. Permite elegir instalaciones y preparar una solicitud para un mismo proveedor. No se envía automáticamente. |
| Expediente → Tres puntos → Proveedores | Consultar o registrar un proveedor, si Compras está habilitado. Con el registro desconectado se puede escribir un destinatario en la solicitud. |
| Proyecto → Tres puntos | Editar, duplicar, preparar alternativa, archivar o reactivar, presentar, compartir, contratar o respaldar el proyecto elegido. |
| Proyecto → Ingeniería civil | Abrir EV ProView. El diseño pertenece a una instalación del proyecto. Ingeniería devuelve al editor. Volver al expediente está en el lateral. |
| Proyecto → Gestión económica y comercial | Preparar el presupuesto privado. En Contrato con el cliente se trabaja con el documento comercial y sus aprobaciones. |
| Studio → Tarifas y precios | Definir la venta y el costo unitario en USD para mano de obra, materiales, transporte, manipulación y otros servicios. Revisar una tarifa no modifica un presupuesto anterior. |
| Studio → Resultados anuales | Consultar presupuestos, cobros verificados, costos de ejecución y resultado de caja del año. Solo administración. |

Antes de enviar al proveedor, revisa los proyectos y sus alternativas. Dos diseños alternativos del mismo trabajo pueden duplicar la compra. La solicitud muestra lotes y partidas. El ZIP de respaldo integral contiene información privada y adjuntos. Reserva ese ZIP para la empresa.

## 3. Qué estaba repetido

| Coincidencia | Decisión |
|---|---|
| EV Pro Studio en el menú del usuario y en el panel lateral de Bonaire | Un acceso visible por formato de pantalla. |
| ProView en Bonaire, tarjeta, barra de retorno y dos ramas de Ingeniería | Una entrada desde Ingeniería civil, después de abrir el proyecto. |
| Volver al expediente, Todos los proyectos y la salida del menú empresarial del proyecto | En el editor de proyecto, los tres devolvían al mismo directorio. Se conserva Volver al expediente en el lateral. |
| Guardar expediente sin cambios y Confirmar en el formulario | Confirmar guarda la operación. El guardado de un cambio pendiente conserva sus controles de recuperación. |
| Duplicar, crear alternativa, archivar y eliminar en tarjetas y menús | Las acciones secundarias se reúnen en los tres puntos. Las tarjetas priorizan abrir y editar. |
| Contratos, materiales y finanzas dentro de la misma pantalla | Los accesos de proyecto muestran el contenido de la sección seleccionada y mantienen la verificación de permisos. |

**Separaciones necesarias.** El catálogo comercial contiene productos publicados. La biblioteca técnica reúne piezas de diseño. El inventario del proyecto expresa cantidades necesarias y el almacén refleja existencias. El presupuesto privado contiene costos, mientras que la oferta al cliente contiene precios de venta. La copia de referencias y el respaldo integral tienen contenidos distintos.

## 4. Cierre en USD

1. Abre Resultados anuales y pulsa Consultar año. El recorrido empieza al solicitarlo. No descarga fotografías o planos. El informe cubre los proyectos del directorio de Studio que la cuenta administrativa puede consultar. No incluye la caja de la tienda ni solicitudes independientes.
2. Comprueba los trabajos sin vínculo comercial y corrige los que deban participar desde el proyecto. Si una solicitud se ha vinculado dos veces, cambia el índice o la API devuelve un historial truncado, el informe detiene la suma.
3. Revisa la última versión creada en el año que no haya sido rechazada y la última aprobada internamente en ese año. No sumes las dos columnas. Pueden corresponder a versiones distintas. Las fechas de revisión utilizan la zona horaria de La Habana.
4. Comprueba los cobros. Solo cuentan los pagos con verificación manual según la fecha del pago informada. Una aprobación comercial, una previsión de anticipo o una transferencia que aún se está comprobando quedan fuera.
5. Anota los pagos reales en USD del año en cada trabajo, incluidos los que tuvieron gastos y se cobrarán en otro año. Separa materiales, mano de obra, transporte y logística, otros gastos e impuestos. Si un costo no aplica, escribe cero. No cargues una compra dos veces como factura y como pago. No mezcles CUP con USD.
6. En Guardar costos en archivo descarga la copia privada. En otra sesión, consulta el mismo año y usa Abrir costos. Mantén el archivo bajo control de administración. El Excel permite analizar el detalle y los totales, pero no vuelve a cargar los costos.
7. Valida con los comprobantes y revisa los gastos comunes que no se hayan asignado. El indicador es el efectivo verificado menos los costos indicados. No equivale al beneficio contable devengado.

**Prueba ficticia.** Se aprobó un presupuesto de 1 500 USD y se verificó un cobro de 900 USD. Se registraron 400 de materiales, 100 de mano de obra, 50 de logística, 10 de otros gastos y 20 de impuestos. El resultado de caja es 320 USD. La misma cifra aparece en Excel. Ninguno de estos importes corresponde a las cuentas de Energía Vital.

## 5. Plan de trabajo y criterios de aceptación

| Prioridad | Trabajo | Cómo saber si quedó resuelto |
|---|---|---|
| Antes de usar la versión | Publicar únicamente la web desde una sesión autorizada. Revisar un expediente sin guardar, los permisos y el diseño conocido desde el dominio principal. | Un solo acceso a Studio. ProView solo en el proyecto. Mismo expediente al regresar. No se descarga el conjunto de adjuntos. |
| Primer cierre | Verificar vínculos, pagos sin comprobar y costos de los trabajos del año. | Cada cobro se identifica una sola vez. La suma se puede contrastar con comprobantes y el Excel conserva los importes. |
| Siguiente mejora financiera | Guardar costos reales en servidor por proyecto, fecha, concepto, moneda y comprobante, con historial de correcciones. Unificar con compras y pagos a proveedores. | Dos administradores ven el mismo cierre. Un pago genera una sola salida. Se distinguen el costo presupuestado, la obligación y el desembolso real. |
| Escala y conciliación | Agregar movimientos en el servidor con paginación y filtros por mes, expediente y proyecto. Identificar solicitudes no vinculadas y cobros posteriores. | Se incluyen historiales de más de 100 registros por solicitud y el resumen requiere pocas consultas. Se ve qué trabajos faltan por vincular. |
| Rentabilidad | Registrar consumos de inventario, gastos generales, impuestos confirmados, devoluciones y ajustes de período. | El resultado por trabajo se reconcilia con el total de la empresa y se distingue la utilidad contable del flujo de caja. |
| Tienda de Bonaire | Probar la migración 037 y el Worker comercial en un entorno de prueba. Conectar el servicio del banco contratado y conciliar antes de habilitar cobros. | No hay cobro real mientras falten credenciales de comercio y verificación del banco. Las consultas de compra pueden seguir por cuenta de cliente y WhatsApp. |

## 6. Límites y evidencia

Se probaron rutas con datos ficticios en Chromium. Esas pruebas no comprueban permisos de empleados reales, recepción por el proveedor, conciliación bancaria ni cobertura de una cuenta de cliente concreta. Se requiere verificar los dispositivos y las conexiones reales. La reserva de inventario de la tienda no se activa con el paquete de Pages.

La revisión de Energia-Vital abarca CONTINUIDAD, CONTINUIDAD-STUDIO-V2-2026-12-08, STUDIO_INTERFAZ_EMPRESARIAL, STUDIO-WEB-PLAN-INGENIERIA-MULTIDISCIPLINARIA, STUDIO-V2-CONCILIACION-Y-REVERSION, AUDITORIA_VISUAL_STUDIO, proview/AUDITORIA-CARGA-STUDIO, ECONOMIA_EMPRESARIAL y ALMACEN_EMPRESARIAL. También se cotejaron las entradas de Studio, el menú empresarial, las rutas de contratos, tarifas, presupuestos, reportes de pago y la navegación del editor original.


[Revisión web](https://github.com/Jorge123tkd/Energia-Vital/commit/2e8e8fd2628747cdc07fc482995f0400ce271175) · [Validación](https://github.com/Jorge123tkd/Energia-Vital/actions/runs/50440570980) · [Prueba del paquete](https://github.com/Jorge123tkd/Energia-Vital/actions/runs/50440592117) · [Prueba de la tienda](https://github.com/Jorge123tkd/Energia-Vital/actions/runs/50440570920)
