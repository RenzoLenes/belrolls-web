# Panel de ventas Belrolls — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar al repo de la web un panel interno (`/panel`) con roles admin, ventas y logística: un POS para registrar pedidos, la gestión del pago y la entrega, y reportes con exportación a Excel.

**Architecture:** Astro pasa a correr como servidor de Node (`@astrojs/node`, standalone). La web pública sigue prerenderizada; las páginas del panel salen del servidor. El panel tiene 4 capas:
1. **Pantallas:** islas de React con stores de Zustand y cambios optimistas.
2. **Entrada:** middleware y acciones de Astro con Zod.
3. **Negocio:** TypeScript puro en `src/domain/` y servicios en `src/server/`.
4. **Datos:** Drizzle sobre Postgres.

El inicio de sesión lo da Better Auth con su plugin `admin`. Todo corre en Docker.

**Tech Stack:** Astro 7.5.2, @astrojs/node 11.2.2, @astrojs/react 7.1.11, React 19.3.1, Zustand 5.1.1, Drizzle ORM 0.45.4 + drizzle-kit 0.31.11, postgres (postgres.js) 4.3.0, Better Auth 1.7.31, ExcelJS 4.4.0, lucide-react 1.96.0, tsx. Pruebas: Vitest 5.1.2, @electric-sql/pglite 0.6.4, @testing-library/react 16.3.3 + jsdom 31.3.0, Playwright 1.66.1.

**Spec:**
- `docs/superpowers/specs/2026-12-23-sales-panel-design.md` (el panel).
- `docs/superpowers/specs/2026-12-23-panel-design-system.md` (el design system).
- Además, las reglas del repo en `CLAUDE.md`.

## Global Constraints

**Datos**
- Montos en céntimos, enteros. En pantalla y en Excel se muestran como `S/ 1,234.50`.
- Fechas en UTC en la base de datos. «Hoy», «el mismo día» y los días de los reportes se cuentan en `America/Lima` (UTC−5, sin horario de verano).
- Valores permitidos:
  - Roles: `admin` | `sales` | `logistics`.
  - Método de pago: `yape` | `plin` | `rappi` | `cash` | `transfer`.
  - Pago: `pending` | `paid`.
  - Entrega: `pending` | `on_the_way` | `delivered`.
  - Tipo de producto: `flavor` | `custom_roll` | `box`.
  - Tipo de opción: `filling` | `cover` | `topping`.
- Teléfono guardado como `+51` + 9 dígitos. DNI opcional, de 8 dígitos exactos.
- Rol armado: como máximo 1 topping. La suma de sabores de una caja debe dar su tamaño.
- Un pedido está **cerrado** cuando está pagado, entregado y no anulado. **Nada se borra**: anular deja motivo, quién y cuándo.

**Seguridad**
- Sin registro abierto (`disableSignUp`). Contraseñas de 10 caracteres como mínimo.
- La sesión vence a los 7 días sin uso. Un usuario desactivado pierde sus sesiones al momento.
- `security.checkOrigin` de Astro queda activo, que es su valor por defecto.
- Postgres sin puerto publicado en `docker-compose.yml`. Secretos solo en variables de entorno: `DATABASE_URL`, `BETTER_AUTH_SECRET` y `BETTER_AUTH_URL`.

**Reglas del repo**
- Nunca el texto «Cargando...» ni «…» como estado de carga. Las vistas que esperan datos muestran un esqueleto; los botones que envían muestran un spinner (`CLAUDE.md`).
- El estado interactivo del panel vive en stores de Zustand con cambio optimista: la pantalla cambia primero, y si el servidor rechaza vuelve al estado anterior y sale un aviso con el motivo.
- Las pantallas del panel usan solo los componentes de `src/components/panel/ui/` y las variables `--p-*` de `src/styles/panel.css`, sin colores propios.
- Código, archivos, ramas y commits en inglés. Textos visibles, comentarios y documentos en español.
- Commits sin `Co-Authored-By` ni firma de Claude.

**Compatibilidad**
- La web pública sigue prerenderizada (`dist/client/index.html` existe tras `pnpm build`) y sus pruebas actuales (unitarias y e2e) siguen pasando.
- Versiones fijadas exactas (sin `^`) para las dependencias nuevas de la lista de Tech Stack.

**Ruling de este plan**
- Las reglas puras (precios, permisos, fechas de Lima, teléfono) van en `src/domain/` y no en `src/server/`. El spec las ubica en la capa 3, pero el store del POS las necesita en el navegador para mostrar totales al instante. `src/domain/` no importa nada de Astro, ni del servidor, ni de la base de datos.

## Review Focus

1. **Logística corrige un «entregado» del mismo día.** Su lista incluye los pedidos que se entregaron hoy (hora de Lima). Si no, desaparecen al marcarlos y no puede corregirlos (Task 6).
2. **Pedido anulado.** Marcar pago, cambiar entrega o editar un pedido anulado se rechaza con `CONFLICT` y un mensaje claro, para todos los roles (Task 6).
3. **El admin no puede dejarse sin admin.** No puede desactivarse a sí mismo ni quitarse el rol `admin`, y nunca puede quedar 0 admins activos (Task 8).
4. **Teléfonos escritos de cualquier forma.** `933 632 662`, `+51 933632662`, `51933632662` y `933-632-662` dan todos `+51933632662`. 8 dígitos, letras o 10 dígitos se rechazan (Task 2).
5. **Doble toque en «Marcar pagado».** Pedir el mismo estado que ya tiene no crea otro evento ni falla. El store no manda una segunda llamada mientras la primera está en curso (Tasks 6 y 11).

Además, el script que prepara la base de las e2e se niega a correr si el nombre de la base no termina en `_test` (Task 15).

---

## File Structure

```
docker-compose.yml               app + db (producción)
docker-compose.dev.yml           db local para desarrollo y e2e (127.0.0.1:5436)
Dockerfile                       imagen de la app
.env.example                     variables necesarias, sin valores reales
drizzle.config.ts                drizzle-kit
drizzle/                         migraciones generadas
scripts/start.mjs                migra y arranca dist/server/entry.mjs (producción)
scripts/panel-seed.ts            carga productos y opciones desde src/data/catalog.ts
scripts/panel-create-admin.ts    crea el primer admin (pide la contraseña por stdin)
scripts/panel-e2e-setup.ts       limpia la base *_test, migra, siembra catálogo y usuarios de prueba
.github/workflows/ci.yml         pruebas + build de la imagen en cada PR

src/domain/                      reglas puras, usadas por servidor y navegador
  types.ts  money.ts  phone.ts  time.ts  permissions.ts  pricing.ts
src/server/
  errors.ts                      DomainError
  db/schema.ts  db/client.ts     Drizzle (tablas propias + Better Auth)
  catalog/seed.ts  catalog/service.ts
  customers/repo.ts
  orders/repo.ts  orders/service.ts
  reports/service.ts  reports/export.ts
  auth/auth.ts  auth/route-guard.ts
  users/service.ts
src/middleware.ts
src/actions/index.ts  src/actions/schemas.ts
src/pages/api/auth/[...all].ts
src/pages/api/panel/export.ts
src/pages/panel/                 login, index, pos, pedidos/index, pedidos/[number], reportes, productos, usuarios
src/layouts/PanelLayout.astro
src/styles/panel.css
src/components/panel/ui/         Button, Field, Tabs, ProductTile, Chip, StatusBadge, Dialog, Toast, Skeleton, Spinner, StatCard
src/components/panel/stores/     pos-store.ts, orders-store.ts, toast-store.ts
src/components/panel/api.ts      llamadas a las acciones desde el navegador
src/components/panel/            pantallas (PosScreen, OrdersScreen, ...)

tests/helpers/test-db.ts         PGlite + migraciones + actores de prueba
tests/unit/domain/*.test.ts
tests/unit/server/*.test.ts
tests/unit/panel/*.test.ts(x)
tests/e2e/panel-*.spec.ts  tests/e2e/fixtures/panel-users.ts
```

---

### Task 1: Servidor, dependencias y Docker

**Files:**
- Modify: `package.json`, `astro.config.mjs`, `vitest.config.ts`, `.gitignore`
- Create: `Dockerfile`, `docker-compose.yml`, `docker-compose.dev.yml`, `.env.example`, `.dockerignore`, `scripts/start.mjs`

**Interfaces:**
- Produces: el servidor de Node en `dist/server/entry.mjs`; el script `pnpm db:up` (levanta `docker-compose.dev.yml`); el patrón de Vitest `tests/unit/**/*.test.{ts,tsx}`.

- [ ] **Step 1: Instalar las dependencias con versiones exactas**

```bash
pnpm add -E @astrojs/node@11.2.2 @astrojs/react@7.1.11 react@19.3.1 react-dom@19.3.1 zustand@5.1.1 drizzle-orm@0.45.4 postgres@4.3.0 better-auth@1.7.31 exceljs@4.4.0 lucide-react@1.96.0 tsx
pnpm add -D -E drizzle-kit@0.31.11 @electric-sql/pglite@0.6.4 @testing-library/react@16.3.3 jsdom@31.3.0 @types/react @types/react-dom
```

`@astrojs/react` pide `oxc-transform-react >=0.145.0 <0.157.0` como peer: si pnpm avisa, se instala explícita dentro de ese rango. `tsx` va en `dependencies` porque los scripts `panel:*` también corren dentro del contenedor.

- [ ] **Step 2: Configurar Astro**

En `astro.config.mjs`:
- `adapter: node({ mode: 'standalone' })`.
- `integrations: [react()]`.
- `output: 'static'` se queda: cada página del panel declara `export const prerender = false`.
- No tocar `security`.

En `vitest.config.ts`:
- `include: ['tests/unit/**/*.test.{ts,tsx}']`.

En `package.json`, scripts:
- `"db:up": "docker compose -f docker-compose.dev.yml up -d --wait"`
- `"db:generate": "drizzle-kit generate"`
- `"panel:seed": "tsx scripts/panel-seed.ts"`
- `"panel:create-admin": "tsx scripts/panel-create-admin.ts"`
- `"e2e:setup": "tsx scripts/panel-e2e-setup.ts"`
- `"start": "node scripts/start.mjs"`

- [ ] **Step 3: Docker**

- **`docker-compose.dev.yml`:** servicio `db` con `postgres:18-alpine` (si el tag no existe, usar el mayor disponible), usuario, contraseña y base `belrolls`. Puerto `127.0.0.1:5436:5432`, healthcheck con `pg_isready` y volumen `pgdata-dev`. Además, un script de init (`docker/initdb/create-test-db.sql`) que crea la base `belrolls_test`.
- **`docker-compose.yml`:**
  - `db` igual que en desarrollo, pero **sin `ports`** y con volumen `pgdata`.
  - `app`: `build: .`, `env_file: .env`, `depends_on: db (service_healthy)`, puerto `127.0.0.1:4321:4321` y `restart: unless-stopped`.
- **`Dockerfile`:** multi-stage sobre `node:24-bookworm-slim` con pnpm 10.33.4 vía corepack.
  - Etapa de build: `pnpm install --frozen-lockfile` y `pnpm build`.
  - Etapa final: copia `node_modules` (`pnpm prune --prod`), `dist/`, `drizzle/`, `scripts/` y `src/` (los scripts `panel:*` importan desde `src/`).
  - `ENV HOST=0.0.0.0 PORT=4321` y `CMD ["node","scripts/start.mjs"]`.
- **`scripts/start.mjs`:** aplica `drizzle/` con `migrate` de `drizzle-orm/postgres-js/migrator` y luego `import('../dist/server/entry.mjs')`.
- **`.env.example`:** `DATABASE_URL`, `BETTER_AUTH_SECRET` (con el comentario `openssl rand -base64 32`) y `BETTER_AUTH_URL`.

- [ ] **Step 4: Verificar que la web pública no cambió**

Run: `pnpm build && test -f dist/client/index.html && pnpm test && pnpm check`
Expected: build OK, `index.html` prerenderizado, 89/89 pruebas unitarias y `astro check` con 0 errores.

- [ ] **Step 5: Verificar la imagen**

Run: `docker build -t belrolls-web:dev .`
Expected: la imagen se construye.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "build: run Astro as a Node server with Postgres in Docker"
```

---

### Task 2: Reglas puras del dominio

**Files:**
- Create: `src/domain/types.ts`, `src/domain/money.ts`, `src/domain/phone.ts`, `src/domain/time.ts`, `src/domain/permissions.ts`, `src/domain/pricing.ts`
- Test: `tests/unit/domain/money.test.ts`, `phone.test.ts`, `time.test.ts`, `permissions.test.ts`, `pricing.test.ts`

**Interfaces:**
- Produces, en `types.ts`:
  ```ts
  export type Role = 'admin' | 'sales' | 'logistics';
  export type PaymentMethod = 'yape' | 'plin' | 'rappi' | 'cash' | 'transfer';
  export type PaymentStatus = 'pending' | 'paid';
  export type DeliveryStatus = 'pending' | 'on_the_way' | 'delivered';
  export type ProductKind = 'flavor' | 'custom_roll' | 'box';
  export type OptionKind = 'filling' | 'cover' | 'topping';
  export interface Actor { id: string; name: string; role: Role }
  export interface PanelProduct { id: string; name: string; kind: ProductKind; price: number; boxSize: number | null; image: string | null; visible: boolean; sort: number }
  export interface PanelOption { kind: OptionKind; id: string; name: string; price: number; visible: boolean; sort: number }
  export interface PanelCatalog { products: PanelProduct[]; options: PanelOption[]; maxToppings: number }
  export type LineInput =
    | { kind: 'flavor'; productId: string; qty: number; unitPrice?: number }
    | { kind: 'custom_roll'; productId: string; qty: number; unitPrice?: number; fillingId: string; coverId: string; toppingIds: string[] }
    | { kind: 'box'; productId: string; qty: number; unitPrice?: number; flavors: { productId: string; qty: number }[] };
  export interface OrderState { payment: PaymentStatus; delivery: DeliveryStatus; deliveredAt: Date | null; voidedAt: Date | null; createdBy: string }
  export type Action = 'order.create' | 'order.view' | 'order.edit' | 'order.pay' | 'order.deliver' | 'order.revertDelivered' | 'order.void' | 'reports.view' | 'catalog.manage' | 'users.manage';
  ```
- `money.ts`: `formatMoney(cents: number): string` → `'S/ 1,234.50'`.
- `phone.ts`: `normalizePhone(input: string): string | null`, `isValidDni(input: string): boolean`.
- `time.ts`:
  - `limaDay(d: Date): string` → `'YYYY-MM-DD'`.
  - `limaDayStart(day: string): Date` → el instante UTC en que empieza ese día en Lima.
  - `limaRange(from: string, to: string): { start: Date; end: Date }`, con `end` exclusivo (inicio del día siguiente a `to`).
- `permissions.ts`:
  - `can(actor: Actor, action: Action, order?: OrderState, now?: Date): boolean`.
  - `isClosed(o: OrderState): boolean`.
  - `nextDelivery(s: DeliveryStatus): DeliveryStatus | null`.
- `pricing.ts`:
  - `lineListUnitPrice(line: LineInput, catalog: PanelCatalog): number`.
  - `validateLine(line: LineInput, catalog: PanelCatalog): string | null`: devuelve el mensaje de error en español, o null si la línea es válida.
  - `orderTotal(lines: { qty: number; unitPrice: number }[]): number`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// money.test.ts
expect(formatMoney(123450)).toBe('S/ 1,234.50');
expect(formatMoney(1600)).toBe('S/ 16.00');
expect(formatMoney(0)).toBe('S/ 0.00');

// phone.test.ts (Review Focus 4)
for (const s of ['933 632 662', '+51 933632662', '51933632662', '933-632-662', '(933) 632662'])
  expect(normalizePhone(s)).toBe('+51933632662');
for (const s of ['93363266', '9336326621', 'abc', '', '+52 933632662'])
  expect(normalizePhone(s)).toBeNull();
expect(isValidDni('45123789')).toBe(true);
expect(isValidDni('4512378')).toBe(false);
expect(isValidDni('4512378a')).toBe(false);

// time.test.ts
expect(limaDay(new Date('2026-12-24T04:59:00Z'))).toBe('2026-12-23');
expect(limaDay(new Date('2026-12-24T05:00:00Z'))).toBe('2026-12-24');
expect(limaRange('2026-12-01', '2026-12-31')).toEqual({ start: new Date('2026-12-01T05:00:00Z'), end: new Date('2027-01-01T05:00:00Z') });

// permissions.test.ts — la tabla completa del spec §3, una prueba por fila y rol
const admin = { id: 'a', name: 'A', role: 'admin' } as const;
const sales = { id: 's', name: 'S', role: 'sales' } as const;
const logi  = { id: 'l', name: 'L', role: 'logistics' } as const;
const open = { payment: 'pending', delivery: 'pending', deliveredAt: null, voidedAt: null, createdBy: 's' } as const;
const deliveredAt = new Date('2026-12-24T04:50:00Z'); // 23:50 del 23 en Lima
const delivered = { ...open, delivery: 'delivered', deliveredAt } as const;
expect(can(logi, 'order.create')).toBe(false);
expect(can(logi, 'order.pay', open)).toBe(false);
expect(can(logi, 'order.deliver', open)).toBe(true);
expect(can(sales, 'order.edit', open)).toBe(true);
expect(can(sales, 'order.edit', delivered)).toBe(false);
expect(can(admin, 'order.edit', delivered)).toBe(true);
expect(can(sales, 'order.revertDelivered', delivered, new Date('2026-12-24T04:55:00Z'))).toBe(true);  // 23:55 mismo día
expect(can(sales, 'order.revertDelivered', delivered, new Date('2026-12-24T05:10:00Z'))).toBe(false); // 00:10 día siguiente
expect(can(logi, 'order.revertDelivered', delivered, new Date('2026-12-24T05:10:00Z'))).toBe(false);
expect(can(admin, 'order.revertDelivered', delivered, new Date('2027-02-01T00:00:00Z'))).toBe(true);
expect(can(sales, 'reports.view')).toBe(false);
expect(can(sales, 'catalog.manage')).toBe(false);
expect(can(sales, 'users.manage')).toBe(false);
expect(can(admin, 'users.manage')).toBe(true);
expect(can(logi, 'order.void', open)).toBe(false);
expect(isClosed({ ...delivered, payment: 'paid' })).toBe(true);
expect(isClosed({ ...delivered, payment: 'paid', voidedAt: new Date() })).toBe(false);
expect(nextDelivery('pending')).toBe('on_the_way');
expect(nextDelivery('delivered')).toBeNull();

// pricing.test.ts — catálogo de prueba: rol armado base 1600, relleno nutella +250, cobertura nutella +250, topping fresas 0; caja-24 de 6500 y tamaño 24
expect(lineListUnitPrice({ kind: 'custom_roll', productId: 'rol-armado', qty: 1, fillingId: 'nutella', coverId: 'nutella', toppingIds: ['fresas'] }, cat)).toBe(2100);
expect(validateLine({ kind: 'custom_roll', productId: 'rol-armado', qty: 1, fillingId: 'canela', coverId: 'manjar', toppingIds: ['fresas', 'pecanas'] }, cat)).toBe('Máximo 1 topping');
expect(validateLine({ kind: 'box', productId: 'caja-24', qty: 1, flavors: [{ productId: 'clasico', qty: 16 }] }, cat)).toBe('La caja lleva 24 roles y elegiste 16');
expect(validateLine({ kind: 'flavor', productId: 'clasico', qty: 0 }, cat)).toBe('La cantidad debe ser al menos 1');
expect(validateLine({ kind: 'flavor', productId: 'clasico', qty: 1, unitPrice: -1 }, cat)).toBe('El precio no puede ser negativo');
expect(validateLine({ kind: 'flavor', productId: 'no-existe', qty: 1 }, cat)).toBe('Producto desconocido');
expect(orderTotal([{ qty: 2, unitPrice: 1600 }, { qty: 1, unitPrice: 1850 }])).toBe(5050);
```

Un producto u opción oculto (`visible: false`) también es `'Producto desconocido'` / `'Opción desconocida'` en `validateLine`. Los pedidos viejos no pasan por esta validación.

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/domain`
Expected: FAIL (módulos inexistentes).

- [ ] **Step 3: Implementar los seis módulos con las firmas de arriba**

- `can`: la tabla del spec §3.
  - «Ver pedidos» es `order.view`, y logística solo ve los no anulados.
  - Para `order.revertDelivered`, ventas y logística necesitan `limaDay(order.deliveredAt) === limaDay(now)`.
- `limaDay`: usa `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' })`.

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/domain`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain tests/unit/domain && git commit -m "feat: add panel domain rules for money, phone, Lima time, permissions and pricing"
```

---

### Task 3: Esquema de base de datos y base de prueba

**Files:**
- Create: `src/server/db/schema.ts`, `src/server/db/client.ts`, `drizzle.config.ts`, `drizzle/` (generado), `tests/helpers/test-db.ts`
- Test: `tests/unit/server/schema.test.ts`

**Interfaces:**
- Produces:
  - `src/server/db/client.ts`:
    - `export type Db`: el tipo de una base de Drizzle Postgres con `typeof schema`, válido para postgres.js y PGlite. Se usa `PgDatabase<any, typeof schema>`.
    - `getDb(): Db`: crea la conexión con `DATABASE_URL` en el primer uso. La web pública nunca la llama.
  - `tests/helpers/test-db.ts`:
    - `createTestDb(): Promise<{ db: Db; close(): Promise<void> }>`: PGlite en memoria con `drizzle/` aplicado.
    - `insertUser(db: Db, role: Role, name?: string): Promise<Actor>`: inserta una fila en `user`, para las llaves foráneas.
- Tablas, con columnas en snake_case:
  - **Better Auth** (`user`, `session`, `account`, `verification`): generadas con `pnpm dlx @better-auth/cli@1.7.31 generate`, con el plugin `admin` activo para que `user` tenga `role`, `banned`, `banReason` y `banExpires`. Para generarlas sirve una configuración mínima temporal en `src/server/auth/auth.ts`, que el Task 8 completa.
  - **`customers`:** `id uuid pk`, `name`, `phone` (único), `dni` (nulo), `address`, `note` (nulo), `created_by → user.id`, `created_at`, `updated_at`.
  - **`products`:** `id text pk`, `name`, `kind`, `price int`, `box_size int` (nulo), `image` (nulo), `visible bool`, `sort int`.
  - **`builder_options`:** `kind`, `id`, `name`, `price int`, `visible`, `sort`, con llave primaria `(kind, id)`.
  - **`orders`:** `id uuid pk`, `number int generated always as identity` (único), `created_at timestamptz`, `delivery_date date`, `customer_id → customers`, `delivery_address`, `comment` (nulo), `payment_method`, `payment_status` (por defecto `'pending'`), `delivery_status` (por defecto `'pending'`), `delivered_at` (nulo), `voided_at` (nulo), `void_reason` (nulo), `voided_by` (nulo), `created_by → user`, `total int`.
  - **`order_items`:** `id uuid pk`, `order_id → orders`, `product_id → products`, `product_name`, `kind`, `qty int`, `list_unit_price int`, `unit_price int`, `sort int`.
  - **`order_item_options`:** `item_id → order_items`, `kind`, `option_id`, `name`, `price int`.
  - **`order_item_flavors`:** `item_id → order_items`, `product_id → products`, `name`, `qty int`.
  - **`order_events`:** `id uuid pk`, `order_id → orders`, `actor_id → user`, `at timestamptz`, `type` (`created` | `edited` | `payment` | `delivery` | `voided`), `before jsonb` (nulo), `after jsonb`.
  - Checks en la base: `qty > 0`, precios `>= 0`, y los enums como `check (col in (...))`.

- [ ] **Step 1: Escribir la prueba que falla**

```ts
const { db, close } = await createTestDb();
const seller = await insertUser(db, 'sales');
// insertar 2 clientes con el mismo teléfono → el segundo lanza error de unicidad
// insertar 2 pedidos → number 1 y 2
// insertar order_items con qty 0 → lanza (check)
// insertar orders con payment_method 'bitcoin' → lanza (check)
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `pnpm vitest run tests/unit/server/schema.test.ts`
Expected: FAIL.

- [ ] **Step 3: Escribir `schema.ts`, `client.ts` y `drizzle.config.ts`, y generar la migración**

Run: `pnpm db:generate`
Expected: aparece `drizzle/0000_*.sql`.

- [ ] **Step 4: Correr la prueba**

Run: `pnpm vitest run tests/unit/server/schema.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/db drizzle drizzle.config.ts tests/helpers tests/unit/server/schema.test.ts src/server/auth && git commit -m "feat: add the panel database schema and an in-memory test database"
```

---

### Task 4: Catálogo del panel y carga inicial

**Files:**
- Create: `src/server/catalog/seed.ts`, `src/server/catalog/service.ts`, `src/server/errors.ts`, `scripts/panel-seed.ts`
- Test: `tests/unit/server/catalog.test.ts`

**Interfaces:**
- Consumes: `Db`, `createTestDb`, `insertUser` (Task 3); `can` y los tipos (Task 2).
- Produces:
  - `src/server/errors.ts`: `class DomainError extends Error { code: 'FORBIDDEN' | 'NOT_FOUND' | 'INVALID' | 'CONFLICT' }`.
  - `seedCatalog(db: Db, catalog: Catalog): Promise<{ inserted: number }>`.
  - `getPanelCatalog(db: Db, opts?: { includeHidden?: boolean }): Promise<PanelCatalog>`.
  - `saveProduct(db: Db, actor: Actor, input: { id?: string; name: string; kind: ProductKind; price: number; boxSize?: number | null }): Promise<PanelProduct>`: sin `id`, crea uno con el slug del nombre (si ya existe, agrega un sufijo).
  - `setProductVisible(db, actor, id: string, visible: boolean): Promise<void>`.
  - `saveOption(db, actor, input: { kind: OptionKind; id?: string; name: string; price: number }): Promise<PanelOption>`.
  - `setOptionVisible(db, actor, kind: OptionKind, id: string, visible: boolean): Promise<void>`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
await seedCatalog(db, catalog); // el de src/data/catalog.ts
const c = await getPanelCatalog(db);
expect(c.products.filter(p => p.kind === 'flavor').map(p => p.id)).toEqual(catalog.flavors.map(f => f.id));
expect(c.products.find(p => p.id === 'nutella')!.price).toBe(2100);
expect(c.products.find(p => p.id === 'rol-armado')).toMatchObject({ kind: 'custom_roll', price: catalog.baseRollPrice });
expect(c.products.find(p => p.id === 'caja-24-mini')).toMatchObject({ kind: 'box', boxSize: 24, price: 6500 });
expect(c.products.find(p => p.id === 'caja-30-mini')).toMatchObject({ kind: 'box', boxSize: 30, price: 8130 });
expect(c.options.filter(o => o.kind === 'filling').length).toBe(catalog.fillings.length);
expect(c.maxToppings).toBe(1);
// volver a sembrar no pisa cambios del admin
await saveProduct(db, admin, { id: 'nutella', name: 'Nutella', kind: 'flavor', price: 2300 });
await seedCatalog(db, catalog);
expect((await getPanelCatalog(db)).products.find(p => p.id === 'nutella')!.price).toBe(2300);
// ocultos fuera salvo includeHidden
await setProductVisible(db, admin, 'pistacho', false);
expect((await getPanelCatalog(db)).products.some(p => p.id === 'pistacho')).toBe(false);
expect((await getPanelCatalog(db, { includeHidden: true })).products.some(p => p.id === 'pistacho')).toBe(true);
await expect(saveProduct(db, seller, { name: 'X', kind: 'flavor', price: 100 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/server/catalog.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- La siembra usa `insert ... on conflict do nothing`.
- `image` toma el nombre de archivo del sabor (`flavor.image`).
- `sort` sigue el orden del catálogo.
- Las cajas se siembran con los precios del Excel 2025 (S/65.00 y S/81.30). Ella los confirma desde Productos.
- `scripts/panel-seed.ts` llama a `seedCatalog(getDb(), catalog)` e imprime cuántas filas insertó.

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/server/catalog.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/catalog src/server/errors.ts scripts/panel-seed.ts tests/unit/server/catalog.test.ts && git commit -m "feat: seed the panel catalog from the website catalog"
```

---

### Task 5: Repositorios de clientes y pedidos

**Files:**
- Create: `src/server/customers/repo.ts`, `src/server/orders/repo.ts`
- Test: `tests/unit/server/orders-repo.test.ts`

**Interfaces:**
- Consumes: `Db` y el esquema (Task 3).
- Produces:
  - `findCustomerByPhone(db, phone: string): Promise<Customer | null>`.
  - `upsertCustomer(db, data: { phone; name; dni; note; address; createdBy }, opts: { saveAddress: boolean }): Promise<Customer>`: con `saveAddress: false` no cambia la dirección de un cliente que ya existe.
  - `insertOrder(tx, row, items: PricedItem[]): Promise<{ id: string; number: number }>` y `replaceItems(tx, orderId, items: PricedItem[]): Promise<void>`.
  - `PricedItem = { productId; productName; kind; qty; listUnitPrice; unitPrice; options: { kind; optionId; name; price }[]; flavors: { productId; name; qty }[] }`.
  - `updateOrder(tx, id, patch): Promise<void>` e `insertEvent(tx, e: { orderId; actorId; type; before; after; at }): Promise<void>`.
  - `findOrderById(db, id)` y `findOrderByNumber(db, number): Promise<OrderDetail | null>`. `OrderDetail` = `OrderSummary` + `items` + `events` (con el nombre de quien hizo cada cambio) + `customer` + `comment`.
  - `listOrders(db, f: OrderQuery): Promise<OrderSummary[]>`.
    - `OrderQuery = { deliveryFrom?: string; deliveryTo?: string; payment?: PaymentStatus; delivery?: DeliveryStatus; createdBy?: string; search?: string; includeVoided?: boolean; logisticsToday?: string }`.
    - `OrderSummary = { id; number; createdAt; deliveryDate; customerName; customerPhone; deliveryAddress; itemsSummary: string; total; paymentMethod; payment; delivery; deliveredAt; voidedAt; createdBy; createdByName }`.
    - `logisticsToday`, cuando viene, limita a no anulados con `delivery != 'delivered'`, o entregados con `limaDay(delivered_at) == logisticsToday`.
    - `search` busca en el nombre (sin distinguir mayúsculas) o en los dígitos del teléfono.
    - Orden: `delivery_date` ascendente y luego `number` descendente.

- [ ] **Step 1: Escribir las pruebas que fallan**

Cubren:
- Crear un pedido con un sabor, un rol armado (con sus opciones) y una caja (con sus sabores) y leerlo con todo.
- `upsertCustomer` con el mismo teléfono actualiza el nombre y el DNI, y solo actualiza la dirección con `saveAddress: true`.
- La búsqueda por `'9336'` y por `'camila'`.
- Filtros por pago, entrega y `createdBy`.
- `logisticsToday`: incluye un pedido entregado hoy, excluye uno entregado ayer y excluye uno anulado (Review Focus 1).

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/server/orders-repo.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar con Drizzle**

Sin SQL armado con texto del usuario: `search` va como parámetro, con `ilike` y `%` escapados.

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/server/orders-repo.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/customers src/server/orders/repo.ts tests/unit/server/orders-repo.test.ts && git commit -m "feat: add customer and order repositories"
```

---

### Task 6: Servicio de pedidos con permisos

**Files:**
- Create: `src/server/orders/service.ts`
- Test: `tests/unit/server/orders-service.test.ts`

**Interfaces:**
- Consumes: los repos (Task 5), `can`, `validateLine`, `lineListUnitPrice`, `orderTotal`, `normalizePhone`, `isValidDni` y `limaDay` (Task 2), `getPanelCatalog` y `DomainError` (Task 4).
- Produces:
  - `CreateOrderInput = { customer: { phone: string; name: string; dni?: string | null; note?: string | null }; saveAddress: boolean; deliveryDate: string; deliveryAddress: string; comment?: string | null; paymentMethod: PaymentMethod; paymentStatus: PaymentStatus; lines: LineInput[] }`.
  - `createOrder(db, actor, input, now = new Date()): Promise<{ id: string; number: number; total: number }>`.
  - `editOrder(db, actor, orderId, input, now?): Promise<OrderDetail>`.
  - `setPayment(db, actor, orderId, status: PaymentStatus, now?): Promise<OrderSummary>`.
  - `setDelivery(db, actor, orderId, status: DeliveryStatus, now?): Promise<OrderSummary>`.
  - `voidOrder(db, actor, orderId, reason: string, now?): Promise<OrderSummary>`.
  - `listOrdersFor(db, actor, filters: Omit<OrderQuery, 'logisticsToday' | 'includeVoided'>, now?): Promise<OrderSummary[]>`.
  - `getOrderFor(db, actor, number: number): Promise<OrderDetail>`.
  - `salesToday(db, actor, now?): Promise<{ count: number; total: number }>`.
  - `findCustomerFor(db, actor, phone: string): Promise<Customer | null>`.

**Reglas que aplica cada función:**
- **Permisos:** revisa `can` y si no se cumple lanza `DomainError('FORBIDDEN', 'No tienes permiso para …')`.
- **Datos que llegan:** valida con `validateLine`, el teléfono y el DNI, y lanza `INVALID` con el mensaje.
- **Precios:** el precio de lista y el total se recalculan siempre en el servidor. `unitPrice` del cliente solo cambia el precio cobrado.
- **Transacciones:** cada escritura va en una transacción y registra su evento en `order_events`.
- **Pedido anulado:** pagar, cambiar la entrega, editar o anular uno lanza `DomainError('CONFLICT', 'El pedido #N está anulado')` (Review Focus 2).
- **Mismo estado:** pedir el estado que el pedido ya tiene devuelve el pedido sin evento nuevo (Review Focus 5).
- **Entrega:**
  - Marcar `delivered` guarda `delivered_at = now`.
  - Salir de `delivered` exige `order.revertDelivered` y borra `delivered_at`.
- **Lista de logística:** `listOrdersFor` con logística fuerza `logisticsToday = limaDay(now)`. Con los demás roles, `includeVoided` es `true`.
- **Anular:** `voidOrder` exige un motivo sin espacios de al menos 3 caracteres.

- [ ] **Step 1: Escribir las pruebas que fallan**

Las pruebas de permisos van contra PGlite.

```ts
// por cada rol × acción prohibida del spec §3 → rejects.toMatchObject({ code: 'FORBIDDEN' })
await expect(createOrder(db, logi, input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
await expect(setPayment(db, logi, id, 'paid')).rejects.toMatchObject({ code: 'FORBIDDEN' });
await expect(voidOrder(db, logi, id, 'cliente canceló')).rejects.toMatchObject({ code: 'FORBIDDEN' });
// total recalculado en servidor
const r = await createOrder(db, seller, { ...input, lines: [{ kind: 'flavor', productId: 'clasico', qty: 2, unitPrice: 1400 }] });
expect(r.total).toBe(2800);
expect((await getOrderFor(db, admin, r.number)).items[0]).toMatchObject({ listUnitPrice: 1600, unitPrice: 1400 });
// ventas no edita entregado; admin sí
await setDelivery(db, seller, r.id, 'delivered', t('2026-12-23T20:00:00Z'));
await expect(editOrder(db, seller, r.id, input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
await expect(editOrder(db, admin, r.id, input)).resolves.toBeDefined();
// regresar entregado: mismo día sí, día siguiente no
await expect(setDelivery(db, seller, r.id, 'on_the_way', t('2026-12-24T04:55:00Z'))).resolves.toMatchObject({ delivery: 'on_the_way', deliveredAt: null });
// anulado → CONFLICT para todos (Review Focus 2)
await voidOrder(db, seller, r2.id, 'cliente canceló');
await expect(setPayment(db, admin, r2.id, 'paid')).rejects.toMatchObject({ code: 'CONFLICT' });
await expect(setDelivery(db, seller, r2.id, 'on_the_way')).rejects.toMatchObject({ code: 'CONFLICT' });
// mismo estado: sin evento nuevo (Review Focus 5)
await setPayment(db, seller, r3.id, 'paid'); await setPayment(db, seller, r3.id, 'paid');
expect((await getOrderFor(db, admin, r3.number)).events.filter(e => e.type === 'payment')).toHaveLength(1);
// logística ve el entregado de hoy y no el anulado
// teléfono mal escrito → INVALID 'El teléfono debe tener 9 dígitos'; DNI de 7 → INVALID 'El DNI tiene 8 dígitos'
// caja que no suma → INVALID 'La caja lleva 24 roles y elegiste 16'
// salesToday cuenta solo pedidos del actor creados hoy en Lima y no anulados
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/server/orders-service.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar `service.ts` con las firmas y reglas de arriba**

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/server/orders-service.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/orders/service.ts tests/unit/server/orders-service.test.ts && git commit -m "feat: add the order service with role checks and an event log"
```

---

### Task 7: Reportes y exportación a Excel

**Files:**
- Create: `src/server/reports/service.ts`, `src/server/reports/export.ts`
- Test: `tests/unit/server/reports.test.ts`

**Interfaces:**
- Consumes: `Db`, `can`, `limaRange`, `limaDay`, `isClosed` y `DomainError`.
- Produces:
  - `getReport(db, actor, range: { from: string; to: string }): Promise<Report>`, solo con `reports.view`. El rango es por fecha del pedido (`created_at`) en días de Lima.
  - `Report = { totals: { sold; orders; closed; toCollect; toDeliver; voidedCount; voidedAmount }; byDay: { day; orders; total }[]; bySeller: { userId; name; orders; total }[]; byPayment: { method; orders; total }[]; topProducts: { productId; name; units; revenue }[]; boxFlavors: { productId; name; minis }[]; topOptions: { kind; optionId; name; units }[] }`.
    - `sold` y `orders` cuentan solo los no anulados.
    - `toCollect` es la suma de los no anulados sin pagar.
    - `toDeliver` es la cantidad de no anulados sin entregar.
    - `byDay` incluye los días sin ventas, con 0.
  - `buildWorkbook(db, actor, range): Promise<Buffer>`, solo con `reports.view`. Usa ExcelJS.
    - **Hoja «Pedidos»**, una fila por pedido, con los anulados incluidos. Columnas en este orden: `N° pedido | Fecha del pedido | Fecha de entrega | Cliente | Teléfono | DNI | Dirección | Comentario | Productos | Cantidad | Total | Sin IGV | IGV | Método de pago | Pago | Entrega | Anulado | Motivo | Vendedor`.
      - `Sin IGV` es la fórmula `=K{n}/1.18`. `IGV` es `=K{n}-L{n}`.
      - Los montos van en soles (número con 2 decimales, formato `"S/ "#,##0.00`) y las fechas como fecha de Excel.
    - **Hoja «Detalle»**, una fila por línea: `N° pedido | Fecha del pedido | Producto | Tipo | Opciones o sabores | Cantidad | Precio de lista | Precio cobrado | Subtotal | Vendedor | Anulado`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Escenario: 4 pedidos en 2 días de Lima. Uno anulado, uno pagado y entregado, uno con una caja de 24 y uno creado a las 23:30 de Lima, que cae en su día de Lima.

```ts
const r = await getReport(db, admin, { from: '2026-12-01', to: '2026-12-31' });
expect(r.totals.orders).toBe(3);
expect(r.totals.voidedCount).toBe(1);
expect(r.totals.closed).toBe(1);
expect(r.byDay.find(d => d.day === '2026-12-10')!.orders).toBe(2); // incluye el de 23:30 Lima
expect(r.boxFlavors.reduce((s, f) => s + f.minis, 0)).toBe(24);
await expect(getReport(db, seller, range)).rejects.toMatchObject({ code: 'FORBIDDEN' });
const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await buildWorkbook(db, admin, range));
expect(wb.worksheets.map(w => w.name)).toEqual(['Pedidos', 'Detalle']);
expect(wb.getWorksheet('Pedidos')!.getRow(1).values).toContain('Sin IGV');
expect(wb.getWorksheet('Pedidos')!.rowCount).toBe(5); // encabezado + 4 pedidos (anulado incluido)
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/server/reports.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Las agregaciones van en SQL con Drizzle. El día de Lima sale de `(created_at at time zone 'America/Lima')::date`.

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/server/reports.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/reports tests/unit/server/reports.test.ts && git commit -m "feat: add sales reports and the two-sheet Excel export"
```

---

### Task 8: Inicio de sesión, usuarios y protección de rutas

**Files:**
- Modify: `src/server/auth/auth.ts`
- Create: `src/server/auth/route-guard.ts`, `src/server/users/service.ts`, `src/middleware.ts`, `src/pages/api/auth/[...all].ts`, `src/env.d.ts` (o ampliar el existente: `App.Locals { actor: Actor | null }`), `scripts/panel-create-admin.ts`
- Test: `tests/unit/server/route-guard.test.ts`, `tests/unit/server/users.test.ts`

**Interfaces:**
- Consumes: `Db`, `getDb` y `createTestDb` (Task 3); `can` y `Actor` (Task 2).
- Produces:
  - `createAuth(db: Db): Auth` y `getAuth(): Auth` (perezoso, con `getDb()`). Configuración:
    - `emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 }`.
    - `session: { expiresIn: 60*60*24*7, updateAge: 60*60*24 }`.
    - `rateLimit: { enabled: true, customRules: { '/sign-in/email': { window: 60, max: 10 } } }`.
    - `plugins: [admin({ defaultRole: 'sales', adminRoles: ['admin'] })]`.
    - `baseURL` y `secret` desde el entorno.
  - `guardRoute(pathname: string, actor: Actor | null): { type: 'allow' } | { type: 'redirect'; to: string } | { type: 'forbidden' }`:
    - `/panel/login` siempre permite.
    - Cualquier `/panel*` o `/api/panel*` sin actor redirige a `/panel/login`.
    - `/panel` redirige según el rol: admin a `/panel/reportes`, logística a `/panel/pedidos`. Ventas ve `/panel`.
    - `/panel/pos` exige `order.create`.
    - `/panel/reportes` y `/api/panel/export` exigen `reports.view`.
    - `/panel/productos` exige `catalog.manage`.
    - `/panel/usuarios` exige `users.manage`.
    - Lo demás de `/panel` lo pueden ver todos los roles.
  - `src/middleware.ts`:
    - Solo para `/panel*` y `/api/panel*`, lee la sesión con `getAuth().api.getSession({ headers })`.
    - Llena `locals.actor` con `{ id, name, role }`. Si el rol no es válido o el usuario está desactivado, queda `null`.
    - Aplica `guardRoute`: lo prohibido responde 403 con una página simple, y en API, 401 o 403 en JSON.
    - Las rutas públicas pasan sin tocar la base de datos.
  - `src/server/users/service.ts`:
    - `listUsers(db, actor)`.
    - `createUser(db, actor, { name, email, password, role })`.
    - `setRole(db, actor, userId, role)`.
    - `setActive(db, actor, userId, active: boolean)`: desactivar banea al usuario y revoca todas sus sesiones.
    - `resetPassword(db, actor, userId, password)`.
    - Todas exigen `users.manage`.
    - **Regla de no quedar sin admin** (Review Focus 3): el actor no puede desactivarse ni quitarse `admin`, y ninguna operación puede dejar 0 admins activos. Si pasa, `DomainError('CONFLICT', 'Debe quedar al menos un admin activo')`.
    - Usa la API del plugin `admin` de Better Auth con los `headers` de la sesión del admin cuando la versión instalada lo exija. Si no, usa `auth.$context` (`internalAdapter` y `password.hash`). Elegir según la documentación de la versión instalada en `node_modules/better-auth`.
  - `scripts/panel-create-admin.ts`: `pnpm panel:create-admin --email x --name y`. Pide la contraseña por stdin dos veces, sin eco, y crea el usuario con rol `admin`. Si el correo ya existe, no hace nada y termina con error.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// route-guard.test.ts
expect(guardRoute('/panel/pos', null)).toEqual({ type: 'redirect', to: '/panel/login' });
expect(guardRoute('/panel/login', null)).toEqual({ type: 'allow' });
expect(guardRoute('/panel/reportes', sales)).toEqual({ type: 'forbidden' });
expect(guardRoute('/api/panel/export', logi)).toEqual({ type: 'forbidden' });
expect(guardRoute('/panel/pos', logi)).toEqual({ type: 'forbidden' });
expect(guardRoute('/panel', admin)).toEqual({ type: 'redirect', to: '/panel/reportes' });
expect(guardRoute('/panel', logi)).toEqual({ type: 'redirect', to: '/panel/pedidos' });
expect(guardRoute('/panel/pedidos', logi)).toEqual({ type: 'allow' });
expect(guardRoute('/', null)).toEqual({ type: 'allow' });

// users.test.ts (PGlite + createAuth(db))
// createUser por admin → puede iniciar sesión (auth.api.signInEmail) con su contraseña
// createUser por ventas → FORBIDDEN; contraseña de 9 caracteres → INVALID
// setActive(false) → su sesión existente ya no devuelve usuario en getSession
// admin se desactiva a sí mismo → CONFLICT 'Debe quedar al menos un admin activo'
// setRole del único admin a 'sales' → CONFLICT
// setRole con 'superuser' → INVALID
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/server/route-guard.test.ts tests/unit/server/users.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Si el plugin `admin` cambió de columnas, regenerar el esquema de Better Auth y correr `pnpm db:generate`.

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/server`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/auth src/server/users src/middleware.ts src/pages/api/auth src/env.d.ts scripts/panel-create-admin.ts drizzle tests/unit/server && git commit -m "feat: add login, user management and role-based route guards"
```

---

### Task 9: Acciones y ruta de exportación

**Files:**
- Create: `src/actions/index.ts`, `src/actions/schemas.ts`, `src/pages/api/panel/export.ts`
- Test: `tests/unit/server/action-schemas.test.ts`

**Interfaces:**
- Consumes: los servicios de los Tasks 4, 6, 7 y 8, y `normalizePhone` e `isValidDni`.
- Produces, como acciones de `astro:actions` (`server.<grupo>.<nombre>`). Todas leen `context.locals.actor`; sin actor lanzan `ActionError('UNAUTHORIZED')`.
  - `orders`: `create`, `edit`, `setPayment`, `setDelivery`, `void`, `list`, `get`, `salesToday`.
  - `customers`: `findByPhone`.
  - `catalog`: `get`, `saveProduct`, `setProductVisible`, `saveOption`, `setOptionVisible`.
  - `users`: `list`, `create`, `setRole`, `setActive`, `resetPassword`.
  - `reports`: `get`.
- `DomainError` se mapea a `ActionError` así: `FORBIDDEN → FORBIDDEN`, `NOT_FOUND → NOT_FOUND`, `INVALID → BAD_REQUEST`, `CONFLICT → CONFLICT`, conservando el mensaje en español.
- Los esquemas de Zod (de `astro/zod`) viven en `schemas.ts` y se exportan:
  - `createOrderSchema`, `paymentSchema`, `deliverySchema`, `voidSchema`, `orderFiltersSchema`, `productSchema`, `optionSchema`, `userCreateSchema` y `reportRangeSchema`.
  - Las fechas tienen el formato `YYYY-MM-DD`.
  - Los montos son enteros `>= 0` y las cantidades, enteros `>= 1`.
  - El teléfono pasa por `normalizePhone`.
- `GET /api/panel/export?from=YYYY-MM-DD&to=YYYY-MM-DD` responde con `buildWorkbook`:
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
  - `Content-Disposition: attachment; filename="belrolls-ventas-{from}-a-{to}.xlsx"`.
  - Si el rango no es válido, 400.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
expect(createOrderSchema.safeParse({ ...valid, customer: { ...valid.customer, phone: '933 632 662' } }).data!.customer.phone).toBe('+51933632662');
expect(createOrderSchema.safeParse({ ...valid, deliveryDate: '24/12/2026' }).success).toBe(false);
expect(createOrderSchema.safeParse({ ...valid, lines: [] }).success).toBe(false);
expect(createOrderSchema.safeParse({ ...valid, lines: [{ kind: 'flavor', productId: 'clasico', qty: 1.5 }] }).success).toBe(false);
expect(reportRangeSchema.safeParse({ from: '2026-12-31', to: '2026-12-01' }).success).toBe(false);
expect(voidSchema.safeParse({ orderId: uuid, reason: '  ' }).success).toBe(false);
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/server/action-schemas.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar las acciones (delgadas: validar, llamar al servicio, mapear el error) y la ruta**

- [ ] **Step 4: Correr las pruebas y el chequeo de tipos**

Run: `pnpm vitest run tests/unit/server && pnpm check`
Expected: PASS y 0 errores.

- [ ] **Step 5: Commit**

```bash
git add src/actions src/pages/api/panel tests/unit/server/action-schemas.test.ts && git commit -m "feat: expose panel actions and the Excel export route"
```

---

### Task 10: Design system en componentes

**Files:**
- Create: `src/styles/panel.css`, `src/components/panel/ui/{Button,Field,Tabs,ProductTile,Chip,StatusBadge,Dialog,Toast,Skeleton,Spinner,StatCard}.tsx`, `src/components/panel/ui/index.ts`, `src/layouts/PanelLayout.astro`
- Test: `tests/unit/panel/ui.test.tsx`, `tests/unit/panel/no-loading-text.test.ts`

**Interfaces:**
- Consumes: `formatMoney` y los tipos (Task 2). Los valores exactos están en el design system, §2 a §7.
- Produces:
  - `Button({ variant: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'md' | 'lg'; loading?: boolean; loadingLabel?: string; ...button })`: con `loading`, muestra `<Spinner/>` con `loadingLabel` (por ejemplo «Registrando»), queda `disabled` y `aria-busy="true"`.
  - `Field({ label; hint?; error?; ...input })`: el input lleva `aria-invalid` y `aria-describedby`.
  - `Tabs({ tabs: { id; label }[]; value; onChange })`: `role="tablist"`.
  - `ProductTile({ name; price: number; image?: string; exclusive?: boolean; count?: number; onAdd })`: sin `image`, muestra la inicial sobre `--p-surface-2`.
  - `Chip({ selected; extraPrice?: number; children; onToggle })`: `aria-pressed`.
  - `StatusBadge({ kind: 'payment' | 'delivery' | 'voided'; value? })`. Textos: `pending` → «Pago pendiente» o «Por entregar»; `paid` → «Pagado»; `on_the_way` → «En camino»; `delivered` → «Entregado»; voided → «Anulado».
  - `Dialog({ open; title; subtitle?; onClose; footer?; children })`: atrapa el foco y se cierra con Esc; en el celular ocupa la parte de abajo de la pantalla.
  - `Toast` y `ToastViewport()`: leen de `toast-store` (Task 11). `role="status"` para éxito y `role="alert"` para error.
  - `Skeleton({ variant: 'tile' | 'row' | 'stat' | 'detail'; count?: number })`: contenedor con `data-skeleton`, `aria-busy="true"` y `aria-label="Actualizando"`.
  - `Spinner({ size?: 'sm' | 'lg' })`.
  - `StatCard({ label; value: string; delta?: string })`.
  - `PanelLayout.astro`, con props `{ title: string; actor: Actor; current: string }`:
    - Menú lateral guinda de 232 px con el logo en crema, solo con las opciones que `can` permite al rol y el usuario abajo.
    - En 760 px o menos, barra superior guinda; al tocar las iniciales se abre el menú.
    - Contiene `<ToastViewport client:load/>` y carga `panel.css`.
    - Íconos: `lucide-react`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
// @vitest-environment jsdom
render(<Button variant="primary" loading loadingLabel="Registrando">Registrar pedido</Button>);
expect(screen.getByRole('button')).toBeDisabled();
expect(screen.getByRole('button')).toHaveTextContent('Registrando');
render(<StatusBadge kind="delivery" value="on_the_way" />); expect(screen.getByText('En camino')).toBeTruthy();
render(<Skeleton variant="row" count={3} />); expect(document.querySelectorAll('[data-skeleton] [data-skeleton-item]')).toHaveLength(3);
render(<ProductTile name="Nutella" price={2100} exclusive count={2} onAdd={fn} />); expect(screen.getByText('S/ 21.00')).toBeTruthy();
```

```ts
// no-loading-text.test.ts — regla del repo
// lee recursivamente src/components/panel, src/pages/panel y src/layouts/PanelLayout.astro
// falla si algún archivo contiene /cargando/i o el carácter '…'
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/panel`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- `panel.css` lleva las variables `--p-*` de la tabla §2 con sus valores exactos y las reglas de `prefers-reduced-motion` del §7.
- Los componentes usan solo esas variables.
- Las fuentes se importan de `@fontsource` como en `global.css`, sin Borel.

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/panel`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/styles/panel.css src/components/panel/ui src/layouts/PanelLayout.astro tests/unit/panel && git commit -m "feat: build the panel design system components"
```

---

### Task 11: Stores de Zustand

**Files:**
- Create: `src/components/panel/stores/pos-store.ts`, `orders-store.ts`, `toast-store.ts`, `src/components/panel/api.ts`
- Test: `tests/unit/panel/stores.test.ts`

**Interfaces:**
- Consumes: `lineListUnitPrice`, `validateLine`, `orderTotal` y `nextDelivery` (Task 2); los tipos `OrderSummary` y `CreateOrderInput` (Tasks 5 y 6), importados solo como tipos.
- Produces (con `createStore` de `zustand/vanilla`; cada pantalla los usa con `useStore`):
  - **`createPosStore(catalog: PanelCatalog)`.**
    - Estado: `{ step: 1 | 2 | 3; lines: CartLine[]; customer; deliveryDate; deliveryAddress; saveAddress; comment; paymentMethod; paymentStatus; submitting: boolean }`.
    - `CartLine = LineInput & { key: string; listUnitPrice: number }`.
    - Acciones: `addFlavor(productId)` (suma 1 si ya existe la línea), `addCustomRoll(spec)`, `addBox(productId, flavors)`, `setQty(key, qty)` (con 0 quita la línea), `setUnitPrice(key, cents)`, `setStep(n)`, `toInput(): CreateOrderInput` y `reset()`.
    - Selectores: `total()` y `count()`.
  - **`OrdersApi`:** `{ list(f): Promise<OrderSummary[]>; setPayment(id, s): Promise<OrderSummary>; setDelivery(id, s): Promise<OrderSummary> }`. En `api.ts` lo implementan las acciones de Astro: un `error` se convierte en `throw new Error(error.message)`.
  - **`createOrdersStore(api: OrdersApi, initial: OrderSummary[], onError: (msg: string) => void)`.**
    - Estado: `{ orders; filters; status: 'idle' | 'loading'; pending: Set<string> }`.
    - Acciones:
      - `markPaid(id)`, `advanceDelivery(id)` y `setDelivery(id, s)`, todas optimistas.
      - `setFilters(f)`: pone `status: 'loading'`, llama a `api.list` y vuelve a `'idle'`. Si llegan dos respuestas, gana la última.
    - Una acción sobre un `id` que está en `pending` no hace nada (Review Focus 5).
  - **`toastStore`:** `push({ kind: 'ok' | 'error'; text; action?: { label; run } })`, que devuelve el id, y `dismiss(id)`. `ok` se va solo a los 5000 ms; `error` se queda.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
const pos = createPosStore(cat);
pos.getState().addFlavor('clasico'); pos.getState().addFlavor('clasico');
expect(pos.getState().lines).toHaveLength(1);
expect(pos.getState().total()).toBe(3200);
pos.getState().setUnitPrice(pos.getState().lines[0].key, 1400);
expect(pos.getState().total()).toBe(2800);

// optimista + revertir
let resolve!: (o: OrderSummary) => void; let reject!: (e: Error) => void;
const api = { list: vi.fn(), setPayment: vi.fn(() => new Promise((res, rej) => { resolve = res; reject = rej; })), setDelivery: vi.fn() };
const errors: string[] = [];
const s = createOrdersStore(api, [order({ id: 'o1', payment: 'pending' })], (m) => errors.push(m));
s.getState().markPaid('o1');
expect(s.getState().orders[0].payment).toBe('paid');      // instantáneo
s.getState().markPaid('o1');
expect(api.setPayment).toHaveBeenCalledTimes(1);          // doble toque ignorado
reject(new Error('El pedido #12 está anulado')); await flush();
expect(s.getState().orders[0].payment).toBe('pending');   // revertido
expect(errors).toEqual(['El pedido #12 está anulado']);
// setFilters: status 'loading' mientras espera; respuesta vieja no pisa a la nueva
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/panel/stores.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/panel/stores.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/panel/stores src/components/panel/api.ts tests/unit/panel/stores.test.ts && git commit -m "feat: add Zustand stores with optimistic updates for the panel"
```

---

### Task 12: Login y POS

**Files:**
- Create: `src/pages/panel/login.astro`, `src/pages/panel/pos.astro`, `src/components/panel/LoginForm.tsx`, `src/components/panel/pos/{PosScreen,ProductsStep,CustomRollDialog,BoxDialog,CustomerStep,PaymentStep,CartPanel}.tsx`, `src/lib/auth-client.ts`
- Test: `tests/unit/panel/pos.test.tsx`

**Interfaces:**
- Consumes: el UI kit (Task 10); `createPosStore` y `toastStore` (Task 11); `actions.orders.create` y `actions.customers.findByPhone` (Task 9); `getPanelCatalog` (Task 4); y `flavorImage` (`src/lib/flavor-images.ts`) con `getImage` de `astro:assets` para las URLs de las fotos.
- Produces:
  - **`/panel/login`:** correo y contraseña con `authClient.signIn.email`. Si falla, muestra «Correo o contraseña incorrectos». Si sale bien, va a `/panel`. `src/lib/auth-client.ts` exporta `authClient = createAuthClient()` de `better-auth/react`.
  - **`/panel/pos`** (`prerender = false`): carga el catálogo visible en el servidor y renderiza `<PosScreen client:load catalog images />`.
    1. **Productos:**
       - Pestañas Sabores, Rol armado y Cajas.
       - `CustomRollDialog` usa chips por grupo: 1 relleno, 1 cobertura y como máximo 1 topping. Elegir otro topping reemplaza al anterior. El precio se ve al momento.
       - `BoxDialog` reparte los sabores con un contador «16 de 24». «Agregar» se habilita solo cuando la suma es exacta.
       - `CartPanel` va a un lado en la laptop y como barra fija abajo en el celular.
    2. **Cliente:** teléfono con `findByPhone` al salir del campo. Si encuentra al cliente, muestra el aviso verde «✓ {nombre} · {n} pedidos antes» y completa los datos. Luego: nombre, DNI opcional, dirección, «Usar también como dirección habitual» (marcado), fecha de entrega (por defecto mañana, hora de Lima) y comentario.
    3. **Pago:** método, «¿Ya pagó?» y el resumen. «Registrar pedido» lleva un spinner y el texto «Registrando».
       - Si sale bien: `toastStore.push({ kind: 'ok', text: 'Pedido #N registrado', action: { label: 'Copiar resumen', run } })` y `reset()`. El resumen copia productos, total, fecha y dirección en texto plano.
       - Si falla: aviso de error y se queda en el paso.
  - Mientras `findByPhone` espera, el campo muestra un spinner pequeño, nunca texto.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
// @vitest-environment jsdom
// CustomRollDialog: elegir relleno Nutella y cobertura Nutella → muestra 'S/ 21.00'; elegir un 2.º topping reemplaza al primero
// BoxDialog caja-24: con 16 → botón 'Agregar' deshabilitado y texto '16 de 24'; con 24 → habilitado
// PosScreen: tocar 'Clásico' dos veces → el carrito muestra '2' y 'Continuar · S/ 32.00'
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/panel/pos.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar las páginas y los componentes**

- [ ] **Step 4: Correr las pruebas y probar a mano**

Run: `pnpm vitest run tests/unit/panel && pnpm check`
Expected: PASS y 0 errores.

Probar en la laptop y en el celular:
1. `pnpm db:up`.
2. `DATABASE_URL=… pnpm panel:seed`.
3. `pnpm panel:create-admin --email admin@belrolls.test --name Admin`.
4. `pnpm dev`.
5. Entrar, registrar un pedido y mirar a 1440 y a 390 px.

- [ ] **Step 5: Commit**

```bash
git add src/pages/panel/login.astro src/pages/panel/pos.astro src/components/panel src/lib/auth-client.ts tests/unit/panel/pos.test.tsx && git commit -m "feat: add the login page and the three-step POS"
```

---

### Task 13: Pedidos, detalle e inicio de ventas

**Files:**
- Create: `src/pages/panel/index.astro`, `src/pages/panel/pedidos/index.astro`, `src/pages/panel/pedidos/[number].astro`, `src/components/panel/orders/{OrdersScreen,OrderRow,OrderCard,OrderDetail,VoidDialog,SalesHome}.tsx`
- Test: `tests/unit/panel/orders.test.tsx`

**Interfaces:**
- Consumes: `createOrdersStore` y `toastStore` (Task 11); `actions.orders.*` (Task 9); `can` y `nextDelivery` (Task 2); el UI kit (Task 10).
- Produces:
  - **`/panel`** (ventas): `SalesHome` con «Mis ventas de hoy» (2 `StatCard`: pedidos y suma), las entregas de hoy pendientes y el botón grande «Nuevo pedido».
  - **`/panel/pedidos`:**
    - Los datos iniciales llegan del servidor.
    - En la laptop van en tabla y en el celular en tarjetas (el corte es 760 px).
    - Filtros: atajos «Hoy» y «Mañana» de fecha de entrega, pago, entrega y vendedor (este filtro no se muestra a logística), más la búsqueda (con espera de 300 ms).
    - Mientras `status === 'loading'`, la lista se reemplaza por `<Skeleton variant="row" count={5}/>`.
    - Acciones rápidas: «Marcar pagado» si está pendiente y `can(order.pay)`; el siguiente paso de entrega con el texto «Salió a entregar» o «Entregado».
    - Logística ve además «Llamar» (`tel:`) y «WhatsApp» (`https://wa.me/51XXXXXXXXX`).
  - **`/panel/pedidos/[number]`:**
    - El detalle completo: cliente, dirección, productos con opciones y sabores, precio de lista contra precio cobrado, y estados.
    - «Editar» abre el mismo flujo del POS precargado y guarda con `actions.orders.edit`.
    - «Anular» abre `VoidDialog` con el motivo obligatorio.
    - «Regresar entrega» aparece solo si `can(order.revertDelivered)`.
    - El historial: quién, cuándo y qué cambió, en español.
    - Si el número no existe, 404. Si el rol no puede verlo (logística con un pedido fuera de su lista), 403.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
// @vitest-environment jsdom
// OrdersScreen con status 'loading' → hay [data-skeleton] y no hay filas
// OrderRow pago pendiente + ventas → botón 'Marcar pagado'; al tocarlo la etiqueta cambia a 'Pagado' antes de resolver la promesa
// OrderRow con actor logística → no hay 'Marcar pagado'; sí 'Llamar' con href 'tel:+51933632662'
// OrderDetail anulado → sin botones de pago/entrega/editar; etiqueta 'Anulado' y el motivo visible
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/panel/orders.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/panel && pnpm check`
Expected: PASS y 0 errores.

- [ ] **Step 5: Commit**

```bash
git add src/pages/panel src/components/panel/orders tests/unit/panel/orders.test.tsx && git commit -m "feat: add the orders list, order detail and the sales home"
```

---

### Task 14: Reportes, productos y usuarios (admin)

**Files:**
- Create: `src/pages/panel/reportes.astro`, `src/pages/panel/productos.astro`, `src/pages/panel/usuarios.astro`, `src/components/panel/admin/{ReportsScreen,ProductsScreen,UsersScreen}.tsx`, más un store pequeño por pantalla en `src/components/panel/stores/` (`reports-store.ts`, `catalog-store.ts`, `users-store.ts`), con el mismo patrón optimista del Task 11
- Test: `tests/unit/panel/admin.test.tsx`

**Interfaces:**
- Consumes: `actions.reports.get`, `actions.catalog.*` y `actions.users.*` (Task 9); el UI kit; el patrón de los stores del Task 11.
- Produces:
  - **`/panel/reportes`:**
    - Rango «Hoy», «Esta semana» (lunes a domingo, Lima), «Este mes» o personalizado (dos fechas).
    - 5 `StatCard`: Vendido, Pedidos, Cerrados, Por cobrar y Por entregar.
    - Tablas: por día, por vendedor, por método de pago, productos más vendidos, sabores en cajas, y rellenos, coberturas y toppings más pedidos.
    - Al cambiar el rango, `<Skeleton variant="stat" count={5}/>` y `<Skeleton variant="row"/>` mientras espera.
    - «Exportar Excel» es un `Button` con spinner y el texto «Exportando Excel». Descarga `/api/panel/export?from&to` con `fetch` y un `blob`.
  - **`/panel/productos`:**
    - Dos listas, productos y opciones, con nombre, precio (se escribe en soles y se guarda en céntimos) e interruptor de visible.
    - Para productos, además el tipo y el tamaño de caja.
    - «Nuevo producto» y «Nueva opción».
    - Ocultar o mostrar es optimista.
  - **`/panel/usuarios`:**
    - Lista con nombre, correo, rol y estado.
    - «Nuevo usuario»: nombre, correo, rol y contraseña de al menos 10 caracteres.
    - Cambiar el rol, activar o desactivar, y «Restablecer contraseña», que pide la nueva contraseña al admin.
    - Los errores del servidor (como «Debe quedar al menos un admin activo») salen como aviso y se revierte el cambio.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
// @vitest-environment jsdom
// ReportsScreen: al cambiar a 'Este mes' con la API pendiente → 5 skeletons stat visibles; al resolver muestra 'S/ 4,812.00'
// ProductsScreen: precio '21.5' en el campo → guarda 2150
// UsersScreen: setActive rechazado con 'Debe quedar al menos un admin activo' → el interruptor vuelve a 'Activo' y hay un toast de error con ese texto
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm vitest run tests/unit/panel/admin.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm vitest run tests/unit/panel && pnpm check`
Expected: PASS y 0 errores.

- [ ] **Step 5: Commit**

```bash
git add src/pages/panel src/components/panel/admin src/components/panel/stores tests/unit/panel/admin.test.tsx && git commit -m "feat: add the admin reports, products and users screens"
```

---

### Task 15: Pruebas de punta a punta y CI

**Files:**
- Create: `scripts/panel-e2e-setup.ts`, `tests/e2e/fixtures/panel-users.ts`, `tests/e2e/panel-auth.setup.ts`, `tests/e2e/panel-flow.spec.ts`, `tests/e2e/panel-pos-mobile.spec.ts`, `tests/e2e/panel-permissions.spec.ts`, `tests/e2e/panel-loading.spec.ts`, `.github/workflows/ci.yml`
- Modify: `playwright.config.ts`, `README.md` (una sección «Panel» con cómo levantarlo en local y crear el primer admin)

**Interfaces:**
- Consumes: todo lo anterior.
- Produces:
  - **`scripts/panel-e2e-setup.ts`:**
    - Termina con error si el nombre de la base en `DATABASE_URL` no termina en `_test`.
    - Si sí, borra y recrea el esquema `public`, migra, siembra el catálogo y crea los 3 usuarios de `tests/e2e/fixtures/panel-users.ts`: `admin@belrolls.test`, `ventas@belrolls.test` y `logistica@belrolls.test`, con contraseñas de prueba de 10 caracteres o más que viven solo en ese archivo.
  - **`playwright.config.ts`:**
    - `webServer.command`: `pnpm e2e:setup && pnpm build && pnpm exec astro preview --ignore-lock`.
    - `webServer.env`: `DATABASE_URL` (por defecto `postgres://belrolls:belrolls@127.0.0.1:5436/belrolls_test`), `BETTER_AUTH_URL=http://localhost:4321` y un `BETTER_AUTH_SECRET` fijo de prueba.
    - Un proyecto `setup` (`panel-auth.setup.ts`) que inicia sesión con cada rol y guarda `storageState` en `tests/e2e/.auth/{role}.json` (ignorado en git).
    - Las pruebas `panel-*` dependen de `setup`. Las e2e actuales siguen igual.

- [ ] **Step 1: Escribir las e2e**

```ts
// panel-flow.spec.ts — solo en el proyecto desktop (la base se prepara una vez por corrida)
// ventas: /panel/pos → Clásico ×1, Rol armado (Manjar/Nutella/Fresas), Caja 24 repartida → Continuar
//   → teléfono '933 632 662', nombre, dirección → Continuar → Yape, no pagado → Registrar
//   → toast /Pedido #(\d+) registrado/ (guardar N)
// /panel/pedidos → fila #N → 'Marcar pagado' → 'Pagado'; 'Salió a entregar' → 'En camino'; 'Entregado' → 'Entregado'
// admin: /panel/reportes → 'Este mes' → Cerrados ≥ '1'
//   → 'Exportar Excel' → download.suggestedFilename() termina en '.xlsx'; abrir con ExcelJS → hojas ['Pedidos','Detalle'] y una fila con N° pedido N

// panel-pos-mobile.spec.ts — solo en el proyecto mobile
// ventas: /panel/pos → tocar Clásico 2 veces → la barra de abajo muestra 'Continuar · S/ 32.00'; el menú se abre desde las iniciales

// panel-permissions.spec.ts — el servidor rechaza aunque no haya botón
// ventas: page.goto('/panel/reportes') → 403; request.get('/api/panel/export?from=2026-12-01&to=2026-12-31') → 403
// logística: POST directo a la acción orders.setPayment (endpoint que expone astro:actions, con el body JSON) → status 403
// sin sesión: /panel/pedidos → redirige a /panel/login
// usuario desactivado por el admin → su siguiente navegación va a /panel/login

// panel-loading.spec.ts
// /panel/pedidos con page.route sobre la acción orders.list demorada 1500 ms → cambiar filtro
//   → expect(page.locator('[data-skeleton]')).toBeVisible(); expect(page.getByText(/cargando/i)).toHaveCount(0)
// lo mismo en /panel/reportes al cambiar el rango
```

- [ ] **Step 2: Correr toda la suite**

Run: `pnpm db:up && pnpm test && pnpm check && pnpm test:e2e`
Expected: unitarias PASS, 0 errores de tipos y e2e PASS en mobile y desktop, incluidas las e2e públicas de antes.

- [ ] **Step 3: CI**

`.github/workflows/ci.yml` corre en `pull_request` y en `push` a `main`:
- **Job `test`** (ubuntu, servicio `postgres:18-alpine` con la base `belrolls_test` en el puerto 5436):
  1. Node 24 y pnpm 10.33.4.
  2. `pnpm install --frozen-lockfile`.
  3. `pnpm check`.
  4. `pnpm test`.
  5. `pnpm test:e2e`, con Chrome del runner (`channel: 'chrome'`).
- **Job `image`:** `docker build .`.
- Sin despliegue: el despliegue al servidor es otro paso, con la aprobación del usuario.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "test: cover the panel end to end and run it in CI"
```

---

## Después del plan

1. **Revisión final** de toda la rama y **revisión de seguridad** (spec §7) antes de abrir el PR.
2. **PR de `feat/sales-panel` a `main`**, con push solo con el sí del usuario.
3. **Despliegue al servidor del usuario:** fuera de este plan. Se explica primero y se espera su sí explícito. Ahí se deciden también las copias de seguridad.
