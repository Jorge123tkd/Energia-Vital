# Bonaire · Cómo llevar la economía desde EV Pro Studio

**Energía Vital · 21 de diciembre de 2026 · Propuesta de trabajo y alcance preparado**

La económica debería poder abrir un proyecto, ver lo vendido, lo cobrado, lo que salió de almacén y lo que se pagó, y llegar al documento de origen de cualquier cifra. Una prueba sencilla de que el sistema funciona será explicar por qué un proyecto dejó dinero o perdió dinero sin rehacerlo en Excel.

Los cambios indicados como preparados están en la rama de desarrollo. Su publicación requiere actualizar los servicios y la base de datos. Las demás funciones se describen como propuestas.

## Cómo quedaría el trabajo diario

Desde Administración, EV Pro Studio abre un panel principal limpio. Expedientes lleva al directorio. Gestión económica cambia el menú lateral completo y ofrece una salida directa a Studio. VidCut tiene su propio Inicio para cambiar de video. La flecha Admin vuelve a la administración de Bonaire desde la portada y desde la edición.

| Dentro de Gestión económica | Qué ya permite la versión preparada | Qué completaría el flujo |
|---|---|---|
| Resumen económico | Entrar en las cinco áreas desde el panel o el menú | Priorizar cobros vencidos, gastos pendientes de respaldo y salidas sin costo |
| Catálogo comercial | Gestionar productos y categorías del mismo catálogo de Bonaire, existencia, precio de venta y ficha privada de costo en USD por producto | Código estable, proveedor, lote, unidad de compra, historial de movimientos y costo en cada salida |
| Tarifas y precios | Utilizar precio de venta y costo interno de materiales, mano de obra, transporte, manipulación y otros servicios | Conservar automáticamente la revisión aplicada al aprobar cada partida |
| Resultados anuales | Consultar el año, separar cobro y presupuesto, revisar costo estimado, anotar pagos de cada trabajo con referencia y exportar el cierre a Excel | Cargar los comprobantes individuales, gastos generales y costo de artículos entregados desde su origen |
| Contratos | Elegir expediente y proyecto, retomar el contrato correspondiente y precargar condiciones nuevas | Adaptar el documento al modelo de Energía Vital y añadir bandejas por estado, vencimiento y firma |
| Configuración | Definir empresa, notificaciones, pago, plazo, garantías, obligaciones, cambios y entrega para contratos nuevos | Valores por tipo de cliente, reglas de gastos, moneda y aprobación con fecha de vigencia |

## Por qué faltaban gastos en el resultado anual

Una tarifa de instalación tiene dos precios. El cliente puede pagar 100 USD por la instalación y la brigada cobrar 60 USD. Registrar los 100 USD otra vez como gasto borraría 40 USD de margen. Si la tarifa ya incluye transporte o si el costo de compra incluye flete, cargarlo dos veces también reduce artificialmente el resultado.

En la versión preparada, **Costo previsto** usa las fichas y tarifas vigentes cuando coinciden descripción, unidad y precio de venta en las partidas aprobadas. Con referencias antiguas, una coincidencia ambigua queda pendiente. Esta estimación puede cambiar al cambiar el catálogo. **Gastos registrados** separa materiales, pagos a trabajadores, transporte y logística, otros gastos e impuestos. Para guardar en línea, elegir el proyecto vinculado, indicar los cinco importes y la referencia y pulsar **Registrar pagos en Studio**. La acción de aplicar a la consulta y el archivo privado siguen disponibles. Al reabrir una consulta local, volver a consultar el año para traer las revisiones del servidor.

Un impuesto cobrado en la factura, un impuesto calculado y un impuesto pagado son hechos diferentes. El informe de caja usa el pago registrado. Los gastos sin respaldo se deben mostrar como pendientes de revisión. Cero significa que se verificó que no hubo gasto en esa categoría.

### Un ejemplo para probar con la económica

Se entregan cuatro equipos a 150 USD cada uno. Su ficha indica 90 USD de costo unitario. Además se facturan instalación por 100 USD y transporte por 40 USD. Para este ejemplo se supone que se cobró y pagó todo dentro del mismo período.

| Movimiento | Entrada USD | Salida USD |
|---|---:|---:|
| Equipos | 600 | 360 |
| Instalación y remuneración de la brigada | 100 | 60 |
| Transporte y logística | 40 | 25 |
| Otros gastos | — | 15 |
| Impuestos pagados, importe ilustrativo | — | 20 |
| **Total** | **740** | **480** |

El margen de los equipos es **240 USD**. El saldo de caja del trabajo es **260 USD**. Si el cliente solo abonó 500 USD, quedan 240 USD por cobrar y el saldo de caja es **20 USD**. Si las compras se pagaron el año anterior, sus salidas de caja pertenecen a aquel año. El costo del equipo entregado pertenece al cálculo de margen de esta venta. Por eso conviene mostrar la rentabilidad y la caja en columnas separadas.

## La prioridad siguiente es conservar el costo histórico

1. **Diseñar.** ProView propone añadir los materiales nuevos al inventario consolidado al guardar. La sincronización de cambios y retiros se elige aparte. Para estructuras compuestas, proponer una lista de piezas medibles y excluir los objetos decorativos. Un volumen dibujado como casa no da por sí mismo los metros de cable, tornillos o bloques necesarios.
2. **Presupuestar.** Asociar cada partida al identificador y la revisión del producto o tarifa. Guardar cantidad, unidad, moneda, costo de referencia, venta, descuentos y responsable. Un cambio posterior de tarifa no debe reescribir una oferta aprobada.
3. **Reservar.** Al aprobar, separar compromiso y existencia disponible. Si se necesitan diez paneles y hay ocho, mostrar el faltante de dos. Ningún dibujo ni modificación del proyecto debe consumir mercancía.
4. **Entregar.** Registrar una salida por producto, almacén, lote y proyecto con cantidad real, costo de salida, venta pactada, fecha y comprobante. Impedir repetir el movimiento al reintentar. Una devolución revierte la cantidad y el costo originales con motivo y autor.
5. **Cobrar y pagar.** Vincular cada abono, pago a brigada, viaje, compra y tributo a su documento. Separar gastos generales de gastos de proyecto. Mostrar las monedas por separado y exigir fecha, fuente y tipo de cambio antes de consolidar.
6. **Cerrar el período.** Comparar existencias, documentos, deuda y caja. Bloquear el cierre definitivo ante costos pendientes. Permitir correcciones auditadas mediante reversos, con autorización para reabrir.

La primera entrega cubre la propuesta de materiales, la ficha privada, las referencias de costo y el registro por proyecto y año. El movimiento histórico de almacén y los comprobantes individuales siguen pendientes. El informe actual no certifica utilidad neta contable.

## Qué se comparte y quién lo controla

**Studio es el lugar de trabajo.** La ficha comercial y las categorías se gestionan sobre los mismos registros que usa Bonaire. La tienda utiliza los datos publicados. Los costos y referencias privadas se guardan por separado. Conviene dejar en la administración web la presentación, fotos, destacados y visibilidad, y reservar la edición de precio y existencias a Gestión económica. Los productos con movimientos deberían archivarse para conservar su historia.

La **biblioteca técnica** conserva objetos y especificaciones para diseñar, incluso cuando no se venden. El **catálogo comercial** conserva lo comprable o facturable. Una referencia técnica puede vincularse a más de una opción de proveedor. **Plantillas** consulta la colección de plantillas de Studio. Los conjuntos de ProView van actualmente a la biblioteca compartida de ProView. Antes de mover registros hay que comparar el inventario real de plantillas por origen, versión y permisos. No se ha confirmado ninguna pérdida de datos.

| Perfil | Acceso previsto | Protección |
|---|---|---|
| Administrador | Todas las áreas y permisos | Autoriza altas, cambios sensibles, cierres y reaperturas |
| Moderador | Administración web dentro de sus permisos actuales | Se retiran accesos a Studio y VidCut y se bloquean sus servicios de datos desde la web |
| Económico | Administración web y únicamente Gestión económica dentro de Studio | Pendiente de implementar y probar en cada API. Debe poder trabajar con precios, contratos y resultados sin acceso a ingeniería, VidCut, secretos o gestión de usuarios |

No usar una cuenta administradora provisional para la económica. La prueba mínima para habilitar el perfil es entrar siguiendo enlaces normales y directos, intentar leer y modificar recursos fuera del alcance, comprobar la denegación del servidor y verificar que los cambios de permisos alcancen las sesiones abiertas. Las copias locales del editor no equivalen a un acceso a los datos de la empresa.

## Contratos con menos campos

Propuesta de pantalla única con cliente y proyecto arriba, importe y alcance tomados del presupuesto aprobado, condiciones habituales plegadas y una lista corta de datos faltantes. El usuario debe poder ver el origen de los valores, cambiar solo este contrato o actualizar la plantilla para los siguientes.

Cuando llegue la proforma se clasificará cada campo como dato del expediente, dato del presupuesto, valor de empresa o excepción por trabajo. Se conservarán el texto exacto y la revisión de cada contrato emitido. El borrador, la revisión, la aprobación y la firma deben seguir siendo estados distinguibles.

## Taller de ProView

- En **Apariencia**, seleccionar un bombillo, plafón o luminaria compatible y ajustar color e intensidad del 0 al 200 %. En el modo nocturno, 0 apaga esa luz. Son porcentajes visuales. El vidrio toma como referencia la luz interior más intensa. La vista usa hasta 16 focos de iluminación local.
- En un contenedor ordinario, elegir puerta, ventana o taquilla, cara y posición. **Preparar otra** separa la abertura nueva de la seleccionada. El editor busca espacio y evita solapes. Se admite un máximo de 24 aberturas sujeto al espacio útil de cada cara. La delantera personalizada sustituye visualmente la puerta de carga hasta retirar su última abertura.
- Para probar **Bonaire-Movilidad.zip**, abrir **Fichas**, elegir **Importar paquete de materiales**, revisar las seis fichas y confirmar. Incluye dos motos, un sedán, un SUV, un camión y una luminaria. Son modelos ilustrativos. Volver a importar el mismo paquete no crea duplicados.
- **Editar objeto como ficha nueva** toma nombre, medidas y color del objeto con ficha. Las modificaciones de vértices, luces y aberturas permanecen en el diseño. Para una estructura de varias piezas se conserva la función de conjuntos. El paso siguiente es guardar esos ajustes completos como una variante compuesta, con vista previa y desglose de piezas.
- El ZIP acepta un manifiesto de materiales de hasta 1 MiB y 500 fichas compatibles, con una licencia. Se conserva JSON. Un identificador y revisión iguales con contenido distinto bloquean la importación. Una actualización legítima necesita una revisión nueva. Compartir en la biblioteca web es una acción separada.

## Pagos y clave del servidor

Para nuevas compras se ofrece WhatsApp. Se mantiene la cotización y la revisión de pedidos históricos. El formulario de cada proveedor explica qué falta y solo admite credenciales cuando el servidor puede validarlas y protegerlas. La configuración revisada del Worker declara el servicio de Studio. Para los pagos aún faltan los conectores privados correspondientes a BONAIRE_PAYPAL, BONAIRE_STRIPE y BONAIRE_APPLEPAY.

La clave BONAIRE_PAYMENT_MASTER protege credenciales guardadas en el servidor. No es la contraseña del banco ni la clave del comercio. Para el alta inicial, desde la copia actualizada de Energia-Vital en Windows, con dependencias instaladas y sesión de Cloudflare de la empresa, comprobar primero la cuenta y ejecutar la consulta de solo lectura.

```powershell
Set-Location "$HOME\Desktop\Energia-Vital"
npx --no-install wrangler whoami
node scripts/preparar-clave-pagos.mjs --comprobar
```

Verificar en Cloudflare que el Worker sea energia-vital-api, que D1 sea energia-vital-db y que no haya otra versión pendiente con una clave creada. Si ya existe una clave o hay credenciales cifradas, conservarla y revisar la recuperación o rotación con el responsable del sistema. Solo en la primera alta, cuando las comprobaciones sean favorables y se haya decidido crearla, ejecutar una vez lo siguiente.

```powershell
node scripts/preparar-clave-pagos.mjs --preparar
```

El script genera 32 bytes aleatorios en memoria y envía el valor en Base64 a Wrangler por entrada estándar. Prepara una versión del Worker sin desplegarla. Antes de activarla se debe revisar su contenido, confirmar la versión de código que se publicará y establecer custodia y recuperación. No incluir la clave en el repositorio, en la web, en mensajes o en capturas. El script se ha probado con simulación. No se ejecutó contra la cuenta real.

La activación comercial es independiente. Validar titular, país del comercio, disponibilidad del proveedor, procesador y dominio. Una cuenta extranjera por sí sola no garantiza que el proveedor permita una operación. Probar confirmación auténtica, rechazos, repetición de notificaciones y reembolso en un entorno de pruebas antes de habilitar cobros.

Documentación oficial de [secretos de Cloudflare](https://developers.cloudflare.com/workers/configuration/secrets/) y [configuración de Apple Pay](https://developer.apple.com/help/account/capabilities/configure-apple-pay-on-the-web/).

## Antes de llevarlo a revisión empresarial

La publicación técnica requiere respaldo comprobado, ensayo de la migración 042 en una copia aislada, despliegue coordinado de API y web y comprobaciones con perfiles y proyectos de prueba. El alta de pasarelas se puede mantener pendiente.

Para la evaluación empresarial, llevar una venta completa, una entrega parcial, una devolución, un cobro en otro año y un gasto sin proyecto. Pedir a la económica que reconstruya cada cifra desde documentos, historial y permisos, y que pruebe la restauración del respaldo. Definir con la profesional responsable los libros, comprobantes, criterios fiscales y requisitos de conservación aplicables. Este plan describe controles internos y no acredita conformidad contable o legal.
