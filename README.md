# Belrolls · web

La página donde tus clientes arman su rol o eligen un sabor de la casa y te mandan el pedido
por WhatsApp ya escrito. La web pública no usa base de datos: todo lo que cambia (precios,
sabores, días de entrega) vive en **dos archivos de texto**. Los editas, unes el cambio a `main` y
se publica solo (ver [Despliegue](#despliegue)). El panel de ventas interno (`/panel`) sí usa Postgres; ver la sección [Panel](#panel).

| Qué quieres cambiar | Archivo |
|---|---|
| Precios, rellenos, coberturas, toppings y sabores | `src/data/catalog.ts` |
| WhatsApp, días de entrega, temporadas, días cerrados | `src/data/store-settings.ts` |
| Fotos de los sabores | `src/assets/flavors/` |
| Foto grande de la portada | `src/assets/hero/hero-rolls.png` |
| Logo | `src/assets/logo-crema.png` |
| Imagen que aparece al compartir el enlace | `public/og.jpg` (1200 × 630 px) |

Puedes editar los archivos desde GitHub (botón del lápiz) o desde cualquier editor de texto.
Cambia solo lo que está entre comillas o los números, y deja intactas las comas, llaves y
corchetes. Si algo se rompe, la publicación falla y la página anterior sigue en línea.

## Cambiar un precio

Los precios se escriben **en céntimos, sin punto ni coma**: `1500` son S/ 15.00 y `350` son S/ 3.50.

En `src/data/catalog.ts`:

- **Rol base** (el precio de partida del armador): `baseRollPrice: 1200,`
- **Un relleno, una cobertura o un topping:** busca su nombre y cambia `price`. Lo que se cobra es
  lo que suma al rol base (el primer relleno, `canela`, es el incluido y cuesta `0`). Por ejemplo, para que la Nutella sume S/ 3.50:

  ```ts
  id: 'nutella',
  name: 'Nutella',
  price: 350,
  ```

- **Un sabor de la casa:** busca su nombre en la lista `flavors` y cambia `price` (es el precio
  del rol completo).

## Deshabilitar un sabor, un relleno, una cobertura o un topping

Cada uno tiene `available: true`. Cámbialo a `false` y deja de aparecer en la página:

```ts
id: 'mocaccino',
name: 'Mocaccino',
price: 1500,
available: false,
```

Para volver a ofrecerlo, ponlo otra vez en `true`. Si alguien tenía ese producto guardado en su
pedido, la página se lo quita y le avisa.

Otros datos de cada sabor:

- `description`: el texto que se lee en el destacado.
- `featured: true`: aparece en el destacado grande (máximo 5). Con `false` solo sale en el menú.
- `color`: el color de la forma del menú.

El máximo de toppings por rol es `maxToppings: 3`.

## Cambiar o apagar un relleno

Los rellenos están en la lista `fillings` de `src/data/catalog.ts`, en el orden en que se
muestran en el primer paso del armador. El **primero** es el que viene incluido en el rol base:
déjalo con `price: 0` y `available: true`.

- **Cambiar el precio:** edita `price` (en céntimos, como los demás).
- **Apagarlo:** pon `available: false`. Deja de aparecer y, si alguien lo tenía en su pedido
  guardado, la página se lo quita y le avisa.
- **Cambiar su nombre o su color de muestra:** `name` y `swatch`.
- **Su imagen:** `layer` apunta al archivo de `public/builder/` (`fill-<nombre>.webp`). Esas
  imágenes salen de `art/fill-<nombre>.png` con `scripts/build-layers.py`.

## Abrir una temporada y cerrar días

En `src/data/store-settings.ts`, cada temporada tiene tres fechas (año-mes-día):

```ts
seasons: [
  { ordersFrom: '2026-12-18', deliverFrom: '2026-12-28', deliverTo: '2027-12-31' },
],
```

- `ordersFrom`: desde qué día se aceptan pedidos.
- `deliverFrom` y `deliverTo`: primera y última entrega de la temporada.

Para abrir una temporada nueva, agrega otra línea igual dentro de los corchetes (separada por
coma). Fuera de toda temporada, la página se puede mirar y armar, pero en vez del botón de
WhatsApp dice cuándo vuelves a recibir pedidos (o «Pronto anunciaremos nuevas fechas» si no hay
ninguna futura).

Hoy la venta está abierta hasta el 31 de diciembre de 2027. `pnpm check:launch` avisa cuando
faltan menos de 60 días para que termine la última temporada, así hay tiempo de cargar la
siguiente. Cualquier cambio en este archivo se publica al unirlo a `main` (ver [Despliegue](#despliegue)).

Para **cerrar días sueltos** (un feriado, un día que no horneas), agrégalos a `closedDates`:

```ts
closedDates: ['2026-12-25', '2027-01-01'],
```

Otros ajustes del mismo archivo:

- `deliveryWeekdays: [1, 3, 5]`: días de entrega (0 = domingo, 1 = lunes … 6 = sábado).
- `leadHours: 24`: con cuántas horas de anticipación recibes pedidos.
- `freeShippingMin: 3500`: desde qué monto del pedido el envío es gratis, en céntimos (3500 = S/ 35).
- `whatsapp: '51933632662'`: tu número, con el 51 adelante y sin espacios.

## Reemplazar las fotos de muestra

- **Sabores:** guarda la foto nueva en `src/assets/flavors/` (PNG o JPG, idealmente cuadrada, de
  al menos 900 px, sin texto encima) y pon su nombre de archivo en el `image` del sabor en
  `catalog.ts`. Para un sabor nuevo, copia el bloque de uno existente y cambia `id` (sin tildes
  ni espacios, por ejemplo `'tres-leches'`), nombre, precio, descripción e imagen. La página
  genera sola las versiones livianas para celular.
- **Portada:** reemplaza `src/assets/hero/hero-rolls.png` por otra con fondo transparente y el
  mismo nombre.
- **Logo:** reemplaza `src/assets/logo-crema.png` (logo en color crema, fondo transparente).
- **Al compartir:** `public/og.jpg`, de 1200 × 630 px.

Las imágenes del armador («Arma tu rol») están en `public/builder/` y se generan con un script;
no conviene cambiarlas a mano.

## Antes de publicar

Los datos de la carta, los ajustes, las fotos y los textos son los reales, confirmados por la
dueña el 2026-12-24. En la carpeta del proyecto:

```sh
pnpm check:launch
```

Debe decir «Listo para publicar». Termina con error si el catálogo o los ajustes vuelven a decir
`isSample: true` (la página mostraría el aviso «Precios de muestra») o si falta
`site: 'https://belrolls.com'` en `astro.config.mjs` (sin él, la imagen al compartir por WhatsApp
o Facebook no se ve). Además avisa, sin bloquear, cuando la venta está por terminar. Corre en
GitHub en cada PR y en cada push a `main`.

## Despliegue

La web pública y el panel salen del mismo contenedor, que corre en Coolify en el servidor propio,
con su Postgres. La dirección es `https://belrolls.com`; el panel está en `/panel`. El diseño
completo está en `docs/superpowers/specs/2026-12-24-coolify-deploy-design.md`.

**Cómo funciona.** Cada push a `main` (al unir un PR) corre en GitHub Actions
(`.github/workflows/ci.yml`):

1. `test`: control de salida, tipos, pruebas unitarias y de punta a punta.
2. `image`: construye la imagen y la sube a GHCR como `ghcr.io/renzolenes/belrolls-web:latest` y
   `:sha-<commit corto>`.
3. `deploy`: llama al webhook de Coolify, que baja la imagen y la arranca. Al arrancar, la app
   aplica sola las migraciones de la base.

En un PR solo corren las pruebas: la imagen no se construye, para ahorrar minutos de GitHub. Si
algo falla en `main` (pruebas, imagen o aviso), no se publica nada y sigue la versión anterior. La versión nueva tarda unos 7 minutos.

### Configuración (una sola vez)

**GitHub**, en *Settings → Secrets and variables → Actions*:

- `COOLIFY_WEBHOOK_URL`: la URL de despliegue de la app (en Coolify, *Webhooks* de la app).
- `COOLIFY_TOKEN`: una llave de la API de Coolify que solo pueda desplegar.

Aparte, un token de GitHub (*classic*) con el permiso `read:packages`, solo para que el servidor
descargue la imagen. No se guarda en el repositorio.

**Servidor y Coolify:**

1. En el servidor, **con el mismo usuario con el que Coolify entra por SSH** (root, si no lo
   cambiaste): `docker login ghcr.io` con tu usuario de GitHub y ese token de solo lectura. Si
   inicias sesión con otro usuario, Coolify descarga sin credenciales y GHCR responde «denied».
2. Un recurso **Postgres** en Coolify, sin puerto público.
3. Una app desde **Docker Image**: `ghcr.io/renzolenes/belrolls-web:latest`, puerto `4321`.
4. Variables de la app:
   - `DATABASE_URL`: la dirección interna que da Coolify para ese Postgres.
   - `BETTER_AUTH_SECRET`: generado con `openssl rand -base64 32`; no se comparte.
   - `BETTER_AUTH_URL=https://belrolls.com`.
5. Dominios `https://belrolls.com` y `https://www.belrolls.com`, con redirección a la dirección
   sin `www`. El certificado HTTPS lo saca Coolify (Let's Encrypt).
6. **Salud (obligatorio):** en la app, *Healthcheck* → activarlo, tipo **comando** (`cmd`), con
   `node scripts/healthcheck.mjs`. Sin esto, Coolify da por buena cualquier versión nueva apenas
   arranca y apaga la anterior aunque la nueva esté rota: con una app de tipo Docker Image no lee
   el `HEALTHCHECK` de la imagen. El tipo comando existe desde las versiones de Coolify de fines de
   2025; si no aparece, actualiza Coolify. No uses el tipo HTTP: pide `curl` o `wget`, y la imagen
   no los trae.

   El comando pide `/api/health`, que solo confirma que la app responde y no toca la base: si la
   base se cae, la carta sigue en línea y solo falla el panel. Para revisar la base, abre
   `https://belrolls.com/api/health/db` (responde `ok` o `error`).

**IP real del cliente.** El límite de intentos de login usa `X-Real-IP`, que Traefik (el proxy de
Coolify) sobrescribe siempre con la IP real. Con la nube gris de Cloudflare no hay que cambiar
nada. Si algún día se activa la nube naranja: poner `AUTH_IP_HEADER=cf-connecting-ip`, aceptar
solo IP de Cloudflare en el servidor y cambiar SSL a «Full (strict)». Es un cambio aparte.

**Cloudflare** (DNS, nube gris, sin proxy):

- `A`: `belrolls.com` → IP del servidor.
- `CNAME`: `www` → `belrolls.com`.

### Lanzamiento (primera vez)

1. Desconectar el despliegue automático de Vercel, para que no intente construir el panel.
2. Unir el PR. GitHub prueba, construye, sube la imagen y avisa a Coolify.
3. Desde la terminal de la app en Coolify, sembrar el catálogo y crear el primer admin (pide la
   contraseña sin mostrarla):

   ```sh
   node_modules/.bin/tsx scripts/panel-seed.ts
   node_modules/.bin/tsx scripts/panel-create-admin.ts --email ana@belrolls.com --name "Ana"
   ```

4. Revisar:
   - `https://belrolls.com` abre y `www` redirige;
   - `/panel` pide login y entra;
   - `/api/health` y `/api/health/db` responden `ok`, y Coolify muestra la app como sana;
   - el límite de login no se puede engañar: Traefik no debe tener `forwardedHeaders.insecure`
     (en Coolify, *Servers → Proxy*), porque si no aceptaría un `X-Real-IP` falso del navegador;
   - Lighthouse en modo celular.
5. Search Console (ver [SEO fuera del código](#seo-fuera-del-código)).

### Volver a una versión anterior

En Coolify, cambia la etiqueta de la imagen de `latest` a la `sha-…` de la versión buena (están en
GitHub, en *Packages*) y vuelve a desplegar. Toma un minuto. Para seguir con despliegues
automáticos, regresa la etiqueta a `latest` cuando el arreglo esté en `main`. Las migraciones solo
agregan; si una versión cambia la base de forma incompatible, su PR lo avisa.

### Respaldos (pendiente)

Todavía no hay respaldos de la base. Recomendación: activar en Coolify los respaldos programados
del Postgres hacia un bucket S3 (Cloudflare R2), guardar 7 diarios y 4 semanales, y probar una
restauración una vez.

## SEO fuera del código

La web ya trae dirección oficial, `sitemap-index.xml`, `robots.txt` (cierra `/panel` y `/api`) y
la ficha de panadería para Google, armada desde `catalog.ts` y `store-settings.ts`. Lo que más
pesa, fuera del código:

- **Google Search Console:** agregar `belrolls.com` como propiedad de dominio, verificarla con el
  registro `TXT` que da Google en Cloudflare, y enviar `https://belrolls.com/sitemap-index.xml`.
- **Perfil de Empresa en Google** (Google Maps): lo crea la dueña, porque Google verifica al
  dueño. Es lo que más mueve las búsquedas locales; ahí van el logo y las fotos.
- **Instagram:** poner `belrolls.com` en la bio.

## Panel

El panel de ventas interno vive en `/panel` (POS, pedidos, reportes, productos y usuarios). A
diferencia de la web pública, corre en el servidor y usa Postgres. La especificación está en
`docs/superpowers/specs/2026-12-23-sales-panel-design.md`.

### Levantarlo en local

1. Postgres de desarrollo (Docker, puerto 5437 solo en `127.0.0.1`, con las bases `belrolls` y
   `belrolls_test`):

   ```sh
   pnpm db:up
   ```

2. Variables de entorno en la terminal (ver `.env.example`):

   ```sh
   export DATABASE_URL=postgres://belrolls:belrolls@127.0.0.1:5437/belrolls
   export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
   export BETTER_AUTH_URL=http://localhost:4321
   ```

3. Crear las tablas y sembrar el catálogo (los dos se pueden repetir sin problema):

   ```sh
   pnpm exec drizzle-kit migrate
   pnpm panel:seed
   ```

4. `pnpm dev` y entrar a <http://localhost:4321/panel>.

### Crear el primer admin

No hay registro abierto. El primer admin se crea desde la terminal, con las mismas variables:

```sh
pnpm panel:create-admin --email ana@belrolls.com --name "Ana"
```

Pide la contraseña dos veces sin mostrarla (mínimo 10 caracteres). Si el correo ya existe, no
hace nada. Desde ahí, el admin crea a los demás en **Usuarios** del panel.

### Pruebas del panel

`pnpm test:e2e` prepara sola la base `belrolls_test`: la borra, la migra, siembra el catálogo y crea
3 usuarios de prueba (`admin@belrolls.test`, `ventas@belrolls.test` y `logistica@belrolls.test`,
en `tests/e2e/fixtures/panel-users.ts`). Después compila y levanta el build con `astro preview`.
El script (`pnpm e2e:setup`) se niega a correr si el nombre de la base en `DATABASE_URL` no
termina en `_test`, así que nunca toca la de desarrollo. Antes hay que tener `pnpm db:up` corriendo.
Ojo: `pnpm test:e2e` necesita un `DATABASE_URL` de una base `*_test`; no lo corras en la misma
terminal donde exportaste `DATABASE_URL` apuntando a `belrolls` (abre otra o haz `unset DATABASE_URL`).

En GitHub Actions (`.github/workflows/ci.yml`) cada PR y cada push a `main` corren
`pnpm check:launch`, `pnpm check`, `pnpm test` y `pnpm test:e2e`; en `main`, además, construyen y
suben la imagen y despliegan (ver [Despliegue](#despliegue)).

## Para quien programa

```sh
pnpm install
pnpm dev            # http://localhost:4321
pnpm check          # tipos
pnpm test           # pruebas unitarias (Vitest)
pnpm test:e2e       # pruebas de punta a punta (Playwright, con el Chrome instalado)
pnpm build          # web pública en dist/client y servidor del panel en dist/server
pnpm check:launch   # control de salida
```

Ninguna prueba envía mensajes de WhatsApp: solo revisan el enlace. La especificación está en
`docs/superpowers/specs/2026-12-20-belrolls-web-design.md`.
