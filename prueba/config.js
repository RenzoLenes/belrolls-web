// Precios de muestra. Coordenadas sobre un lienzo de 1000 x 1000.
const fresa = (n, x, y, s, r) => ({ src: `capas/fresa-${n}.webp`, x, y, s, r });
const pecana = (n, x, y, s, r) => ({ src: `capas/pecana-${n}.webp`, x, y, s, r });
window.CONFIG = {
  BASE_PRICE: 12,
  COVERS: [
    { id: 'frosting', seed: 1, name: 'Frosting', price: 2, src: 'capas/frosting.webp', color: '#f3e9cf', dark: '#d3bf93', light: '#fffdf3', drips: [{ x: 167, y: 603, len: 88, w: 58, delay: 750, time: 900 }, { x: 283, y: 637, len: 88, w: 58, delay: 1120, time: 1130 }, { x: 405, y: 702, len: 92, w: 58, delay: 790, time: 1150 }, { x: 572, y: 673, len: 88, w: 58, delay: 1160, time: 1090 }, { x: 742, y: 623, len: 88, w: 58, delay: 830, time: 1150 }, { x: 813, y: 548, len: 88, w: 58, delay: 1200, time: 1050 }],
      swatch: 'radial-gradient(circle at 35% 30%,#fffdf3,#f0e4c4 60%,#dccb9f)' },
    { id: 'nutella', seed: 3.4, name: 'Nutella', price: 3, src: 'capas/nutella.webp', color: '#4a2411', dark: '#2a1006', light: '#a9704a', drips: [{ x: 217, y: 545, len: 88, w: 58, delay: 750, time: 900 }, { x: 312, y: 598, len: 88, w: 58, delay: 1120, time: 1130 }, { x: 420, y: 660, len: 92, w: 58, delay: 790, time: 1150 }, { x: 587, y: 598, len: 88, w: 58, delay: 1160, time: 1090 }, { x: 713, y: 598, len: 88, w: 58, delay: 830, time: 1150 }, { x: 800, y: 532, len: 88, w: 58, delay: 1200, time: 1050 }],
      swatch: 'radial-gradient(circle at 35% 30%,#8a5433,#4a2411 55%,#2e1307)' },
  ],
  TOPPINGS: [
    { id: 'fresas', name: 'Fresas', price: 3, swatch: '#fbe4dc url(capas/fresa-2.webp) center/82% no-repeat', gap: 130, pieces: [
      fresa(1, 470, 375, 150, -8), fresa(4, 330, 455, 132, 14), fresa(2, 625, 430, 138, 10), fresa(5, 505, 520, 140, -20), fresa(3, 690, 560, 122, 24),
    ] },
    { id: 'pecanas', name: 'Pecanas', price: 3, swatch: '#f3dfc0 url(capas/pecana-1.webp) center/82% no-repeat', gap: 65, pieces: [
      pecana(1, 395, 345, 92, 10), pecana(3, 560, 330, 70, -15), pecana(5, 265, 545, 70, 30), pecana(4, 400, 565, 72, 0), pecana(2, 600, 590, 94, 60),
      pecana(6, 735, 470, 66, 20), pecana(7, 560, 455, 62, 45), pecana(8, 405, 455, 62, -30), pecana(9, 300, 625, 62, 12), pecana(10, 480, 640, 62, 0),
      pecana(11, 655, 345, 34, 0), pecana(12, 345, 520, 28, 0), pecana(11, 545, 610, 30, 90), pecana(12, 700, 640, 28, 40),
    ] },
  ],
  POUR: { x: 478, y: 395, cx: 490, cy: 470, rx: 376, ry: 232 },
};
