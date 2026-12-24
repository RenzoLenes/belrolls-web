# Belrolls: design system del panel

Fecha: 2026-12-23. Estado: estilo «C · Barra guinda» elegido el 2026-12-23 entre tres propuestas.

Rige todas las pantallas bajo `/panel`. La web pública conserva su propio estilo. Los valores de abajo son los que se vieron en la página de comparación (`.superpowers/design/panel-styles/index.html`, estilo C). Si este documento y esa página no coinciden, manda este documento.

## 1. Principios

- **Herramienta de trabajo con cara de Belrolls.** La marca va en el menú, el logo, los títulos y el guinda de los botones principales. El resto queda claro y tranquilo para trabajar horas.
- **Todo se toca con el dedo.** Ningún objetivo táctil mide menos de 44 × 44 px.
- **Cambios instantáneos.** La pantalla responde al toque y el servidor confirma después. Si falla, se revierte y se avisa (spec del panel, sección 6).
- **Nunca «Cargando...».** Hay esqueleto o spinner (sección 7).
- **Contraste AA.** Texto normal a 4.5:1 o más y texto grande a 3:1 o más.

## 2. Colores

Se definen como variables CSS en `src/styles/panel.css`, con el prefijo `--p-`.

| Variable | Valor | Uso |
|---|---|---|
| `--p-bg` | `#FBF9E1` | Fondo del contenido |
| `--p-surface` | `#FFFFFF` | Tarjetas, tablas, carrito, ventanas, campos |
| `--p-surface-2` | `#F6F6CD` | Fondo de fotos de producto, pestañas, controles de cantidad |
| `--p-text` | `#3A0912` | Texto principal |
| `--p-text-2` | `#7A5A55` | Texto secundario, etiquetas de tabla, precios en tarjeta |
| `--p-border` | `#EDE9C8` | Bordes y divisores |
| `--p-primary` | `#7B011A` | Botón principal, contador, paso actual, foco |
| `--p-primary-hover` | `#5F0014` | Botón principal encima o presionado |
| `--p-on-primary` | `#FFFFFF` | Texto sobre guinda |
| `--p-side-bg` | `#5E0013` | Menú lateral (laptop) y barra superior (celular) |
| `--p-side-text` | `#F6F6CD` | Texto e íconos del menú; logo |
| `--p-side-active-bg` | `#F6F6CD` | Opción activa del menú |
| `--p-side-active-text` | `#7B011A` | Texto de la opción activa |
| `--p-ok` / `--p-ok-bg` | `#1E7A4C` / `#E3F3EA` | Pagado, entregado, cliente encontrado |
| `--p-warn` / `--p-warn-bg` | `#8A5A00` / `#FDF0CF` | Pago pendiente, por entregar |
| `--p-info` / `--p-info-bg` | `#1F5F99` / `#E2EEFA` | En camino |
| `--p-danger` / `--p-danger-bg` | `#B3261E` / `#FBE4E2` | Errores, anular |
| `--p-muted-bg` | `#ECEBE8` | Anulado |
| `--p-skel` / `--p-skel-shine` | `#F1EED3` / `#FDFBEA` | Esqueletos |

El guinda nunca se usa para un error: los errores van en `--p-danger`.

## 3. Letras

Bagel Fat One y Figtree, las mismas de la web (`@fontsource`). Borel no se usa en el panel.

| Rol | Letra | Tamaño / alto de línea | Peso |
|---|---|---|---|
| Título de página | Bagel Fat One | 30/33 px (celular 24/28) | 400 |
| Número de reporte | Bagel Fat One | 30 px (celular 24) | 400, cifras tabulares |
| Título de tarjeta o ventana | Figtree | 17–19 px | 700 |
| Texto | Figtree | 15/22 px | 400 |
| Etiqueta de campo | Figtree | 13 px | 600 |
| Encabezado de tabla y de sección | Figtree | 12–13 px, mayúsculas, espaciado 0.06–0.08 em | 700 |
| Secundario y ayudas | Figtree | 13–14 px | 400–500 |

Los montos siempre llevan el formato `S/ 1,234.50`, con cifras tabulares en tablas y totales.

## 4. Espacio, bordes y sombras

- **Espaciado** en pasos de 4 px: 4, 8, 12, 16, 20, 24, 32 y 40. El contenido tiene un margen de 26 × 30 px en la laptop y de 18 × 16 px en el celular.
- **Bordes:**
  - Radio de 18 px en tarjetas, carrito y ventanas.
  - Radio de 12 px en campos, fotos y menú.
  - Radio total (píldora) en botones, pestañas, etiquetas y chips.
- **Línea:** 1 px `--p-border` en superficies y 1.5 px en campos.
- **Sombra:** `0 8px 24px rgba(94,0,19,.08)` en tarjetas. Los avisos llevan una sombra más fuerte, `0 10px 30px rgba(0,0,0,.2)`.

## 5. Estructura

- **Laptop (más de 760 px):**
  - Menú lateral fijo de 232 px, en `--p-side-bg`, con el logo en crema arriba, las opciones con ícono de 20 px y el usuario abajo (iniciales, nombre y rol).
  - El menú muestra solo las opciones del rol.
- **Celular (760 px o menos):**
  - Barra superior guinda con el logo y las iniciales, que abren el menú.
  - Los productos van en 2 columnas.
  - El carrito se vuelve una barra fija abajo con el total y «Continuar», y se despliega al tocarla.
  - Las tablas se vuelven tarjetas.
  - Los números de reporte van en 2 columnas.
- **Íconos:** de trazo de 2 px, redondeados (Lucide).

## 6. Componentes

Cada componente tiene estos estados: normal, encima, presionado, enfocado (anillo de 3 px de `--p-primary` al 45 %, separado 2 px), deshabilitado (opacidad 45 %), error y cargando.

- **Botón:** 44 px de alto (50 px en el principal de cada paso), en forma de píldora.
  - **Variantes:**
    - Principal: guinda.
    - Secundario: blanco con borde.
    - Fantasma: texto guinda.
    - Peligro: `--p-danger-bg` con texto `--p-danger`.
  - **Al cargar:** muestra el spinner junto a un texto que dice qué hace («Registrando»). Queda bloqueado para no enviar dos veces.
- **Campo:** 44 px, con la etiqueta arriba y una ayuda o el error abajo. Al enfocar, el borde va guinda con un halo suave; con error, el borde va en `--p-danger` y el mensaje explica cómo arreglarlo.
- **Pestañas:** píldora con fondo `--p-surface-2`. La pestaña activa va en blanco con una sombra leve.
- **Tarjeta de producto:** la foto cuadrada sobre `--p-surface-2`, el nombre, el precio y la etiqueta «Exclusivo» si aplica. Al tocarla se achica un instante (escala 0.97) y aparece el contador guinda arriba a la derecha.
- **Carrito:** líneas con el nombre, el subtotal y un control de cantidad (− cantidad +), y abajo el total y «Continuar · S/ total». El precio cobrado se edita desde la línea.
- **Chip:** para elegir opciones del rol armado y sabores de caja. Elegido: borde guinda y fondo guinda al 8 %. El precio extra va en pequeño («+2.50»).
- **Etiqueta de estado:** píldora con un punto de color:

  | Estado | Color |
  |---|---|
  | Pago pendiente, Por entregar | warn |
  | Pagado, Entregado | ok |
  | En camino | info |
  | Anulado | muted, tachado y sin punto |

- **Tabla de pedidos** (laptop) y **tarjeta de pedido** (celular): número, cliente con zona y resumen, total, las dos etiquetas y acciones rápidas. Las acciones muestran solo el siguiente paso posible.
- **Número de reporte:** tarjeta con una etiqueta arriba y la cifra en Bagel Fat One, con una variación opcional en `--p-ok`.
- **Ventana:** tarjeta de 460 px como máximo, con título, subtítulo, contenido y un pie con el total y la acción. En el celular ocupa la parte de abajo de la pantalla.
- **Aviso:** fondo `#1F1B1A`, texto blanco, ícono de color (verde si salió bien, rojo si falló) y una acción opcional («Copiar resumen», «Reintentar»). Se va solo a los 5 s, salvo los de error, que esperan a que el usuario los cierre.
- **Pasos del POS:** círculos numerados unidos por una línea. El paso actual va en guinda. En el celular solo se ven los números.

## 7. Carga

- **Esqueleto** cuando una vista o una parte de ella espera datos:
  - Imita la forma real: tarjetas de producto, filas de tabla, números de reporte y el detalle del pedido.
  - Usa un brillo que pasa de izquierda a derecha en 1.3 s, con `--p-skel` y `--p-skel-shine`.
  - Cada página de `/panel` tiene su esqueleto.
- **Actualizar lo que ya se ve** (cambiar un filtro de Pedidos o el rango de Reportes): no se borra para dibujar un esqueleto. Si la respuesta tarda más de 150 ms, la vista baja a 45 % de opacidad con un círculo girando encima; al llegar, lo nuevo entra con un fundido. Si llega antes, no se atenúa nada. Lo hace `Refreshing` del kit.
- **Spinner** (círculo de 18 px dentro de botones y de 34 px suelto) solo donde no cabe un esqueleto: botones que envían, la descarga del Excel o el cambio de una sola etiqueta.
- **Prohibido:** el texto «Cargando...», los tres puntitos y las pantallas en blanco. Una prueba de Playwright con la red lenta lo verifica.
- **Movimiento reducido:** con `prefers-reduced-motion`, el brillo y el giro se cambian por un parpadeo suave de opacidad.

## 7.1 Transiciones

- **Nada cambia de golpe.** Lo nuevo entra con un fundido de 0.22 s (opacidad desde 35 % y 4 px hacia arriba).
- **Pasos del POS y ver ↔ editar un pedido:** cada vista entra con ese fundido. La primera vez que se abre la página, no.
- **Ventanas:** el fondo se oscurece en 0.18 s y la ventana sube 10 px. En el celular sube desde el borde de abajo.
- **Cambio de sección** (Chrome, Edge y Safari, con `@view-transition`): el contenido se funde y la barra de arriba y el menú se quedan quietos. Firefox navega como siempre.
- **Movimiento reducido:** con `prefers-reduced-motion` no hay fundidos ni transición entre secciones.

## 8. Implementación

- Las variables viven en `src/styles/panel.css`, que solo cargan las páginas de `/panel`.
- Los componentes de React viven en `src/components/panel/ui/`: `Button`, `Field`, `Tabs`, `ProductTile`, `Chip`, `StatusBadge`, `Dialog`, `Toast`, `Skeleton`, `Spinner`, `Refreshing` y `StatCard`. Las pantallas solo usan estos componentes y no definen colores propios.
- Los textos visibles van en español y los nombres de componentes y archivos en inglés (regla del repo).
