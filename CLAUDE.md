# Belrolls web

Web pública de Belrolls (roles de canela, Lima) y panel de ventas interno.

## Reglas del repo

- **Toda vista que espera datos por primera vez muestra un esqueleto** con la forma de lo que va a aparecer: tarjetas, filas o números. Si la vista ya tiene datos y se vuelve a pedir (por ejemplo, al cambiar un filtro), no se borra: queda atenuada con un círculo girando (`Refreshing` del kit) y lo nuevo entra con un fundido. Si no tiene sentido un esqueleto, como en un botón que está enviando, se usa un círculo girando (spinner). Nunca un texto «Cargando...» ni tres puntitos.
- **Los cambios de vista son suaves:** fundidos cortos (unos 0,2 s) entre pasos, modos y secciones, nunca un salto de golpe, y todo respeta `prefers-reduced-motion`.
- **El estado de las vistas interactivas del panel vive en stores de Zustand.** Los cambios se ven al instante (actualización optimista): la pantalla cambia primero y el servidor confirma después. Si el servidor rechaza el cambio, se vuelve al estado anterior y se avisa con un mensaje.
- **Idioma:** código, archivos, ramas y commits en inglés. Textos visibles, comentarios, PRs y documentos en español.
- **Montos en céntimos**, siempre enteros.
- **Commits y PRs sin `Co-Authored-By`** ni firma de Claude.
