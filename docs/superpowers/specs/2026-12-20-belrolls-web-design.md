# Belrolls: web para vender roles de canela

Fecha: 2026-12-20. Estado: aprobada el 2026-12-20.

## 1. Objetivo

Que alguien que llega desde Instagram (@belrolls) arme su rol o elija un sabor de la casa, junte su pedido y lo mande por WhatsApp ya escrito, sin que ella tenga que preguntar sabor, cantidad ni día.

**Funciona si:**
- Se puede completar un pedido desde el celular en menos de 2 minutos.
- El mensaje que recibe ella trae todo: roles, cantidades, total, día de entrega, nombre y distrito.
- La portada pesa menos de 1,5 MB y se ve completa en menos de 2,5 s con 4G.

**Fuera de esta versión:** pago en línea, cuentas de cliente, panel de administración, control de stock y seguimiento del pedido.

## 2. Marca

| Elemento | Valor |
|---|---|
| Guinda | `#7B011A` (fondos fuertes, texto sobre crema) |
| Crema | `#F6F6CD` (fondo claro, texto sobre guinda) |
| Crema oscuro | `#EEF1BC` (dibujos de fondo) |
| Rosado | `#F5859B`, solo como acento en el menú |
| Titulares | Bagel Fat One |
| Cursiva | Borel, la más parecida al logo; una o dos palabras por titular |
| Texto | Figtree |

Los celestes y amarillos de la marca anterior aparecen únicamente como fondo de las formas del menú. El logo actual es un recorte de un post: se reemplaza por el original antes de publicar.

## 3. La página

Una sola página con cuatro secciones y un carrito. Referencias en `docs/referencias/`.

### 3.1 Portada (ref. 27829210)
Fondo crema con los dibujos de roles de sus posts. Titular a dos líneas que mezcla letra gruesa y cursiva, con un rol grande tapando parte del texto. Botón principal «Arma tu rol» y enlace secundario «Ver sabores». Abajo, una línea con «Entregas lunes, miércoles y viernes» y «Envío gratis desde 3 roles».

### 3.2 Arma tu rol (ref. 27974512)
Sección a pantalla completa, fondo guinda. Es la prueba aprobada (`prueba/`), con estos pasos:

1. **Cobertura**, obligatoria, una sola: frosting, Nutella, manjar, maracumango.
2. **Toppings**, opcionales, hasta 3: fresa, arándano, pecanas, Oreo.
3. **Listo:** resumen, precio y botón «Agregar al pedido». Este botón reemplaza al envío directo a WhatsApp de la prueba.

Cambios respecto a la prueba:
- El chorro usa una textura generada en vez del degradado dibujado por código.
- Al cambiar de cobertura, los toppings se levantan, cae la nueva cobertura y vuelven a caer.
- Al llegar al máximo de toppings, los demás se desactivan y se explica por qué.
- Lleva el texto «Imagen referencial: cada rol se hornea a mano».

### 3.3 Sabores de la casa (ref. 25939557 y 27851800)
- **Destacado:** un sabor a la vez en grande sobre guinda, con el nombre detrás, flechas, precio y «Agregar». Muestra hasta 5 sabores.
- **Menú:** debajo, sobre crema, todos los sabores disponibles en formas onduladas de colores. El borde entre ambas partes cae como frosting.
- Un sabor no disponible no se muestra.

### 3.4 Cómo pedir y pie
Tres pasos cortos: arma o elige, revisa tu pedido, confirma por WhatsApp. El pie lleva Instagram, WhatsApp y los días de atención.

### 3.5 Pedido
Panel lateral en escritorio y hoja inferior en celular.
- Lista de roles con cantidad editable. Dos roles armados iguales se juntan en una línea.
- Barra de envío: «Te falta 1 rol para el envío gratis». Con menos de 3, dice «El envío se coordina por WhatsApp» y no suma ningún monto.
- Día de entrega: los próximos 3 días válidos entre lunes, miércoles y viernes.
- Nombre y distrito, obligatorios. Dedicatoria, opcional.
- Botón «Pedir por WhatsApp».

El pedido se guarda en el navegador para no perderse al recargar. Si al volver un producto ya no existe, se quita y se avisa.

## 4. Mensaje de WhatsApp

    ¡Hola, Belrolls! Quiero hacer este pedido:

    2 x Rol armado: Nutella con fresas y pecanas (S/ 18.00 c/u)
    1 x Chocolúcuma (S/ 15.00)

    Total: S/ 51.00 + envío gratis
    Entrega: miércoles 23 de diciembre
    Nombre: Ana
    Distrito: Miraflores

Los precios del ejemplo son ilustrativos. El pedido queda confirmado solo cuando ella responde, y la página lo dice junto al botón.

## 5. Arquitectura

Sitio estático en **Astro con TypeScript**, sin servidor ni base de datos. Se eligió sobre Next.js porque casi todo es contenido fijo: solo el armador, el destacado y el pedido necesitan JavaScript. Código en inglés; textos y comentarios en español.

| Unidad | Qué hace | Depende de |
|---|---|---|
| `src/data/catalog.ts` | Coberturas, toppings, sabores, precios, disponibilidad | nada |
| `src/data/store-settings.ts` | WhatsApp, días de entrega, mínimo de envío gratis, horas de anticipación, fechas de cocina | nada |
| `src/lib/pricing.ts` | Precio de un rol y total del pedido | catálogo |
| `src/lib/cart.ts` | Agregar, juntar, cambiar cantidad, guardar y recuperar | pricing |
| `src/lib/delivery.ts` | Próximos días de entrega, en hora de Lima | store-settings |
| `src/lib/whatsapp-message.ts` | Texto del mensaje y enlace | cart, delivery |
| `src/lib/roll-stage.ts` | Escena animada: verter, soltar, levantar, limpiar | nada; recibe elemento y capas |
| `src/components/*.astro` | Secciones de la página | los anteriores |

`roll-stage` no conoce precios ni pedido: solo recibe qué dibujar. Así se puede cambiar el menú sin tocar la animación. Los precios se manejan en céntimos enteros.

Cambiar sabores o precios es editar `catalog.ts` y volver a publicar. Cada cobertura, topping y sabor lleva `available`: en falso, no aparece en la página. El panel para habilitar y deshabilitar queda para una segunda versión y escribirá esos mismos datos. Alojamiento previsto: Cloudflare Pages.

## 6. Imágenes

| Grupo | Origen | Regla |
|---|---|---|
| Rol base, 4 coberturas, 4 toppings, 4 chorros | Codex | Cada cobertura es una edición del mismo rol base; diferencia de silueta menor a 1 % |
| Rol de la portada | Codex, a partir de una foto real | Debe parecerse a lo que ella entrega |
| Sabores de la casa | Fotos reales de ella | Recorte y mejora de resolución con Codex; se compara lado a lado con la original y, si cambia el producto, se descarta |
| Dibujos de fondo | SVG propio | Basado en los trazos de sus posts |

Ya existen y se reutilizan: rol base, frosting, Nutella, fresa y pecanas. Todo se entrega en WebP, con versión para celular. Se mira cada imagen antes de usarla y ella da el visto bueno final.

## 7. Casos límite y accesibilidad

- **Cocina cerrada:** cada temporada tiene fecha desde la que se aceptan pedidos, primera y última entrega. Sin días de entrega válidos se puede mirar y armar, pero el pedido muestra cuándo reabre en vez del botón. Se pueden excluir feriados.
- **Imagen que no carga:** la opción sigue funcionando con su nombre y precio; la escena omite esa capa.
- **WhatsApp no abre:** hay un botón para copiar el mensaje y se muestra el número.
- **Movimiento reducido:** las capas aparecen sin animación.
- **Teclado y lector de pantalla:** todo se puede usar con teclado; los cambios de precio se anuncian; contraste mínimo AA.

## 8. Pruebas

- **Unitarias (Vitest):** precios, unión de roles iguales, recuperación del pedido, días de entrega (cruce de semana, anticipación, cocina cerrada) y mensaje con tildes y cantidades.
- **De punta a punta (Playwright), celular y escritorio:** armar un rol, agregar un sabor, llegar a envío gratis y comprobar el enlace de WhatsApp sin enviarlo.
- **Visuales:** capturas por sección a 390 y 1440 px, revisadas a ojo contra las referencias.

## 9. Datos que debe confirmar ella

La construcción avanza con valores de muestra, visibles como tales. **No se publica** hasta tener:

1. Precio base y precio de cada cobertura y topping.
2. Qué coberturas y toppings ofrece de verdad, y si 3 toppings es un buen máximo.
3. Lista de sabores de la casa con su precio.
4. Con cuánta anticipación recibe pedidos (valor de muestra: 24 horas).
5. Fechas en que la cocina está abierta (dato del post: 21 al 31 de diciembre) y si entrega el viernes 25, Navidad.
6. Logo original y fotos sin texto encima.
7. Visto bueno de que el rol generado se parece al suyo.

El dominio y la publicación se deciden al terminar, con aprobación aparte.
