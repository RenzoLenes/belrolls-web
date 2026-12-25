# Despliegue en Coolify y SEO: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar el repositorio listo para publicar `https://belrolls.com` desde Coolify, con despliegue automático al unir a `main`, datos reales y SEO técnico.

**Architecture:**
- GitHub Actions prueba, construye la imagen, la sube a GHCR y llama al webhook de Coolify.
- La imagen trae un `HEALTHCHECK` contra `/api/health`.
- El SEO sale de funciones puras en `src/lib/seo.ts` que leen `catalog.ts` y `store-settings.ts`; las páginas solo las imprimen.

**Tech Stack:** Astro 7 (adaptador Node), `@astrojs/sitemap`, Vitest, Playwright, Docker, GitHub Actions, GHCR.

**Spec:** `docs/superpowers/specs/2026-12-24-coolify-deploy-design.md`

## Global Constraints

- **Dominio:** `site: 'https://belrolls.com'`. El canonical va siempre sin `www`.
- **Temporada:** `{ ordersFrom: '2026-12-18', deliverFrom: '2026-12-28', deliverTo: '2027-12-31' }`, con `closedDates: []`.
- **Otros ajustes:** WhatsApp `51933632662`, `deliveryWeekdays: [1, 3, 5]`, `freeShippingMin: 3500` y `leadHours: 24`, todos sin cambios.
- **Datos reales:** `isSample: false` en `src/data/catalog.ts` y en `src/data/store-settings.ts`.
- **Título:** `Belrolls · Roles de canela a pedido en Lima`.
- **Descripción:** `Cinnamon rolls grandes y recién horneados, con delivery en Lima. Arma el tuyo con relleno, cobertura y topping, o elige un sabor de la casa, y pídelo por WhatsApp.`
- **Imagen:** `ghcr.io/renzolenes/belrolls-web`, con las etiquetas `latest` y `sha-<commit corto>`.
- **Salud:** `/api/health` responde 200 `ok` o 503 `error`, con `cache-control: no-store`, sin sesión y con un límite de 2 s para la base.
- **Fin de temporada:** avisa cuando faltan menos de 60 días o si ya terminó; es un aviso, no un bloqueo.
- **Idiomas:** código, ramas y commits en inglés; comentarios, textos visibles y documentos en español.
- **Commits:** sin `Co-Authored-By` ni firma.
- **Formato:** no correr prettier sobre el repositorio, porque no tiene configuración. Se sigue el estilo de cada archivo: comillas simples y 2 espacios.
- **Sin `@types/node`:** los módulos de Node en pruebas se tipan a mano, como en `tests/unit/check-launch.test.ts`.
- **Rama `feat/sales-panel`:** commits locales, sin push. El push lo aprueba el dueño.

## Review Focus

1. **Un texto del catálogo con `</script>` dentro del JSON-LD:** no debe cerrar la etiqueta. Prueba en la Tarea 3.
2. **La base cuelga en vez de fallar:** `/api/health` responde 503 dentro del límite, no se queda esperando. Prueba en la Tarea 5.
3. **Sabores no disponibles:** no aparecen en el menú de Google ni cuentan para el rango de precios. Prueba en la Tarea 3.
4. **Varias temporadas, o ninguna:** el aviso de fin de venta mira la que termina más tarde, y avisa si no hay ninguna. Prueba en la Tarea 4.
5. **Pruebas atadas a las fechas reales:** si la dueña edita `store-settings.ts`, las pruebas de fechas no deben romperse. Tarea 1.

---

### Task 1: Datos reales y pruebas independientes de la temporada

**Files:**
- Modify: `src/data/store-settings.ts`, `src/data/catalog.ts:83`
- Modify: `tests/unit/delivery.test.ts`
- Create: `tests/e2e/store-data.ts`
- Modify: `tests/e2e/order.spec.ts`, `tests/e2e/full-order.spec.ts`, `tests/e2e/a11y.spec.ts`, `tests/e2e/home.spec.ts:92-97`

**Interfaces:**
- Produces:
  - `TEST_SEASON`, la temporada de prueba de siempre: `{ ordersFrom: '2026-12-18', deliverFrom: '2026-12-21', deliverTo: '2026-12-31' }`.
  - `withStoreData(page, mutate)`, movido de `order.spec.ts` a `tests/e2e/store-data.ts`. Antes de llamar a `mutate`, deja `settings.seasons = [TEST_SEASON]` y `settings.closedDates = []`. Por ser el único punto que reemplaza `#store-data`, cada prueba lo llama **una sola vez**.

- [ ] **Step 1: Desatar las pruebas unitarias de fechas.** En `tests/unit/delivery.test.ts`, reemplaza el uso de `storeSettings` por un `settings` local: `{ ...storeSettings, seasons: [TEST_SEASON], closedDates: [] }`, con la temporada escrita en el archivo. Las expectativas existentes no cambian.

- [ ] **Step 2: Agregar las pruebas de la temporada real** a `tests/unit/delivery.test.ts`, con `storeSettings` tal cual:

```ts
describe('temporada real', () => {
  it('el 24 de diciembre la primera entrega es el lunes 28', () => {
    expect(deliveryOptions(lima(2026, 12, 24, 10), storeSettings).dates[0]).toBe('2026-12-28');
  });
  it('el 5 de enero de 2027 sigue habiendo fechas', () => {
    expect(deliveryOptions(lima(2027, 1, 5, 10), storeSettings).dates.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 3: Comprobar que fallan.**
  Run: `pnpm test tests/unit/delivery.test.ts`
  Expected: FAIL en «temporada real». Las demás pruebas pasan.

- [ ] **Step 4: Cambiar los datos.**
  - En `src/data/store-settings.ts`: `isSample: false`, la temporada de las Global Constraints y `closedDates: []`. Borra el comentario «Ajustes de muestra».
  - En `src/data/catalog.ts`: `isSample: false`.

- [ ] **Step 5: Desatar las e2e.**
  - Crea `tests/e2e/store-data.ts` con `TEST_SEASON` y `withStoreData`.
  - En `order.spec.ts`, `full-order.spec.ts` y `a11y.spec.ts`, cada prueba que abre la portada pasa por `withStoreData`: con `mutate` vacío, o con el suyo en las pruebas de cocina cerrada.
  - Las expectativas de fechas no cambian.
  - En `home.spec.ts`, la prueba de la línea 92 pasa a llamarse `con datos reales no hay aviso «Precios de muestra»` y espera `toHaveCount(0)`.

- [ ] **Step 6: Correr todo.**
  Run: `pnpm db:up && pnpm test && pnpm test:e2e`
  Expected: PASS, salvo `tests/unit/check-launch.test.ts › pnpm check:launch`, que la Tarea 4 reescribe.

- [ ] **Step 7: Commit**

```bash
git add src/data tests
git commit -m "feat: switch to the real catalog and season, decouple date tests from store settings"
```

### Task 2: Dominio, canonical, sitemap y robots

**Files:**
- Modify: `astro.config.mjs`, `package.json` y `pnpm-lock.yaml` (por `pnpm add`), `src/layouts/Base.astro`
- Create: `src/lib/seo.ts`, `src/pages/robots.txt.ts`
- Test: `tests/unit/seo.test.ts`, `tests/e2e/home.spec.ts`

**Interfaces:**
- Produces, en `src/lib/seo.ts`:
  - `canonicalUrl(site: URL, pathname: string): string`
  - `robotsTxt(site: URL): string`

- [ ] **Step 1: Pruebas unitarias** en `tests/unit/seo.test.ts`:

```ts
const site = new URL('https://belrolls.com');
it('canonical de la portada', () => expect(canonicalUrl(site, '/')).toBe('https://belrolls.com/'));
it('robots cierra panel y api y apunta al sitemap', () => {
  expect(robotsTxt(site)).toBe(
    'User-agent: *\nDisallow: /panel\nDisallow: /api\nSitemap: https://belrolls.com/sitemap-index.xml\n',
  );
});
```

- [ ] **Step 2:** Run: `pnpm test tests/unit/seo.test.ts`. Expected: FAIL, el módulo no existe.

- [ ] **Step 3: Implementar.**
  - **`src/lib/seo.ts`:** las dos funciones, con `new URL(path, site).href`.
  - **Sitemap:** `pnpm add @astrojs/sitemap`. En `astro.config.mjs`:
    - `site: 'https://belrolls.com'`;
    - `integrations: [react(), sitemap({ filter: (page) => !new URL(page).pathname.startsWith('/panel') })]`.
  - **`src/pages/robots.txt.ts`:** es un `GET` prerenderizado (no declares `prerender = false`) que responde `robotsTxt(site!)` con `content-type: text/plain; charset=utf-8`.
  - **`Base.astro`:** `<link rel="canonical" href={canonicalUrl(Astro.site!, Astro.url.pathname)} />`. Con `site` siempre definido, `ogImage` puede usar `new URL('/og.jpg', Astro.site)` sin el caso relativo.

- [ ] **Step 4: Pruebas e2e** en `tests/e2e/home.spec.ts`:
  - `la portada declara su dirección oficial`: `link[rel=canonical]` con `href` `https://belrolls.com/`.
  - `robots.txt y sitemap`:
    - `GET /robots.txt` contiene `Disallow: /panel`;
    - `GET /sitemap-index.xml` responde 200;
    - `GET /sitemap-0.xml` contiene `<loc>https://belrolls.com/</loc>` y no contiene `/panel`.

- [ ] **Step 5:** Run: `pnpm check && pnpm test && pnpm test:e2e`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add astro.config.mjs package.json pnpm-lock.yaml src/lib/seo.ts src/pages/robots.txt.ts src/layouts/Base.astro tests
git commit -m "feat: add the belrolls.com site, canonical link, sitemap and robots.txt"
```

### Task 3: Ficha de panadería (JSON-LD) y título

**Files:**
- Modify: `src/lib/seo.ts`, `src/layouts/Base.astro`, `src/pages/index.astro`, `src/components/Footer.astro:19`
- Test: `tests/unit/seo.test.ts`, `tests/e2e/home.spec.ts`

**Interfaces:**
- Consumes: `Catalog` y `StoreSettings`, y `formatSolesShort` de donde lo importa `Hero.astro`.
- Produces:
  - `INSTAGRAM_URL = 'https://www.instagram.com/belrolls/'`;
  - `bakeryJsonLd({ catalog, settings, site }: { catalog: Catalog; settings: StoreSettings; site: URL }): Record<string, unknown>`;
  - `serializeJsonLd(data: unknown): string`, que hace `JSON.stringify` y cambia `<` por `\u003c`, igual que `serializeStoreData`.

- [ ] **Step 1: Pruebas** en `tests/unit/seo.test.ts`. Usa una copia de `catalog` en la que un sabor tiene `available: false` y otro tiene una descripción con `</script>`:
  - `@type` es `Bakery`, `telephone` es `+51933632662` y `sameAs` es `[INSTAGRAM_URL]`;
  - `areaServed` es `{ '@type': 'City', name: 'Lima' }`;
  - `image` es `https://belrolls.com/og.jpg`;
  - no tiene `address`, `openingHours` ni `logo`;
  - `hasMenu.hasMenuSection[0].hasMenuItem` trae primero «Arma tu rol», con `baseRollPrice`, y después un elemento por cada sabor con `available`;
  - cada elemento lleva `offers: { '@type': 'Offer', price: '<soles con 2 decimales>', priceCurrency: 'PEN' }`. Por ejemplo, 1600 se escribe `'16.00'`;
  - el sabor no disponible no aparece;
  - `priceRange` es `${formatSolesShort(min)}–${formatSolesShort(max)}` entre la base y los sabores disponibles;
  - `serializeJsonLd(bakeryJsonLd(...))` no contiene `</script>`, y `JSON.parse` lo devuelve igual.

- [ ] **Step 2:** Run: `pnpm test tests/unit/seo.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar.**
  - `bakeryJsonLd` y `serializeJsonLd` en `src/lib/seo.ts`.
  - **`Base.astro`:** recibe la prop opcional `jsonLd?: Record<string, unknown>` y, si viene, imprime `<script type="application/ld+json" set:html={serializeJsonLd(jsonLd)} />` en el `<head>`.
  - **`index.astro`:** pasa `jsonLd`, y el título y la descripción de las Global Constraints.
  - **`Footer.astro`:** usa `INSTAGRAM_URL`.
  - Sin `logo`: el logo crema de 998×196 no sirve sobre fondo blanco. El logo lo lleva el Perfil de Empresa en Google.

- [ ] **Step 4: Prueba e2e** en `home.spec.ts`, `la portada trae la ficha de panadería`: el `script[type="application/ld+json"]` se parsea y tiene `@type` `Bakery`. El `<title>` es el de las Global Constraints.

- [ ] **Step 5:** Run: `pnpm check && pnpm test && pnpm test:e2e`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "feat: add the bakery structured data and the new search title and description"
```

### Task 4: `check:launch` con aviso de fin de temporada

**Files:**
- Modify: `scripts/check-launch.mjs`, `tests/unit/check-launch.test.ts`, `.github/workflows/ci.yml` (job `test`)

**Interfaces:**
- Produces: `seasonWarning({ settings, today }: { settings: { seasons: { deliverTo: string }[] }, today: string }): string | null`, donde `today` va en formato `AAAA-MM-DD` de Lima.
  - Con 60 días o más hasta el último `deliverTo`, devuelve `null`.
  - Con 0 a 59 días: `La venta termina el ${d} de ${mes} de ${año}: agrega la temporada siguiente en src/data/store-settings.ts.`
  - Si ya pasó: `La venta terminó el ${d} de ${mes} de ${año}: agrega la temporada siguiente en src/data/store-settings.ts.`
  - Sin temporadas: `No hay ninguna temporada de venta: agrega una en src/data/store-settings.ts.`

- [ ] **Step 1: Pruebas.**
  - `launchBlockers` se queda como está; en `ready`, cambia `belrolls.pe` por `belrolls.com`.
  - Nuevas pruebas de `seasonWarning`, con una temporada que termina el `2027-12-31`:
    - `today: '2027-11-01'` (60 días) da `null`;
    - `'2027-11-02'` (59 días) da `'La venta termina el 31 de diciembre de 2027: agrega la temporada siguiente en src/data/store-settings.ts.'`;
    - `'2027-10-31'` (61 días) da `null`;
    - `'2028-01-01'` empieza por `'La venta terminó el 31 de diciembre de 2027'`;
    - con dos temporadas que terminan el `2027-01-31` y el `2027-12-31`, y `today: '2027-01-20'`, da `null`;
    - con `seasons: []`, da el mensaje de «No hay ninguna temporada».
  - La prueba de `pnpm check:launch` se reescribe como `con los datos reales termina bien`: status 0, la salida contiene `Listo para publicar` y no contiene `Datos que debe confirmar`.

- [ ] **Step 2:** Run: `pnpm test tests/unit/check-launch.test.ts`. Expected: FAIL en `seasonWarning`.

- [ ] **Step 3: Implementar.**
  - **Se quitan** `pendingData`, `pendingCopy` y sus líneas de salida.
  - **Mensaje con bloqueos:** «Todavía no se puede publicar.», la lista de bloqueos y la indicación final.
  - **En `main()`:** se calcula hoy en Lima, con `new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10)`.
  - **Si hay aviso:** cuando `process.env.GITHUB_ACTIONS === 'true'` se imprime `::warning::<aviso>`, y si no, `Aviso: <aviso>`. El aviso nunca cambia el código de salida.
  - **Los días** se cuentan con `Date.UTC` sobre las fechas de texto, sin la zona de la máquina.

- [ ] **Step 4: CI.** En `.github/workflows/ci.yml`, job `test`, agrega el paso `- name: Control de salida`, con `run: pnpm check:launch`, después de `pnpm install` y antes de `pnpm check`.

- [ ] **Step 5:** Run: `pnpm test tests/unit/check-launch.test.ts && pnpm check:launch`. Expected: PASS, e imprime `Listo para publicar`.

- [ ] **Step 6: Commit**

```bash
git add scripts/check-launch.mjs tests/unit/check-launch.test.ts .github/workflows/ci.yml
git commit -m "feat: warn before the sales season ends and run the launch check in CI"
```

### Task 5: `/api/health` e imagen con chequeo de salud

**Files:**
- Create: `src/server/health/health-route.ts`, `src/pages/api/health.ts`
- Modify: `Dockerfile`
- Test: `tests/unit/server/health-route.test.ts`

**Interfaces:**
- Consumes: `Db`, `getDb()` de `src/server/db/client.ts` y `createTestDb()` de `tests/helpers/test-db.ts`.
- Produces: `handleHealth({ db, timeoutMs = 2000 }: { db: Pick<Db, 'execute'>; timeoutMs?: number }): Promise<Response>`.

- [ ] **Step 1: Pruebas** en `tests/unit/server/health-route.test.ts`:
  - **Con la base de PGlite:** status 200, cuerpo `'ok'` y `cache-control` `'no-store'`.
  - **Con `{ execute: () => Promise.reject(new Error('caída')) }`:** status 503, cuerpo `'error'`.
  - **Con `{ execute: () => new Promise(() => {}) }` y `timeoutMs: 50`:** status 503 en menos de 1 s.
  - **Sin sesión:** `isPanelPath('/api/health')` e `isPanelApiPath('/api/health')` son `false` (se importan de donde los toma `src/middleware.ts`).

- [ ] **Step 2:** Run: `pnpm test tests/unit/server/health-route.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar.**
  - **`handleHealth`:** `db.execute(sql\`select 1\`)` compite con un temporizador en un `Promise.race`, y el temporizador se limpia al terminar. El cuerpo es `text/plain` y nunca incluye el error.
  - **La página** sigue el patrón de `src/pages/api/panel/export.ts`: `prerender = false` y `GET: APIRoute = () => handleHealth({ db: getDb() })`.
  - **Si falta `DATABASE_URL`,** `getDb()` lanza un error: la página lo atrapa y responde 503 `error`.

- [ ] **Step 4: Dockerfile.** En la etapa final, después de `EXPOSE 4321`:

```dockerfile
LABEL org.opencontainers.image.source="https://github.com/RenzoLenes/belrolls-web"
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4321/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
```

- [ ] **Step 5: Verificar la imagen.**
  1. Run: `pnpm test && docker build -t belrolls-web:health-check .`
  2. Run: `docker run -d --name belrolls-health-check -e DATABASE_URL=<la URL de la base de dev de .env.local, cambiando 127.0.0.1 por host.docker.internal> -e BETTER_AUTH_URL=http://localhost:4321 -e BETTER_AUTH_SECRET=<cualquier valor local de 32+ caracteres> belrolls-web:health-check`. No imprimas la URL ni el secreto.
  3. Espera hasta 90 s a que `docker inspect --format '{{.State.Health.Status}}' belrolls-health-check` diga `healthy`.
  4. Luego `docker rm -f belrolls-health-check`. Solo ese contenedor.

  Expected: `healthy`.

- [ ] **Step 6: Commit**

```bash
git add src/server/health src/pages/api/health.ts tests/unit/server/health-route.test.ts Dockerfile
git commit -m "feat: add the health endpoint and a container health check"
```

### Task 6: Workflow con imagen en GHCR y despliegue

**Files:**
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: los secretos `COOLIFY_WEBHOOK_URL` y `COOLIFY_TOKEN`, que configura el dueño. El paso de control de salida de la Tarea 4 se queda.

- [ ] **Step 1: Cabecera y concurrencia.**
  - Comentario: `# Pruebas en cada PR; en main, además, imagen en GHCR y despliegue en Coolify.`
  - `concurrency`: `group: ci-${{ github.ref }}` y `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`.

- [ ] **Step 2: Job `image`.**
  - **Dependencia y permisos:** `needs: test`; `permissions: { contents: read, packages: write }`.
  - **Pasos:** checkout, `docker/setup-buildx-action` y `docker/metadata-action` con:
    - `images: ghcr.io/renzolenes/belrolls-web`;
    - `tags: type=raw,value=latest` y `type=sha,prefix=sha-`.
  - **Login:** `docker/login-action` contra `ghcr.io` con `github.actor` y `secrets.GITHUB_TOKEN`, solo en `main` (`if: github.event_name == 'push'`).
  - **`docker/build-push-action`:**
    - `push: ${{ github.event_name == 'push' }}`;
    - las etiquetas y los labels que da `metadata-action`;
    - `cache-from: type=gha` y `cache-to: type=gha,mode=max`.
  - **Acciones `docker/*` fijadas a un SHA de commit,** con un comentario `# vX.Y.Z`. Saca el SHA de la última versión estable con `gh api repos/docker/<acción>/releases/latest` y `gh api repos/docker/<acción>/git/ref/tags/<tag>`. Si la etiqueta es anotada, sigue hasta el commit.

- [ ] **Step 3: Job `deploy`.**
  - `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`, `needs: image` y `timeout-minutes: 5`.
  - `concurrency: { group: deploy-production, cancel-in-progress: false }`.
  - Un paso con `env` que lleva `COOLIFY_WEBHOOK_URL` y `COOLIFY_TOKEN` desde los secretos.
  - El paso corta con un mensaje claro si falta alguno: `Faltan los secretos de Coolify: revisa la sección Despliegue del README.`
  - Luego: `curl --fail-with-body --silent --show-error --max-time 60 -H "Authorization: Bearer $COOLIFY_TOKEN" "$COOLIFY_WEBHOOK_URL"`.

- [ ] **Step 4: Verificar.**
  - Run: `ruby -ryaml -e 'YAML.load_file(".github/workflows/ci.yml")' && grep -n "uses: docker/" .github/workflows/ci.yml`
  - Expected: sin error, y cada `uses: docker/...@` va seguido de 40 caracteres hexadecimales.
  - La prueba real llega cuando el dueño aprueba el push: en el PR corren `test` e `image`, sin push ni `deploy`.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: build and push the image to GHCR and deploy to Coolify from main"
```

### Task 7: README y archivos de entorno

**Files:**
- Modify: `README.md` (las secciones «Antes de publicar», «Cómo se publica» y «Checklist de despliegue», más una nueva sección), `.env.example`, `docker-compose.yml` (comentario de cabecera)

- [ ] **Step 1: «Antes de publicar».** El ejemplo pasa a `belrolls.com`. Se explica el aviso de fin de temporada y que la lista de datos por confirmar ya no existe.

- [ ] **Step 2: «Cómo se publica»** se reemplaza por una sección `## Despliegue` con la guía de la spec, secciones 5.1 a 5.4:
  - secretos y token;
  - servidor y Coolify, con la nota sobre la revisión de salud;
  - Cloudflare en nube gris;
  - orden del lanzamiento, con los comandos `node_modules/.bin/tsx scripts/panel-seed.ts` y `node_modules/.bin/tsx scripts/panel-create-admin.ts --email … --name …` desde la terminal de Coolify.

  Además, dos subsecciones:
  - **«Volver a una versión anterior»:** etiqueta `sha-…` en Coolify y volver a desplegar.
  - **«Respaldos (pendiente)»:** el texto de la spec, sección 9.

  El «Checklist de despliegue» desaparece. Su nota sobre `X-Real-IP` pasa a «Despliegue», con la variante `AUTH_IP_HEADER=cf-connecting-ip` para la nube naranja.

- [ ] **Step 3: Nueva sección `## SEO fuera del código`:**
  - Search Console: `TXT` en Cloudflare y enviar `https://belrolls.com/sitemap-index.xml`;
  - Perfil de Empresa en Google, que lo crea la dueña;
  - el link en la bio de Instagram.

- [ ] **Step 4: Archivos de entorno.**
  - **`.env.example`:** un comentario sobre `BETTER_AUTH_URL` que dice que en producción va `https://belrolls.com`.
  - **`docker-compose.yml`:** un comentario de cabecera que dice que solo sirve para probar la imagen en local, y que producción corre en Coolify.

- [ ] **Step 5: Verificar.**
  - Run: `grep -n "belrolls.pe" README.md .env.example; grep -n "Checklist de despliegue" README.md`
  - Expected: sin resultados.

- [ ] **Step 6: Commit**

```bash
git add README.md .env.example docker-compose.yml
git commit -m "docs: add the Coolify deploy guide and the off-code SEO steps"
```
