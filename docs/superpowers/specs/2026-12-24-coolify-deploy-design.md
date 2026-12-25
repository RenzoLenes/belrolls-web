# Belrolls: despliegue en Coolify y SEO

Fecha: 2026-12-24. Estado: aprobado el 2026-12-24, también por Cheyenne, la dueña (títulos, datos reales, fotos y descripciones).

## 1. Objetivo

Publicar la web pública y el panel de ventas en `https://belrolls.com`, desde el servidor propio con Coolify, con un despliegue automático parecido al de Vercel: cada cambio unido a `main` se prueba, se construye y se publica solo.

De paso, dejar la web lista para que Google la encuentre y la muestre bien.

**Funciona si:**
- Al unir a `main`, la web nueva está publicada en unos 7 minutos, sin tocar el servidor.
- Un cambio que rompe las pruebas nunca llega a producción.
- Si la versión nueva no arranca, sigue sirviendo la anterior. Volver a una versión pasada toma un minuto desde Coolify.
- `pnpm check:launch` termina en «Listo para publicar».
- Google puede leer `sitemap.xml`, `robots.txt` y la ficha de panadería; el panel nunca aparece en buscadores.

**Fuera de esta versión:**
- Respaldos de la base. Quedan pendientes y anotados en el README (sección 9).
- Proxy de Cloudflare (nube naranja). Se puede activar después como paso aparte (sección 6).
- Mover los ajustes de la tienda al panel. Hoy siguen en `src/data/store-settings.ts`.
- Ambientes de prueba (staging) o vistas previas por PR.

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Dónde corre | Todo en Coolify: web pública y panel salen del mismo contenedor. Vercel se desconecta. |
| Quién construye | GitHub Actions corre las pruebas y construye la imagen; el servidor solo la descarga y la arranca. |
| Dónde vive la imagen | GHCR privado: `ghcr.io/renzolenes/belrolls-web`. |
| Cómo se avisa a Coolify | Webhook de despliegue de Coolify, llamado desde GitHub con una llave en los secretos. |
| Dominio | `belrolls.com` sirve la web; el panel queda en `/panel`; `www.belrolls.com` redirige a `belrolls.com`. |
| DNS | Cloudflare en nube gris (solo DNS, sin proxy). |
| IP real del cliente | Traefik de Coolify pone `X-Real-IP`; el límite de intentos de login ya lee ese header (`DEFAULT_IP_HEADER = 'x-real-ip'`). No cambia nada. |
| Respaldos | Ninguno por ahora. |
| Datos de la tienda | Son reales: `isSample: false` en catálogo y ajustes. |

## 3. Flujo de despliegue

`.github/workflows/ci.yml` pasa a tener tres trabajos:

1. **`test`**, igual que hoy: Postgres de servicio, `pnpm check`, `pnpm test`, `pnpm test:e2e`, y el reporte de Playwright si falla.
2. **`image`**, depende de `test`.
   - En un PR no corre (decisión del dueño, 2026-12-24, para ahorrar minutos): si un cambio rompe el `Dockerfile`, falla en `main` antes de desplegar.
   - En `main`: inicia sesión en GHCR con el `GITHUB_TOKEN` del propio workflow y sube la imagen con dos etiquetas, `latest` y `sha-<commit corto>`. Usa la caché de GitHub (`type=gha`) para que la segunda vez tarde menos.
3. **`deploy`**, solo en `main`, depende de `image`. Llama al webhook de Coolify:

   ```sh
   curl --fail-with-body --max-time 60 -H "Authorization: Bearer $COOLIFY_TOKEN" "$COOLIFY_WEBHOOK_URL"
   ```

   Los dos valores entran como variables de entorno desde los secretos, nunca escritos dentro del comando.

**Permisos:** `contents: read` para todo el workflow; `packages: write` solo en `image`.

**Concurrencia:**
- En los PR, un push nuevo cancela la corrida anterior, como hoy.
- En `main` no se corta una corrida en curso. Si llegan varios pushes seguidos, GitHub salta los que esperan y despliega el último.
- `deploy` usa su propio grupo `deploy-production`, sin cancelar el que esté en curso, para que dos despliegues no se pisen.

**Acciones de terceros** (`docker/login-action`, `docker/setup-buildx-action`, `docker/build-push-action`, `docker/metadata-action`): fijadas a un SHA de commit, no a una etiqueta, porque tocan la llave de GHCR.

El comentario de cabecera del workflow cambia: ya no dice «Sin despliegue».

## 4. Cambios en el repositorio

### 4.1 Imagen

En `Dockerfile`:
- **`LABEL org.opencontainers.image.source="https://github.com/RenzoLenes/belrolls-web"`.** Así GHCR une el paquete al repositorio y hereda sus permisos.
- **`HEALTHCHECK` con `node scripts/healthcheck.mjs`,** porque la imagen no trae `curl` ni `wget`. El script pide `http://127.0.0.1:4321/api/health` y sale con 0 si responde 200 en menos de 4 s. Valores: intervalo de 30 s, espera de 5 s, 30 s de gracia al arrancar y 3 reintentos. Coolify no lee este `HEALTHCHECK` en apps de tipo Docker Image: allá se activa su revisión propia, tipo comando, con el mismo script (sección 5.2).
- Lo demás no cambia: `scripts/start.mjs` ya corre las migraciones antes de arrancar.

`docker-compose.yml` se queda solo para probar la imagen en local. Producción no lo usa.

### 4.2 `/api/health` y `/api/health/db`

Dos rutas nuevas en `src/pages/api/health/`, con `prerender = false`. Decisión del dueño (2026-12-24): el chequeo de Coolify no depende de la base, para que una caída de la base no tumbe la carta.
- **`GET /api/health`** solo confirma que la app responde: 200 `ok`, sin tocar la base. Es el que usan Docker y Coolify. Un despliegue nuevo sigue protegido: `scripts/start.mjs` migra la base antes de escuchar, así que sin base la app nunca responde.
- **`GET /api/health/db`** corre además `select 1`, con un límite de 2 segundos: 200 `ok` o 503 `error`. Sirve para revisar la base a mano o con un monitor.
- **Sin detalles** del error ni otros datos.
- **Cabecera** `cache-control: no-store`.
- **Sin sesión.** La ruta no está bajo `/panel` ni `/api/panel`, así que el middleware la deja pasar sin buscar actor.

### 4.3 Ajustes de la tienda

En `src/data/store-settings.ts`:

```ts
isSample: false,
seasons: [{ ordersFrom: '2026-12-18', deliverFrom: '2026-12-28', deliverTo: '2027-12-31' }],
closedDates: [],
```

- Se quita el comentario «Ajustes de muestra».
- WhatsApp, `deliveryWeekdays: [1, 3, 5]`, `freeShippingMin: 3500` y `leadHours: 24` no cambian.
- No se cierran feriados. La web dice en tres lugares que el pedido queda confirmado cuando se responde por WhatsApp, así que un pedido para un feriado no compromete a nada.

En `src/data/catalog.ts`: `isSample: false`.

### 4.4 `check:launch`

En `scripts/check-launch.mjs`:
- **Se mantienen los tres bloqueos:** catálogo de muestra, ajustes de muestra y falta de `site`.
- **Nueva advertencia, que no bloquea:** avisa si la última temporada termina en menos de 60 días, o si ya terminó. Ejemplo: «La venta termina el 31 de diciembre de 2027: agrega la temporada siguiente en store-settings.ts». La función que calcula la advertencia recibe la fecha de hoy, para poder probarla.
- **Se quita la lista de «datos por confirmar»** (precios, sabores, fechas, fotos y textos). La dueña confirmó los datos, las fotos y las descripciones el 2026-12-24.
- **CI corre `pnpm check:launch`** en `test`. La advertencia de los 60 días sale como `::warning::` en GitHub, y un bloqueo hace fallar la corrida.

### 4.5 SEO

- **`site: 'https://belrolls.com'`** en `astro.config.mjs`. Con eso, la imagen al compartir queda con dirección completa.
- **`canonical`** en `Base.astro`, armado con `Astro.site` y la ruta, siempre sin `www`.
- **`@astrojs/sitemap`**, con un filtro que saca todo lo que empiece con `/panel`.
- **`src/pages/robots.txt.ts`** (prerenderizado):

  ```
  User-agent: *
  Disallow: /panel
  Disallow: /api
  Sitemap: https://belrolls.com/sitemap-index.xml
  ```

  La dirección del sitemap sale de `Astro.site`.
- **Ficha de panadería en JSON-LD** (`@type: Bakery`), en la portada.
  - **Datos:** nombre, `url`, logo, imagen (`og.jpg`), teléfono `+51933632662`, `sameAs` al Instagram `https://www.instagram.com/belrolls/`, `areaServed` Lima y `hasMenu` con los sabores y sus precios en PEN.
  - **Todo se arma desde `catalog.ts` y `store-settings.ts`,** así que nunca queda desactualizada.
  - **No se inventa nada:** sin dirección ni horario de atención, porque el negocio no tiene local.
- **El panel sigue con `noindex, nofollow`,** como hoy.
- **Título y descripción**, aprobados por la dueña:
  - Título: «Belrolls · Roles de canela a pedido en Lima».
  - Descripción: «Cinnamon rolls grandes y recién horneados, con delivery en Lima. Arma el tuyo con relleno, cobertura y topping, o elige un sabor de la casa, y pídelo por WhatsApp.»
- **Velocidad:** se pasa Lighthouse contra producción al final del lanzamiento. Los arreglos que salgan son trabajo aparte.

### 4.6 README

- **«Cómo se publica» y «Checklist de despliegue»** se reemplazan por la guía de Coolify de la sección 5: configuración, orden del lanzamiento, cómo volver a una versión anterior y respaldos pendientes.
- **«Antes de publicar»** usa `belrolls.com` como ejemplo en vez de `belrolls.pe` y explica la advertencia de fin de temporada.
- **Nueva sección «SEO fuera del código»:** Search Console, Perfil de Empresa en Google (lo crea la dueña, porque Google verifica al dueño) y el link en la bio de Instagram.

## 5. Configuración fuera del repositorio

Cada paso lo hace el dueño desde la pantalla, o el agente si recibe un sí explícito para ese paso.

### 5.1 GitHub

- **Secretos del repositorio:**
  - `COOLIFY_WEBHOOK_URL`: la URL de despliegue de la app en Coolify.
  - `COOLIFY_TOKEN`: una llave de la API de Coolify que solo puede desplegar.
- **Un token de GitHub con `read:packages`,** solo para que el servidor descargue la imagen. No se guarda en el repositorio.

### 5.2 Servidor y Coolify

1. **En el servidor, una vez:** `docker login ghcr.io` con ese token de solo lectura, con el mismo usuario con el que Coolify entra por SSH.
2. **Recurso Postgres en Coolify,** sin puerto público.
3. **App desde la imagen** `ghcr.io/renzolenes/belrolls-web:latest`, en el puerto 4321.
4. **Variables:**
   - `DATABASE_URL`: la dirección interna del Postgres de Coolify;
   - `BETTER_AUTH_SECRET`: se genera en ese momento con `openssl rand -base64 32`;
   - `BETTER_AUTH_URL=https://belrolls.com`.
5. **Dominios** `https://belrolls.com` y `https://www.belrolls.com`, con redirección a la dirección sin `www`. El certificado lo saca Traefik con Let's Encrypt.
6. **Salud.** Activar la revisión de Coolify, tipo comando, con `node scripts/healthcheck.mjs`. Sin ella, Coolify da por buena la versión nueva apenas arranca. El tipo HTTP no sirve, porque pide `curl` o `wget` y la imagen no los trae.

### 5.3 Cloudflare (nube gris)

- `A`: `belrolls.com` apunta a la IP del servidor.
- `CNAME`: `www` apunta a `belrolls.com`.
- `TXT`: la verificación de Google Search Console.

### 5.4 Orden del lanzamiento

1. **Desconectar el despliegue automático de Vercel.** Así, al unir el PR, Vercel no intenta construir el panel sin base de datos.
2. **Unir el PR #10.** Lo hace el dueño. GitHub prueba, construye, sube la imagen y avisa a Coolify; la app crea las tablas al arrancar.
3. **Primera carga, desde la terminal de la app en Coolify:**
   - `node_modules/.bin/tsx scripts/panel-seed.ts`;
   - `node_modules/.bin/tsx scripts/panel-create-admin.ts`. La contraseña la escribe el dueño; el agente no la ve.
4. **Revisión:**
   - la web abre en `https://belrolls.com` y `www` redirige;
   - el panel pide login y entra;
   - `/api/health` y `/api/health/db` responden `ok`;
   - Traefik no tiene `forwardedHeaders.insecure`, para que nadie falsee `X-Real-IP`;
   - Lighthouse en celular.
5. **Search Console:** verificar el dominio y enviar el sitemap.

## 6. Seguridad

- **La base no tiene puerto público.** Solo la app la alcanza por la red interna de Coolify.
- **Secretos.** Viven solo en Coolify y en los secretos de GitHub. Nunca van en el repositorio, en la imagen ni en los registros del workflow.
- **Tokens con el mínimo permiso.**
  - El `GITHUB_TOKEN` escribe paquetes solo en el trabajo `image`.
  - El servidor tiene un token de solo lectura.
  - La llave de Coolify solo despliega.
- **`/api/health` y `/api/health/db` no exponen datos.** Solo dicen `ok` o `error`.
- **Proxy de Cloudflare.** Si algún día se activa la nube naranja, hay que hacer tres cosas: poner `AUTH_IP_HEADER=cf-connecting-ip`, limitar el servidor a las IP de Cloudflare y cambiar SSL a «Full (strict)». Es un cambio aparte, con su propia aprobación.

## 7. Errores y recuperación

| Qué pasa | Resultado |
|---|---|
| Fallan las pruebas | No se construye ni se publica nada. |
| Falla la construcción de la imagen | No se publica; producción sigue con la imagen anterior. |
| Falla el webhook (Coolify caído, llave mala) | El trabajo `deploy` falla en rojo; la imagen ya está en GHCR y se puede desplegar a mano desde Coolify. |
| La imagen nueva no arranca o no logra migrar la base | La revisión de Coolify no pasa y no reemplaza el contenedor sano. |
| La base se cae con la app ya en línea | La carta sigue en línea; el panel falla y `/api/health/db` responde `error`. |
| Una versión publicada tiene un error | En Coolify se cambia la etiqueta a un `sha-…` anterior y se vuelve a desplegar. Las migraciones de Drizzle solo agregan; si una versión cambiara la base de forma incompatible, eso se avisa en su PR. |
| La temporada está por terminar | `check:launch` avisa en cada corrida de CI desde 60 días antes. |

## 8. Pruebas

- **`/api/health`:** responde 200 `ok` sin tocar la base. **`/api/health/db`:** 200 `ok` con la base arriba, y 503 `error` si la consulta falla o no contesta en el límite. Ninguna pide sesión.
- **`scripts/healthcheck.mjs`:** sale con 0 si `/api/health` responde 200, y con 1 si responde 503 o no hay nadie escuchando.
- **`check:launch`:**
  - sin bloqueos con los datos reales y `site`;
  - advierte a los 59 días del fin de temporada y no a los 61;
  - advierte si la temporada ya terminó.
- **`robots.txt`:** contiene `Disallow: /panel`, `Disallow: /api` y la dirección del sitemap.
- **Sitemap:** después de `pnpm build`, `dist/client/sitemap-0.xml` incluye la portada y ninguna ruta `/panel`.
- **JSON-LD:**
  - es JSON válido, de tipo `Bakery`;
  - trae un elemento de menú por sabor disponible, con su precio en PEN igual al del catálogo;
  - no tiene `address`.
- **Portada:**
  - tiene `canonical` igual a `https://belrolls.com/`;
  - ya no muestra el aviso «Precios de muestra».
- **Fechas:** con la nueva temporada, el 24 de diciembre de 2026 la primera fecha ofrecida es el lunes 28, y el 5 de enero de 2027 sí hay fechas.
- **Imagen:** el trabajo `image` construye y sube la imagen en cada push a `main`; en los PR no corre.

## 9. Pendientes

- **Respaldos.** La recomendación es activar los respaldos programados del Postgres en Coolify hacia un bucket S3 (Cloudflare R2), con retención de 7 días diarios y 4 semanales, y probar una restauración una vez.
- **Arreglos de velocidad** que salgan de Lighthouse.
- **Llevar los ajustes de la tienda al panel,** para que la dueña cambie fechas sin desplegar.
