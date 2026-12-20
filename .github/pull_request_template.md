<!--
Plantilla general: código o diseño.
¿Solo cambias precios, sabores, temporadas o fotos? Usa la plantilla de datos:
agrega ?template=datos.md al final de la dirección del pull request.
-->

## Qué cambia y por qué

<!-- Dos o tres líneas. Qué se ve distinto para el cliente y por qué hacía falta. -->

## Capturas

<!-- Antes y después. Borra las filas que no apliquen. -->

| | Antes | Después |
|---|---|---|
| Celular (390 px) | | |
| Computadora (1440 px) | | |

## Cómo se probó

- [ ] `pnpm check` sin errores
- [ ] `pnpm test` en verde
- [ ] `pnpm test:e2e` en verde
- [ ] Probado a mano en un celular (ideal: dentro de Instagram)

## Antes de publicar

<!-- Solo si el cambio toca precios, productos, fechas o datos de la tienda. -->

- [ ] `pnpm check:launch` revisado: lo que falla es solo lo que todavía falta confirmar
- [ ] No queda «Precios de muestra» por error (o sí debe quedar, porque los datos aún son de muestra)
