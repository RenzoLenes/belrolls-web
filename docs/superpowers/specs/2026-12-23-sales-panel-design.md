# Belrolls: panel de ventas

Fecha: 2026-12-23. Estado: diseño aprobado por partes en conversación; falta la revisión del documento completo.

## 1. Objetivo

Que el equipo registre cada pedido en un POS sencillo, que vea y actualice el pago y la entrega, y que el admin sepa cuánto se vendió, de qué y por quién, con un Excel exportable para su análisis aparte.

Reemplaza el Excel «ingresos 2025 san borja», donde hoy se anota a mano cada pedido.

**Funciona si:**
- Ventas registra un pedido de 3 productos en menos de 1 minuto, en celular o laptop.
- Ningún pedido guarda un sabor escrito a mano: todo sale de la lista de productos.
- El admin descarga el Excel de un mes con una fila por pedido y una por producto.
- Ningún rol puede hacer lo que la tabla de permisos (sección 3) no le permite, aunque llame al servidor sin pasar por las pantallas.

**Fuera de esta versión:**
- Que la web pública lea los productos del panel. Queda para la etapa 2; el diseño ya lo deja preparado (sección 4).
- Pedidos que entran solos desde la web. Ventas los registra a mano: sin pasarela de pago, la web no puede crear pedidos que quizá no se procesen.
- Importar los pedidos viejos del Excel.
- Metas de venta, kardex, inventario, gastos, boletas, facturas y pago en línea.
- Copias de seguridad: se deciden al desplegar (sección 8).

## 2. Lo que se tomó del Excel actual

Columnas: N° pedido, fecha del pedido, fecha de entrega, cliente, comentario, sabor, cantidad, total, «costo de venta», IGV, estado, método de pago, «entregado o pendiente».

- El pago y la entrega son dos estados separados (hay pedidos entregados y no pagados).
- Los métodos usados son Yape, Plin y Rappi.
- Un pedido con varios sabores ocupa varias filas; el panel lo guarda como un pedido con varias líneas.
- Las cajas de 24 y 30 mini roles se reparten en sabores.
- El mismo cliente y el mismo sabor se escriben de formas distintas: el panel usa el teléfono como llave del cliente y una lista cerrada de productos.
- «Costo de venta» es en realidad el total sin IGV y su cálculo no es parejo. El panel guarda solo lo cobrado; el IGV se calcula en el Excel exportado.

## 3. Roles y permisos

| Qué puede hacer | Admin | Ventas | Logística |
|---|:-:|:-:|:-:|
| Registrar pedidos en el POS | sí | sí | no |
| Ver pedidos | todos | todos | solo los no anulados que faltan entregar |
| Editar productos, cliente, dirección, fechas o comentario de un pedido | sí | sí, mientras no esté entregado | no |
| Marcar el pago | sí | sí | no |
| Cambiar la entrega | sí | sí | sí |
| Regresar un pedido de «entregado» a otro estado | sí, siempre | solo el mismo día (hora de Lima) en que se marcó entregado | solo el mismo día |
| Anular un pedido (motivo obligatorio) | sí | sí | no |
| Ver reportes y exportar a Excel | sí | no | no |
| Manejar productos y opciones | sí | no | no |
| Manejar usuarios | sí | no | no |

- Ventas ve todos los pedidos para cubrirse entre ellos; cada pedido guarda quién lo registró.
- Nada se borra. Anular deja el pedido con su motivo, quién y cuándo.
- Logística ve dirección, teléfono, fecha, productos y, si falta pagar, el monto por cobrar. No ve reportes ni cambia pagos. Hoy no hay nadie con ese rol: queda listo para cuando lo haya.
- No hay registro abierto. El primer admin se crea con `pnpm panel:create-admin`; después el admin crea los demás.
- Un usuario desactivado pierde sus sesiones al momento.

## 4. Datos

Montos en céntimos (enteros), como en la web. Fechas guardadas en UTC; los días («hoy», «mismo día», reportes por día) se cuentan en hora de Lima (`America/Lima`).

**users** (más las tablas de sesión y cuenta que pide Better Auth): nombre, correo único, rol (`admin` | `sales` | `logistics`), activo.

**customers**: nombre, teléfono único (guardado como `+51` + 9 dígitos), DNI opcional (8 dígitos), dirección, nota, quién lo creó.

**products**: código estable (el `id` del catálogo de la web), nombre, tipo (`flavor` | `custom_roll` | `box`), precio, tamaño de caja (solo `box`), visible, orden.

**builder_options**: código estable, tipo (`filling` | `cover` | `topping`), nombre, precio extra, visible, orden. El rol armado tiene precio base y como máximo 1 topping, igual que la web.

**orders**: número correlativo, fecha de pedido, fecha de entrega, cliente, dirección de entrega (copia la del cliente y se puede cambiar solo para ese pedido), comentario, método de pago (`yape` | `plin` | `rappi` | `cash` | `transfer`), pago (`pending` | `paid`), entrega (`pending` | `on_the_way` | `delivered`), anulado (con motivo, quién y cuándo), quién lo registró, total.

**order_items**: pedido, producto, cantidad, precio de lista y precio cobrado por unidad, guardados en el momento de la venta. Si es rol armado, sus opciones (con su precio en ese momento). Si es caja, los sabores y cuántos de cada uno; la suma debe dar el tamaño de la caja.

**order_events**: pedido, quién, cuándo, tipo (`created` | `edited` | `payment` | `delivery` | `voided`), valor anterior y nuevo.

Un pedido está **cerrado** cuando está pagado y entregado, y no está anulado.

**Datos iniciales.** Los productos y opciones se cargan desde `src/data/catalog.ts` usando los mismos códigos. Así, en la etapa 2, la web podrá leer de la base de datos sin cambiar los códigos.

## 5. Pantallas

Todas bajo `/panel`, y todas funcionan igual en celular y en laptop. Su aspecto lo fija el design system del panel (sección 5.1).

**Carga.** Toda vista que espera datos muestra un esqueleto con la forma de lo que va a aparecer. Donde no tiene sentido un esqueleto, como en un botón que envía, se usa un spinner. Nunca «Cargando...» ni tres puntitos. Es regla del repo (`CLAUDE.md`).

- **Entrar** (`/panel/login`): correo y contraseña. Cada rol llega a su inicio.
- **POS** (`/panel/pos`), en 3 pasos:
  1. **Productos.** Cuadrícula de tarjetas en pestañas Sabores, Rol armado y Cajas.
     - El rol armado abre la elección de relleno, cobertura y topping.
     - La caja abre el reparto de sabores con un contador («16 de 24»).
     - El carrito va a un lado en la laptop y abajo en el celular. Ahí se cambian la cantidad y el precio cobrado.
  2. **Cliente.** Se busca por teléfono o se crea. Luego dirección, fecha de entrega y comentario.
  3. **Pago.** Método, estado del pago y resumen. Al confirmar, sale el número del pedido y un botón para copiar un resumen para WhatsApp.
- **Pedidos** (`/panel/pedidos`): tabla en la laptop y tarjetas en el celular.
  - Filtros por fecha de entrega (atajos «hoy» y «mañana»), pago, entrega y vendedor, más una búsqueda por nombre o teléfono.
  - Acciones rápidas en cada fila: «Marcar pagado» y «Siguiente paso de entrega».
  - El detalle (`/panel/pedidos/[numero]`) tiene editar, anular e historial. Logística ve esta misma pantalla, filtrada y con botones de llamar y de abrir WhatsApp.
- **Inicio de ventas**: «mis ventas de hoy» (cantidad y suma), las entregas de hoy pendientes y el botón «Nuevo pedido».
- **Reportes** (`/panel/reportes`, solo admin):
  - Rango hoy, semana, mes o personalizado, por fecha del pedido.
  - Totales: vendido, pedidos, cerrados, por cobrar y por entregar.
  - Tablas: por día, por vendedor, por método de pago, productos más vendidos, y rellenos, coberturas y toppings más pedidos.
  - Los anulados no suman y se muestran aparte.
- **Exportar Excel**, desde reportes, con el mismo rango:
  - Hoja «Pedidos»: una fila por pedido, con las columnas del Excel actual más teléfono, DNI y vendedor.
  - Hoja «Detalle»: una fila por producto, con opciones y sabores de caja.
- **Productos** y **Usuarios** (solo admin): crear, editar, ocultar o mostrar, cambiar rol, desactivar y restablecer contraseña.

### 5.1 Design system del panel

**Pendiente.** Se define y se aprueba antes del plan, en un documento propio (`docs/superpowers/specs/2026-12-23-panel-design-system.md`) con una página de muestra local. Debe cubrir:
- Colores y su uso, a partir de la marca: guinda `#7B011A` y crema `#F6F6CD`.
- Letras y tamaños, espaciado, bordes y sombras.
- Componentes:
  - Botones, campos, selectores y pestañas.
  - Tarjeta de producto del POS, carrito y tabla o tarjeta de pedido.
  - Etiquetas de estado de pago y de entrega.
  - Ventanas, avisos y números de reporte.
  - Esqueletos y spinner.
- Estados de cada componente: normal, encima, enfocado, deshabilitado, error y cargando.

## 6. Arquitectura

Astro deja de ser solo estático: corre como servidor de Node con su adaptador. La web pública sigue prerenderizada; las páginas de `/panel` se arman en el servidor en cada visita.

Capas, y cada una solo llama a la de abajo:

1. **Pantallas** (`src/pages/panel/`, `src/components/panel/`): solo muestran; no tocan la base de datos. Las partes interactivas (POS, lista de pedidos, reportes, productos, usuarios) son islas de React dentro de las páginas de Astro. Su estado vive en stores de Zustand (`src/components/panel/stores/`).
   - **Cambios instantáneos:** cada acción del usuario cambia el store al momento y luego llama a la acción del servidor. Si el servidor la rechaza, el store vuelve al estado anterior y sale un aviso con el motivo.
   - **Tras confirmar:** el store se queda con lo que devuelve el servidor (número de pedido, totales, historial), para no mostrar datos inventados.
2. **Entrada** (`src/middleware.ts`, `src/actions/`, `src/pages/api/`): revisa sesión y rol, y valida con Zod. Las acciones de Astro cubren los formularios; la exportación es una ruta de API.
3. **Negocio** (`src/server/`): reglas en TypeScript sin dependencias de Astro: totales, cajas, cierre, permisos por rol, la regla del mismo día y los reportes. Si un día se agrega Hono u otra API, usa estas mismas funciones.
4. **Datos** (`src/server/db/`): Drizzle sobre Postgres. Es el único código que hace consultas.

El permiso se revisa en la entrada y otra vez en el negocio.

**Librerías:** `@astrojs/node`, `@astrojs/react` y Zustand, Drizzle ORM y drizzle-kit, Better Auth y una librería para escribir `.xlsx` en el servidor. Las versiones se fijan en el plan, compatibles con Astro 7.5.2.

## 7. Seguridad

- Postgres solo es accesible desde la red interna de Docker.
- Contraseñas cifradas por Better Auth, con un mínimo de 10 caracteres.
- Sesión en cookie `HttpOnly`, `Secure` y `SameSite=Lax`, que vence a los 7 días sin uso.
- Límite de intentos de inicio de sesión.
- Protección de origen en acciones y API (CSRF).
- Toda entrada validada con Zod en el servidor; consultas siempre por Drizzle, sin SQL armado a mano con texto del usuario.
- Secretos (`DATABASE_URL`, `BETTER_AUTH_SECRET`) solo como variables de entorno, nunca en el repo.
- HTTPS en el despliegue.
- Historial de cambios en `order_events`.
- DNI opcional, porque es un dato personal (Ley 29733). Solo lo ven usuarios con sesión.
- Antes de publicar, revisión de seguridad de todo el código.

## 8. Despliegue

- `docker-compose.yml` con `app` (imagen de la app Astro) y `db` (Postgres con volumen). Para desarrollo, el mismo compose con Postgres local.
- Las migraciones de Drizzle se aplican al arrancar `app`.
- **GitHub Actions:** en cada PR corren las pruebas y se construye la imagen.
- **El despliegue al servidor del usuario** es un paso aparte al final, y solo después de explicar los cambios y recibir un sí explícito.
- **Copias de seguridad:** no entran en esta etapa. Se decide al desplegar si se usan las del proveedor o una copia fuera del servidor. Mientras no exista, los datos viven en un solo disco.

## 9. Pruebas

- **Vitest, negocio:**
  - Totales.
  - Precio cobrado distinto al de lista.
  - Cajas que no suman su tamaño (rechazo).
  - Más de 1 topping (rechazo).
  - Cierre.
  - La regla del mismo día en hora de Lima, incluso cerca de la medianoche.
  - Reportes con anulados.
  - Stores de Zustand: el cambio se ve antes de que responda el servidor y se revierte si falla.
- **Vitest con Postgres de prueba, permisos:** por cada rol, cada acción prohibida de la sección 3 es rechazada, y un usuario desactivado ya no puede actuar.
- **Playwright, flujo completo:**
  1. Ventas entra.
  2. Registra un pedido con un sabor, un rol armado y una caja.
  3. Lo marca pagado y entregado.
  4. El admin entra, ve el reporte y descarga el Excel con las dos hojas.
  - Con la red lenta, cada vista muestra su esqueleto y ninguna muestra el texto «Cargando».
- Las pruebas actuales de la web siguen pasando, y la web pública sigue saliendo prerenderizada.
