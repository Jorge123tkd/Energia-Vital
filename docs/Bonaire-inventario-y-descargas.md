# Bonaire · Un inventario para la web, Studio y los presupuestos

**Alcance acordado para una implementación gradual · 21 de diciembre de 2026**

Complemento del [plan de gestión económica](Plan-Bonaire.md). Las funciones se incorporan por etapas.

## Versión 880690d · 22 de diciembre de 2026

Esta entrega integra la primera alta de equipo, existencias y ficha de costo en la web y en Studio. Un moderador puede registrar un producto para revisión del administrador. El sistema comprueba el código único, distingue costos en USD de la moneda de venta y evita repetir el alta al reenviar la misma solicitud.

El presupuesto conserva el identificador del producto seleccionado y al aprobarlo se registra la revisión de costo disponible. El importe estimado se mantiene separado del gasto pagado. Las partidas libres y antiguas no se vinculan automáticamente a un producto por nombre. Reservas, entregas, devoluciones y conciliación con ProView quedan pendientes.

En Gestión económica → Descargas hay filtros de inventario por búsqueda, categoría y almacén. Se generan PDF y Excel, por separado o en un ZIP. Los menús ⋯ permiten descargar la selección, una ficha, resultados anuales o por proyecto y una copia comercial de presupuestos aprobados. Los archivos de inventario y caja son internos. La descarga del presupuesto excluye costos privados. La documentación completa y los modelos tributarios se abordarán después.

El resto del documento describe el objetivo y las siguientes fases. El despliegue se verifica por separado.

## La misma ficha en todas las áreas

La persona que registra un equipo desde Administración web debe encontrarlo después en EV Pro Studio con el mismo código, categoría, unidad y existencias. Studio gestiona el inventario y la web muestra la parte comercial. ProView, el inventario consolidado y el presupuesto deben enlazar la misma referencia. Los objetos puramente visuales y los servicios no consumen mercancía.

**Ejemplo de control.** Hay diez paneles. El diseño usa cuatro y el presupuesto ofrece cuatro. Siguen existiendo diez paneles. Si al aprobar se reservan cuatro, quedan seis disponibles. Al entregar tres quedan siete en almacén, uno reservado y seis disponibles. El informe de costos debe recoger las tres unidades entregadas al costo registrado en la salida. Repetir el guardado del diseño no modifica esas cifras.

## Alta desde la administración web

El moderador autorizado entra en **Productos → Añadir producto**. Una sola pantalla contiene tres grupos de datos.

| Grupo | Datos que debe poder completar |
|---|---|
| Producto | Código, nombre, categoría, marca o modelo si procede, unidad, descripción e imágenes |
| Inventario | Existencia inicial, almacén si corresponde y referencia de entrada |
| Ficha de costo privada | Costo unitario, moneda, gastos de compra imputables, referencia y precio de venta |

Buscar por código y sugerir coincidencias antes de crear. Si el producto existe y llega otro lote, registrar una entrada en la ficha existente. Mostrar ejemplos breves junto a los campos y distinguir precio por unidad de precio por caja. Si se compraron diez unidades por 900 USD y el flete total fue 50 USD, el costo unitario resultante es 95 USD. Si los 900 USD ya incluían el flete, el costo es 90 USD.

**Regla de alta.** Guardar producto, primera ficha de costo y existencia inicial como una sola operación. Si falta la ficha o falla el guardado, evitar que aparezca un producto incompleto o un movimiento duplicado. Mantener los datos escritos para corregirlos. Los productos antiguos sin costo se marcan para completar, sin atribuirles costo cero.

El moderador autorizado puede introducir la ficha inicial desde la web. La propuesta mantiene separadas la autorización para publicar y la autorización para consultar o cambiar costos anteriores. El servidor debe comprobar cada permiso. Registrar quién hizo el alta y cuándo. Reservar el acceso general a costos, márgenes, informes internos y declaraciones a los perfiles económicos autorizados. Los datos privados deben excluirse también de las respuestas de la tienda y de los archivos para clientes.

Al presupuestar, conservar el código estable, la unidad y la revisión de la ficha aplicada. Mantener la venta acordada y el costo histórico aunque cambie después el catálogo. Una partida antigua sin vínculo seguro queda pendiente de identificación.

## Descargas de Gestión económica

Propuesta de acceso doble. El menú **⋯** en una ficha, presupuesto, proyecto o informe descarga lo que se está viendo, respetando los filtros. **Gestión económica → Descargas** permite reunir varios documentos por período, proyecto, categoría o almacén. Mostrar la selección, el período, la moneda y el destino antes de generar el archivo.

| Documento | Formato y contenido propuestos |
|---|---|
| Inventario | Excel editable con existencias, reservas, disponibles y valoración interna. PDF con el corte a una fecha |
| Ficha de costo | PDF individual o Excel por categoría, solo para personal autorizado |
| Presupuesto | PDF para el cliente y Excel interno con las partidas vinculadas |
| Resultados | Excel y PDF por proyecto, mes o año con ingresos, costos, gastos y partidas pendientes |
| Documentación completa | ZIP con índice, documentos y anexos seleccionados, separando la copia del cliente de la interna |
| Declaración jurada de impuestos | Borrador y anexos para revisión de la económica. Confirmar el modelo y período aplicables antes de generar una versión oficial |

Usar la identidad de Bonaire en los documentos propios, con márgenes amplios y controles despejados. Reutilizar los datos disponibles de la persona o empresa. Respetar el formato exigido cuando se trate de un formulario oficial. Descargar un borrador no presenta una declaración.

## Orden propuesto

1. Unificar el alta desde web y Studio con ficha obligatoria y permisos limitados. Probar reintentos, duplicados, datos incompletos y privacidad.
2. Vincular presupuestos, reservas, entregas y devoluciones. Validar el ejemplo de los diez paneles y conservar el costo histórico.
3. Empezar las descargas por Excel de inventario y PDF de presupuesto. Verificar que el menú contextual y la pantalla central devuelvan las mismas cifras con los mismos filtros.
4. Incorporar expedientes completos y los modelos tributarios revisados por la económica. Probar que ninguna copia para el cliente contenga información interna.
