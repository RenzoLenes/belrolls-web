# Belrolls · web

La página donde tus clientes arman su rol o eligen un sabor de la casa y te mandan el pedido
por WhatsApp ya escrito. La web pública no usa base de datos: todo lo que cambia (precios,
sabores, días de entrega) vive en **dos archivos de texto**. Los editas, vuelves a publicar y
listo. El panel de ventas interno (`/panel`) sí usa Postgres; ver la sección [Panel](#panel).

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
  { ordersFrom: '2026-12-18', deliverFrom: '2026-12-21', deliverTo: '2026-12-31' },
],
```

- `ordersFrom`: desde qué día se aceptan pedidos.
- `deliverFrom` y `deliverTo`: primera y última entrega de la temporada.

Para abrir una temporada nueva, agrega otra línea igual dentro de los corchetes (separada por
coma). Fuera de toda temporada, la página se puede mirar y armar, pero en vez del botón de
WhatsApp dice cuándo vuelves a recibir pedidos (o «Pronto anunciaremos nuevas fechas» si no hay
ninguna futura).

Para **cerrar días sueltos** (un feriado, un día que no horneas), agrégalos a `closedDates`:

```ts
closedDates: ['2026-12-25', '2027-01-01'],
```

Otros ajustes del mismo archivo:

- `deliveryWeekdays: [1, 3, 5]`: días de entrega (0 = domingo, 1 = lunes … 6 = sábado).
- `leadHours: 24`: con cuántas horas de anticipación recibes pedidos.
- `freeShippingFrom: 3`: desde cuántos roles el envío es gratis.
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

Mientras el catálogo o los ajustes digan `isSample: true`, la página muestra el aviso «Precios de
muestra» y no se debe publicar. Para ver qué falta, en la carpeta del proyecto:

```sh
pnpm check:launch
```

Lista lo que todavía hay que confirmar (precios, sabores, fechas, fotos, textos) y termina con
error hasta que esté todo. Cuando confirmes los datos reales:

1. Pon `isSample: false` en `src/data/catalog.ts` y en `src/data/store-settings.ts` (el aviso
   desaparece solo).
2. Con el dominio elegido, agrega `site` en `astro.config.mjs`, por ejemplo
   `site: 'https://belrolls.pe',`. Sin él, la imagen al compartir por WhatsApp o Facebook no se ve.
3. Vuelve a correr `pnpm check:launch`: debe decir «Listo para publicar».

## Cómo se publica

Todavía no está publicada. La web pública y el panel salen del mismo proyecto:

- **Web pública:** `pnpm build` la deja en `dist/client` (páginas e imágenes listas para servir).
- **Panel (`/panel`):** corre en Node dentro de Docker, en el servidor de la dueña, junto con su
  Postgres. El mismo contenedor sirve también la web pública.

El despliegue se hace en ese servidor con Docker Compose (`docker-compose.yml`, que levanta la app
y la base). Antes de la primera vez, revisa el [Checklist de despliegue](#checklist-de-despliegue).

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
pnpm panel:create-admin --email ana@belrolls.pe --name "Ana"
```

Pide la contraseña dos veces sin mostrarla (mínimo 10 caracteres). Si el correo ya existe, no
hace nada. Desde ahí, el admin crea a los demás en **Usuarios** del panel.

### Checklist de despliegue

- El proxy reverso delante de la app debe **sobrescribir siempre `X-Real-IP` con el IP real del
  cliente** (nunca pasar el que manda el navegador): de ahí sale el límite de intentos de login.
  Detrás de Cloudflare, ese valor se arma desde `CF-Connecting-IP`.
- En `.env` del servidor (ver `.env.example`):
  - `BETTER_AUTH_URL` con la dirección pública en `https://`.
  - `BETTER_AUTH_SECRET`, generado con `openssl rand -base64 32`.
  - `POSTGRES_PASSWORD`, la misma que va dentro de `DATABASE_URL`.
- Primera vez: con los contenedores arriba (`docker compose up -d --build`; las tablas se crean
  solas al arrancar), sembrar el catálogo y crear el primer admin dentro del contenedor:

  ```sh
  docker compose exec -it app node_modules/.bin/tsx scripts/panel-seed.ts
  docker compose exec -it app node_modules/.bin/tsx scripts/panel-create-admin.ts --email ana@belrolls.pe --name "Ana"
  ```

### Pruebas del panel

`pnpm test:e2e` prepara sola la base `belrolls_test`: la borra, la migra, siembra el catálogo y crea
3 usuarios de prueba (`admin@belrolls.test`, `ventas@belrolls.test` y `logistica@belrolls.test`,
en `tests/e2e/fixtures/panel-users.ts`). Después compila y levanta el build con `astro preview`.
El script (`pnpm e2e:setup`) se niega a correr si el nombre de la base en `DATABASE_URL` no
termina en `_test`, así que nunca toca la de desarrollo. Antes hay que tener `pnpm db:up` corriendo.
Ojo: `pnpm test:e2e` necesita un `DATABASE_URL` de una base `*_test`; no lo corras en la misma
terminal donde exportaste `DATABASE_URL` apuntando a `belrolls` (abre otra o haz `unset DATABASE_URL`).

En GitHub Actions (`.github/workflows/ci.yml`) cada PR y cada push a `main` corren `pnpm check`,
`pnpm test`, `pnpm test:e2e` y `docker build .`. El despliegue al servidor es aparte.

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
