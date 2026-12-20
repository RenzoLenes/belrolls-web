# Belrolls web: plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una página estática donde el cliente arma su rol o elige un sabor, junta su pedido y lo envía escrito por WhatsApp.

**Architecture:** Astro genera todo el HTML. Cuatro módulos puros (precio, carrito, entregas, mensaje) no conocen la pantalla. El armador separa la escena animada (`roll-stage`) del estado y los botones. El catálogo es un archivo con un interruptor `available` por producto.

**Tech Stack:** Astro 7, TypeScript estricto, CSS propio, SVG, Vitest 5, Playwright 1.66, pnpm, Node ≥ 22.23.4.

**Spec:** `docs/superpowers/specs/2026-12-20-belrolls-web-design.md`. Prototipo aprobado: `prueba/` (no se modifica; es la referencia visual y de movimiento).

## Global Constraints

- Código, archivos, ramas y commits en inglés; textos visibles y comentarios en español.
- Los commits no llevan coautor ni firma de Claude.
- Guinda `#7B011A`, crema `#F6F6CD`, crema oscuro `#EEF1BC`, rosado `#F5859B`, celeste `#8ED0CF`, amarillo `#FDD555`.
- Bagel Fat One en titulares, Borel en una o dos palabras, Figtree en texto. Fuentes alojadas en el sitio (`@fontsource`), no desde Google.
- Precios en céntimos enteros; se muestran como `S/ 18.00`.
- WhatsApp `51914907495`. Entregas lunes, miércoles y viernes. Envío gratis desde 3 roles. Zona horaria `America/Lima`.
- Máximo 3 toppings por rol; cobertura obligatoria.
- Contraste AA, todo usable con teclado, `prefers-reduced-motion` respetado.
- Primera carga de la portada menor a 1,5 MB; LCP menor a 2,5 s en 4G.
- Sin librerías de animación ni de componentes. Nada de tarjetas blancas genéricas, chips decorativos ni emojis: se calca la composición de `docs/referencias/`.
- Ninguna prueba envía mensajes de WhatsApp: solo se revisa el enlace.
- No se publica ni se sube a GitHub sin un sí explícito del usuario.

## Review Focus

1. **Navegador interno de Instagram:** bloquea ventanas nuevas abiertas por código; el botón de WhatsApp debe ser un enlace `<a href>` real (Tarea 7).
2. **Pestaña abierta desde ayer:** el día elegido ya no es válido; al tocar el botón se recalcula, se avisa y no se arma un mensaje con fecha vencida (Tarea 7).
3. **`localStorage` bloqueado o corrupto:** el pedido funciona en memoria, sin error (Tarea 2).
4. **Producto deshabilitado con el pedido ya guardado:** se retira la línea y se avisa su nombre si se conoce (Tarea 2).
5. **Nombre o dedicatoria con `&`, `#`, tildes o saltos de línea:** el mensaje llega completo (Tarea 4).

## Estructura

    src/data/{catalog,store-settings}.ts
    src/lib/{pricing,cart,delivery,whatsapp-message,roll-stage,cart-store}.ts
    src/components/{Hero,RollBuilder,FlavorShowcase,FlavorMenu,HowToOrder,OrderPanel,Footer}.astro
    src/scripts/{roll-builder,flavor-showcase,order-panel}.ts
    src/styles/global.css · src/layouts/Base.astro · src/pages/index.astro
    public/builder/*.webp · src/assets/{flavors,hero}/ · scripts/{build-layers.py,check-launch.mjs}
    tests/unit/*.test.ts · tests/e2e/*.spec.ts

---

### Task 1: Base del proyecto y catálogo

**Files:** Create: configuración de Astro, TypeScript, Vitest y Playwright; `src/data/catalog.ts`, `src/data/store-settings.ts`, `src/layouts/Base.astro`, `src/styles/global.css`, `src/pages/index.astro`. Test: `tests/unit/catalog.test.ts`.

**Interfaces — Produces:**

```ts
export interface Product { id: string; name: string; price: number; available: boolean } // céntimos
export interface Drip { x: number; y: number; len: number; w: number; delay: number; time: number }
export interface Cover extends Product { layer: string; stream: string; swatch: string; seed: number; colors: { base: string; dark: string; light: string }; drips: Drip[] }
export interface Piece { src: string; x: number; y: number; s: number; r: number }
export interface Topping extends Product { swatch: string; gapMs: number; pieces: Piece[] }
export interface Flavor extends Product { description: string; image: string; featured: boolean; shape: 'flower' | 'oval' | 'wave'; color: string }
export interface Catalog { isSample: boolean; baseRollPrice: number; maxToppings: number; covers: Cover[]; toppings: Topping[]; flavors: Flavor[] }
export const catalog: Catalog;

export interface Season { ordersFrom: string; deliverFrom: string; deliverTo: string } // AAAA-MM-DD
export interface StoreSettings { isSample: boolean; whatsapp: string; deliveryWeekdays: number[]; freeShippingFrom: number; leadHours: number; seasons: Season[]; closedDates: string[] }
export const storeSettings: StoreSettings;
```

Valores de muestra: rol base 1200. Coberturas: `frosting` 200, `nutella` 300, `manjar` 200, `maracumango` 300. Toppings: `fresas`, `arandanos`, `pecanas`, `oreo`, 300 cada uno. Sabores: `chocolucuma`, `tres-leches`, `pie-de-limon`, `fresas-con-manjar`, `mocaccino`, 1500 cada uno y todos destacados. Ajustes: `leadHours` 24, temporada `{ ordersFrom: '2026-12-18', deliverFrom: '2026-12-21', deliverTo: '2026-12-31' }`, `closedDates` vacío. Ambos archivos con `isSample: true`. `drips`, `seed`, `colors` y `pieces` de frosting, Nutella, fresas y pecanas se copian de `prueba/config.js`.

- [ ] **Step 1:** Crear el proyecto con `pnpm` y los scripts `dev`, `build`, `check`, `test`, `test:e2e`.
- [ ] **Step 2:** Escribir `catalog.test.ts`: ids únicos en todo el catálogo; todo precio es entero mayor o igual a 0; hay al menos una cobertura disponible; como máximo 5 sabores con `featured`; `whatsapp` cumple `/^51\d{9}$/`. Correr `pnpm test`: falla porque no existe el módulo.
- [ ] **Step 3:** Escribir los dos archivos de datos, la base de estilos con los colores como variables CSS y una página que muestre el logo.
- [ ] **Step 4:** `pnpm check && pnpm test && pnpm build` pasa.
- [ ] **Step 5:** Commit `feat: scaffold Astro site with catalog and store settings`.

### Task 2: Precios y carrito

**Files:** Create: `src/lib/pricing.ts`, `src/lib/cart.ts`. Test: `tests/unit/pricing.test.ts`, `tests/unit/cart.test.ts`.

**Interfaces — Consumes:** tipos de la Tarea 1. **Produces:**

```ts
export type RollSpec = { kind: 'custom'; coverId: string; toppingIds: string[] } | { kind: 'flavor'; flavorId: string };
export type CartLine = { key: string; qty: number; spec: RollSpec };
export type Cart = CartLine[];
export function formatSoles(cents: number): string;
export function unitPrice(spec: RollSpec, catalog: Catalog): number;
export function cartTotal(cart: Cart, catalog: Catalog): number;
export function rollCount(cart: Cart): number;
export function rollsUntilFreeShipping(cart: Cart, settings: StoreSettings): number;
export function describeRoll(spec: RollSpec, catalog: Catalog): string;
export function lineKey(spec: RollSpec): string;
export function addRoll(cart: Cart, spec: RollSpec): Cart;
export function setQty(cart: Cart, key: string, qty: number): Cart; // 0 elimina; máximo 24
export function serializeCart(cart: Cart): string;
export function restoreCart(raw: string | null, catalog: Catalog): { cart: Cart; removed: string[] };
```

- [ ] **Step 1:** Pruebas de precio: `formatSoles(1800) === 'S/ 18.00'`; Nutella con fresas y pecanas cuesta 2100; dos de esos más un chocolúcuma suman 5700; faltan 2, 1, 0 y 0 roles con 1, 2, 3 y 4 roles.
- [ ] **Step 2:** Pruebas de descripción: `'Rol armado: Nutella con fresas y pecanas'`, `'Rol armado: Frosting'`, `'Rol armado: Manjar con fresas, pecanas y oreo'`, `'Chocolúcuma'`.
- [ ] **Step 3:** Pruebas de carrito: `['fresas','pecanas']` y `['pecanas','fresas']` se juntan en una línea con `qty` 2; `setQty` 0 elimina; 99 queda en 24; las funciones no modifican el arreglo recibido.
- [ ] **Step 4:** Pruebas de recuperación: ida y vuelta conserva el pedido; `null`, `'{mal'` y `'{"a":1}'` devuelven un carrito vacío; un sabor con `available: false` sale del carrito y `removed` trae su nombre; un id desconocido sale con `'un producto'`.
- [ ] **Step 5:** Correr y ver fallar; implementar; correr y ver pasar.
- [ ] **Step 6:** Commit `feat: add pricing and cart logic`.

### Task 3: Días de entrega

**Files:** Create: `src/lib/delivery.ts`. Test: `tests/unit/delivery.test.ts`.

**Interfaces — Produces:**

```ts
export function deliveryOptions(now: Date, settings: StoreSettings, count?: number): { dates: string[]; reopensOn: string | null };
export function formatDeliveryDate(date: string): string; // 'miércoles 23 de diciembre'
```

Reglas: se toma la hora de Lima (UTC−5, sin horario de verano). Un día vale si cae en un día de entrega, está entre `deliverFrom` y `deliverTo`, no está en `closedDates` y faltan al menos `leadHours` para su mediodía. Solo cuentan temporadas con `ordersFrom` ya cumplido. `count` es 3 por defecto. Sin días válidos, `reopensOn` es el `ordersFrom` futuro más cercano o `null`.

- [ ] **Step 1:** Pruebas, con la temporada de muestra:

| Ahora (Lima) | Resultado |
|---|---|
| 2026-12-20 11:00 | 21, 23 y 25 de diciembre |
| 2026-12-20 13:00 | 23, 25 y 28 |
| 2026-12-20 13:00, con el 25 en `closedDates` | 23, 28 y 30 |
| 2026-12-29 13:00 | ninguno; `reopensOn: null` |
| 2026-12-17 23:30 | ninguno; `reopensOn: '2026-12-18'` |
| 2026-12-18 00:10 | 21, 23 y 25 |

  Además, `formatDeliveryDate('2026-12-23') === 'miércoles 23 de diciembre'`, y repetir la tabla con `TZ=Asia/Tokyo` da lo mismo.
- [ ] **Step 2:** Correr y ver fallar; implementar; correr y ver pasar.
- [ ] **Step 3:** Commit `feat: compute delivery dates in Lima time`.

### Task 4: Mensaje de WhatsApp

**Files:** Create: `src/lib/whatsapp-message.ts`. Test: `tests/unit/whatsapp-message.test.ts`.

**Interfaces — Consumes:** Tareas 2 y 3. **Produces:**

```ts
export interface OrderDetails { name: string; district: string; deliveryDate: string; giftNote?: string }
export function buildOrderMessage(cart: Cart, details: OrderDetails, catalog: Catalog, settings: StoreSettings): string;
export function whatsappUrl(message: string, settings: StoreSettings): string;
```

- [ ] **Step 1:** Prueba con texto exacto para 2 roles de Nutella con fresas y pecanas y 1 chocolúcuma:

```
¡Hola, Belrolls! Quiero hacer este pedido:

2 x Rol armado: Nutella con fresas y pecanas (S/ 21.00 c/u)
1 x Chocolúcuma (S/ 15.00)

Total: S/ 57.00 + envío gratis
Entrega: miércoles 23 de diciembre
Nombre: Ana
Distrito: Miraflores
```

- [ ] **Step 2:** Más pruebas: con 2 roles la línea dice `Total: S/ 42.00 + envío por coordinar`; con dedicatoria se agrega `Dedicatoria: …` al final; los saltos de línea del nombre y el distrito se vuelven espacios; `Ana & José #1` sobrevive a `new URL(url).searchParams.get('text')`; la dirección empieza con `https://wa.me/51914907495?text=`.
- [ ] **Step 3:** Correr y ver fallar; implementar; correr y ver pasar.
- [ ] **Step 4:** Commit `feat: build WhatsApp order message`.

### Task 5: Imágenes del armador

**Files:** Create: `scripts/build-layers.py`, `public/builder/*.webp`, originales en `art/`. Modify: `src/data/catalog.ts`.

**Interfaces — Produces:** los archivos que nombran `layer`, `stream` y `pieces[].src`, más `public/builder/base.webp`. Lienzo de 1000 × 1000; chorros de 120 × 800 con transparencia.

- [ ] **Step 1:** Mover a `art/` las imágenes de `prueba/gen/` (copia; `prueba/` no cambia).
- [ ] **Step 2:** Pedir a Codex (`codex.sh run`, en segundo plano) `manjar` y `maracumango` como ediciones de `art/base.png`, con las reglas de `prueba/prompt-rol.txt`. Manjar: caramelo claro, opaco y brillante. Maracumango: amarillo intenso, translúcido, con semillas de maracuyá.
- [ ] **Step 3:** Pedir hojas de `arandanos` (10 piezas) y `oreo` (12 trozos y migas, sin texto legible), con las reglas de `prueba/prompt-toppings.txt`.
- [ ] **Step 4:** Pedir los 4 chorros verticales: crema espesa cayendo, brillo a la izquierda, bordes irregulares, sin gotas sueltas.
- [ ] **Step 5:** `build-layers.py` limpia la transparencia, aclara el frosting como en la prueba, corta las hojas en piezas y exporta WebP. Termina con error si la silueta de una cobertura difiere del rol base en más de 1 %.
- [ ] **Step 6:** Mirar cada imagen sobre guinda a tamaño completo; repetir las que se vean plásticas, movidas o con bordes sucios (máximo 2 reintentos por imagen).
- [ ] **Step 7:** Completar `drips`, `seed`, `colors` y `pieces` en el catálogo. Las piezas no tapan la espiral central ni salen de la silueta. `public/builder/` pesa menos de 2,5 MB.
- [ ] **Step 8:** Commit `feat: add roll builder artwork`.

### Task 6: Arma tu rol

**Files:** Create: `src/lib/roll-stage.ts`, `src/lib/cart-store.ts`, `src/components/RollBuilder.astro`, `src/scripts/roll-builder.ts`. Test: `tests/e2e/roll-builder.spec.ts`, `tests/unit/cart-store.test.ts`.

**Interfaces — Consumes:** Tareas 1, 2 y 5. **Produces:**

```ts
export interface RollStage { pour(cover: Cover): Promise<void>; drop(topping: Topping): Promise<void>; lift(toppingId?: string): Promise<void>; clear(): Promise<void> }
export function createRollStage(svg: SVGSVGElement, options: { reducedMotion: boolean }): RollStage;

export interface CartStore { get(): Cart; add(spec: RollSpec): void; setQty(key: string, qty: number): void; removedOnLoad: string[]; subscribe(fn: (cart: Cart) => void): () => void }
export const cartStore: CartStore; // clave 'belrolls-cart'; si el almacenamiento falla, sigue en memoria
```

`roll-stage` porta la técnica de `prueba/app.js` (máscara líquida, gotas, caída con rebote), con las mismas duraciones. El chorro usa la imagen `stream` recortada con el contorno irregular y desplazada hacia abajo en dos copias espejadas. Si una imagen falla, la promesa se resuelve igual.

- [ ] **Step 1:** Prueba unitaria de `cartStore` con un `localStorage` que lanza error: `add` funciona y `get()` devuelve la línea.
- [ ] **Step 2:** Pruebas de Playwright a 390 × 844 y 1440 × 900: sin cobertura, el botón principal está desactivado; Nutella con fresas y pecanas muestra `S/ 21.00`; con 3 toppings el cuarto queda desactivado y se lee «Máximo 3 toppings»; «Agregar al pedido» guarda la línea y deja el rol en blanco; con `reducedMotion: 'reduce'` la cobertura aparece en menos de 200 ms; con la imagen de una cobertura bloqueada, el precio y el paso siguiente funcionan.
- [ ] **Step 3:** Correr y ver fallar; implementar; correr y ver pasar.
- [ ] **Step 4:** Las coberturas y los toppings se cargan cuando la sección está a una pantalla de distancia, no antes.
- [ ] **Step 5:** Capturas del chorro al 10, 40, 70 y 100 % y comparación con la prueba y con `27974512.jpg`. Incluir «Imagen referencial: cada rol se hornea a mano».
- [ ] **Step 6:** Commit `feat: add interactive roll builder`.

### Task 7: Pedido

**Files:** Create: `src/components/OrderPanel.astro`, `src/scripts/order-panel.ts`. Test: `tests/e2e/order.spec.ts`.

**Interfaces — Consumes:** `cartStore`, `deliveryOptions`, `formatDeliveryDate`, `buildOrderMessage`, `whatsappUrl`. **Produces:** evento `belrolls:open-order` en `window`; botón de carrito con la cantidad en el encabezado.

- [ ] **Step 1:** Pruebas de Playwright con reloj fijo en 2026-12-20 13:00 de Lima:
  - Con 2 roles dice «Te falta 1 rol para el envío gratis»; con 3, «Tienes envío gratis».
  - Se ofrecen el miércoles 23, el viernes 25 y el lunes 28.
  - Sin nombre o distrito, tocar el botón enfoca el campo vacío y explica qué falta.
  - Completo, el botón es un `<a>` cuyo `href` decodificado es el mensaje esperado.
  - Con el reloj adelantado al 2026-12-23 13:00 y el miércoles elegido, tocar el botón no navega, avisa «Ese día ya no está disponible» y ofrece días nuevos.
  - Con la cocina cerrada no hay botón y se lee cuándo reabre, o «Pronto anunciaremos nuevas fechas» si no hay fecha.
  - Al recargar, el pedido sigue ahí. Con un producto deshabilitado, se lee que ya no está disponible.
  - «Copiar pedido» deja el mensaje en el portapapeles.
- [ ] **Step 2:** Correr y ver fallar; implementar con `<dialog>` (panel lateral en escritorio, hoja inferior en celular), foco atrapado y cierre con Escape. Junto al botón: «Tu pedido queda confirmado cuando te respondemos por WhatsApp».
- [ ] **Step 3:** Correr y ver pasar. Commit `feat: add order panel with WhatsApp checkout`.

### Task 8: Portada, cómo pedir y pie

**Files:** Create: `src/components/Hero.astro`, `HowToOrder.astro`, `Footer.astro`, `src/assets/hero/`, `src/assets/roll-doodle.svg`. Modify: `src/pages/index.astro`. Test: `tests/e2e/home.spec.ts`.

- [ ] **Step 1:** Pedir a Codex el rol de la portada: dos roles con frosting, transparencia, misma luz que el rol base. Mirarlo antes de usarlo. Dibujar el rol de fondo como SVG siguiendo los posts.
- [ ] **Step 2:** Prueba de Playwright: hay un solo `h1`; «Arma tu rol» lleva a `#arma-tu-rol` y «Ver sabores» a `#sabores`; no hay desborde horizontal a 320, 390 y 1440 px.
- [ ] **Step 3:** Construir la portada calcando la composición de `27829210.jpg`. Titular: «Roles grandes, *suaves* y recién horneados», con la palabra en cursiva en Borel y el rol tapando parte de la segunda línea sin impedir leerla.
- [ ] **Step 4:** Construir «Cómo pedir» (Arma o elige; Revisa tu pedido; Confirma por WhatsApp) y el pie con Instagram, WhatsApp y días de entrega. Añadir título, descripción e imagen para compartir.
- [ ] **Step 5:** Prueba en verde, capturas junto a la referencia. Commit `feat: add hero, how-to-order and footer`.

### Task 9: Sabores de la casa

**Files:** Create: `src/components/FlavorShowcase.astro`, `FlavorMenu.astro`, `src/scripts/flavor-showcase.ts`, `src/assets/flavors/`. Test: `tests/e2e/flavors.spec.ts`.

**Interfaces — Consumes:** `catalog.flavors`, `cartStore.add`, evento `belrolls:open-order`.

- [ ] **Step 1:** Reunir las fotos: originales de ella si ya llegaron; si no, capturas de sus propios posts como muestra. Recortar y mejorar con Codex, y armar una hoja de comparación original y mejorada. Si cambian la forma, los ingredientes o la cantidad, se descarta y se usa la original recortada.
- [ ] **Step 2:** Pruebas de Playwright: las flechas del destacado y las del teclado cambian nombre, precio e imagen, y dan la vuelta al final; «Agregar» suma ese sabor; un sabor con `available: false` no aparece en el destacado ni en el menú; con un solo destacado no hay flechas.
- [ ] **Step 3:** Correr y ver fallar; construir el destacado según `25939557.jpg` y el menú según `27851800.jpg`, con borde de frosting entre ambos.
- [ ] **Step 4:** Pruebas en verde, capturas junto a las referencias. Commit `feat: add house flavors showcase and menu`.

### Task 10: Revisión final y control de salida

**Files:** Create: `scripts/check-launch.mjs`, `tests/e2e/full-order.spec.ts`, `README.md`.

- [ ] **Step 1:** Prueba completa en celular: armar un rol, agregar dos sabores, llegar a envío gratis y comprobar el mensaje.
- [ ] **Step 2:** `pnpm check:launch` termina con error mientras `isSample` sea verdadero en el catálogo o en los ajustes, y lista lo pendiente de la sección 9 de la spec. Mientras sea verdadero, la página muestra «Precios de muestra».
- [ ] **Step 3:** Accesibilidad con `@axe-core/playwright`: cero faltas graves en la página, el armador y el pedido. Recorrido completo solo con teclado.
- [ ] **Step 4:** Medir con Lighthouse en perfil móvil: primera carga menor a 1,5 MB y LCP menor a 2,5 s. Corregir si no cumple.
- [ ] **Step 5:** Capturas de toda la página a 390 y 1440 px, revisadas a ojo contra las cuatro referencias.
- [ ] **Step 6:** `README.md` en español: cómo cambiar un precio, deshabilitar un sabor, abrir una temporada y publicar.
- [ ] **Step 7:** `pnpm check && pnpm test && pnpm build && pnpm test:e2e` pasa. Commit `chore: add launch checks and owner guide`.
