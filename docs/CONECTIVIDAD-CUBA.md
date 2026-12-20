# Incidente de acceso sin VPN — Bonaire
**Reporte del operador:** desde Cuba la web llega a mostrar el menú, pero queda en «Verificando el acceso» o «Verificando tu sesión». Con VPN sí funciona. No se dispone de mediciones desde una conexión cubana ni de registros de Cloudflare de esa solicitud. No atribuir de forma concluyente el problema a un bloqueo nacional, ETECSA, Cloudflare o a una política regional. La VPN cambia DNS, IP y ruta de red, por lo que es compatible con varias causas.

## Defectos encontrados en el candidato anterior
- App.svelte ocultaba todo el sitio hasta resolver la restauración de sesión, incluso la portada pública.
- La cookie de sesión ya usaba una Function del dominio web, pero api.ts aún enviaba las consultas comerciales, identidad (/api/auth/me y admin/me), archivos y catálogo al host workers.dev. Fetch y la cola de Web Locks podían quedarse esperando.
- Algunas imágenes históricas tienen enlaces absolutos almacenados del Worker. Una portada renderizada podía seguir dependiendo de ese hostname para imágenes.

## Corrección
- Portada, catálogo y navegación pública independientes de la verificación. Área privada conserva autorización y no se expone mientras se verifica. Errores de red muestran diagnóstico y reintento; no borran tokens por un HTML de intermediario ni presentan un acceso como válido.
- En los orígenes de producción conocidos se usa /api/... del mismo dominio. La Function comercial enlaza el Worker preexistente mediante ADMIN_SESSION_API (sin consulta pública externa). No se cambian secretos ni configuraciones de pagos o seguridad. QA/local conservan sus entornos. Los puentes dedicados /api/admin-session/* y /api/studio/* mantienen precedencia y políticas propias. Se bloquea setup y webhook en el puente comercial; los webhooks originales no cambian. Autorización, sesión, roles y datos siguen siendo validados por el Worker.
- Tiempo máximo: 18 s por llamada de identidad/renovación, 30 s para JSON ordinario, 90 s en recursos de mayor tamaño; la espera de bloqueo de navegador también tiene límite. Se aborta la petición local si vence el plazo y **no se reintentan automáticamente escrituras ambiguas**. Un timeout no garantiza que un servidor no haya procesado una escritura; comprobar estado antes de repetir.
- Enlaces de imágenes públicas del Worker se resuelven en el dominio web. No se cambian datos almacenados ni URLs externas.
- Diagnóstico estático /conectividad.html con botón explícito: prueba del puente /api/conexion y health público de workers.dev, sin cookies, credenciales, ID de cliente o IP en el reporte. Comparar SIN VPN y CON VPN desde la misma conexión/dispositivo.
- Costo: no se contrata ningún servicio nuevo; verificar consumo de las Functions y límites de las cuentas existentes antes de abrir el gateway comercial. La corrección no garantiza conectividad si la red bloquea también bnergiv.com, ni cambia las condiciones de disponibilidad regional de proveedores.

## Pruebas y despliegue
Unitarias con binding simulado: origen, autenticación no delegada, headers filtrados, rutas comerciales raíz, media heredada, HTML/redirect inválido, timeout en headers y body; comprobar en navegador aislado que la portada carga antes de resolver la sesión, ninguna petición ordinaria sale a workers.dev, los recursos heredados se resuelven, la sesión se conserva ante fallo del intermediario, y el diagnóstico es accesible. Verificar router compilado por Wrangler con prioridad real de ambos puentes protegidos. El paquete será candidato **no publicado**; contiene la web integrada que depende del Worker comercial y de las migraciones 37–41 cuando no estén aplicadas. No publicar Pages sola desde este candidato sin certificar compatibilidad y respaldos.

Prueba real requerida: desde la conexión cubana sin VPN, abrir https://bnergiv.com/conectividad.html tras la publicación aprobada, comprobar ambos servicios y copiar el resultado, después iniciar sesión en una cuenta de prueba autorizada. Antes de esa publicación, comprobar por separado que https://bnergiv.com/ y https://energia-vital-api.astrustrus.workers.dev/health responden sin VPN. Si falla el propio dominio, revisar DNS, TLS, conectividad y Security Events de Cloudflare (fecha, código de error o Ray ID si aparece) sin bajar reglas globales, WAF, ni autenticación.

Referencias técnicas oficiales:
- https://developers.cloudflare.com/workers/configuration/routing/
- https://developers.cloudflare.com/pages/functions/wrangler-configuration/
- https://developers.cloudflare.com/pages/functions/routing/
- https://radar.cloudflare.com/quality/cu
