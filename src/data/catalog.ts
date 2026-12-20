// Precios en céntimos. Coordenadas de gotas y piezas sobre un lienzo de 1000 x 1000.
export interface Product {
  id: string;
  name: string;
  price: number;
  available: boolean;
}

export interface Drip {
  x: number;
  y: number;
  len: number;
  w: number;
  delay: number;
  time: number;
}

export interface Cover extends Product {
  layer: string;
  stream: string;
  swatch: string;
  seed: number;
  colors: { base: string; dark: string; light: string };
  drips: Drip[];
}

export interface Piece {
  src: string;
  x: number;
  y: number;
  s: number;
  r: number;
}

export interface Topping extends Product {
  swatch: string;
  gapMs: number;
  pieces: Piece[];
}

export interface Flavor extends Product {
  description: string;
  image: string; // nombre de archivo dentro de src/assets/flavors
  featured: boolean;
  shape: 'flower' | 'oval' | 'wave';
  color: string;
}

export interface Catalog {
  isSample: boolean;
  baseRollPrice: number;
  maxToppings: number;
  covers: Cover[];
  toppings: Topping[];
  flavors: Flavor[];
}

const piece = (name: string, n: number, x: number, y: number, s: number, r: number): Piece => ({
  src: `/builder/${name}-${n}.webp`,
  x,
  y,
  s,
  r,
});
const fresa = (n: number, x: number, y: number, s: number, r: number) => piece('fresa', n, x, y, s, r);
const pecana = (n: number, x: number, y: number, s: number, r: number) => piece('pecana', n, x, y, s, r);

// Datos de muestra: reemplazar por los reales antes de publicar.
export const catalog: Catalog = {
  isSample: true,
  baseRollPrice: 1200,
  maxToppings: 3,
  covers: [
    {
      id: 'frosting',
      name: 'Frosting',
      price: 200,
      available: true,
      layer: '/builder/frosting.webp',
      stream: '/builder/frosting-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#fffdf3,#f0e4c4 60%,#dccb9f)',
      seed: 1,
      colors: { base: '#f3e9cf', dark: '#d3bf93', light: '#fffdf3' },
      drips: [
        { x: 167, y: 603, len: 88, w: 58, delay: 750, time: 900 },
        { x: 283, y: 637, len: 88, w: 58, delay: 1120, time: 1130 },
        { x: 405, y: 702, len: 92, w: 58, delay: 790, time: 1150 },
        { x: 572, y: 673, len: 88, w: 58, delay: 1160, time: 1090 },
        { x: 742, y: 623, len: 88, w: 58, delay: 830, time: 1150 },
        { x: 813, y: 548, len: 88, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'nutella',
      name: 'Nutella',
      price: 300,
      available: true,
      layer: '/builder/nutella.webp',
      stream: '/builder/nutella-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#8a5433,#4a2411 55%,#2e1307)',
      seed: 3.4,
      colors: { base: '#4a2411', dark: '#2a1006', light: '#a9704a' },
      drips: [
        { x: 217, y: 545, len: 88, w: 58, delay: 750, time: 900 },
        { x: 312, y: 598, len: 88, w: 58, delay: 1120, time: 1130 },
        { x: 420, y: 660, len: 92, w: 58, delay: 790, time: 1150 },
        { x: 587, y: 598, len: 88, w: 58, delay: 1160, time: 1090 },
        { x: 713, y: 598, len: 88, w: 58, delay: 830, time: 1150 },
        { x: 800, y: 532, len: 88, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      // Colores provisionales hasta la Tarea 5.
      id: 'manjar',
      name: 'Manjar',
      price: 200,
      available: true,
      layer: '/builder/manjar.webp',
      stream: '/builder/manjar-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#e0a867,#b9772f 55%,#8a5420)',
      seed: 5.2,
      colors: { base: '#b9772f', dark: '#8a5420', light: '#e0a867' },
      drips: [],
    },
    {
      id: 'maracumango',
      name: 'Maracumango',
      price: 300,
      available: true,
      layer: '/builder/maracumango.webp',
      stream: '/builder/maracumango-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#ffd86b,#f5a623 55%,#d17f0c)',
      seed: 7.1,
      colors: { base: '#f5a623', dark: '#d17f0c', light: '#ffd86b' },
      drips: [],
    },
  ],
  toppings: [
    {
      id: 'fresas',
      name: 'Fresas',
      price: 300,
      available: true,
      swatch: '#fbe4dc url(/builder/fresa-2.webp) center/82% no-repeat',
      gapMs: 130,
      pieces: [
        fresa(1, 470, 375, 150, -8),
        fresa(4, 330, 455, 132, 14),
        fresa(2, 625, 430, 138, 10),
        fresa(5, 505, 520, 140, -20),
        fresa(3, 690, 560, 122, 24),
      ],
    },
    {
      id: 'arandanos',
      name: 'Arándanos',
      price: 300,
      available: true,
      swatch: '#dfe3f3',
      gapMs: 100,
      pieces: [],
    },
    {
      id: 'pecanas',
      name: 'Pecanas',
      price: 300,
      available: true,
      swatch: '#f3dfc0 url(/builder/pecana-1.webp) center/82% no-repeat',
      gapMs: 65,
      pieces: [
        pecana(1, 395, 345, 92, 10),
        pecana(3, 560, 330, 70, -15),
        pecana(5, 265, 545, 70, 30),
        pecana(4, 400, 565, 72, 0),
        pecana(2, 600, 590, 94, 60),
        pecana(6, 735, 470, 66, 20),
        pecana(7, 560, 455, 62, 45),
        pecana(8, 405, 455, 62, -30),
        pecana(9, 300, 625, 62, 12),
        pecana(10, 480, 640, 62, 0),
        pecana(11, 655, 345, 34, 0),
        pecana(12, 345, 520, 28, 0),
        pecana(11, 545, 610, 30, 90),
        pecana(12, 700, 640, 28, 40),
      ],
    },
    {
      id: 'oreo',
      name: 'Oreo',
      price: 300,
      available: true,
      swatch: '#2b2b2b',
      gapMs: 100,
      pieces: [],
    },
  ],
  flavors: [
    {
      id: 'chocolucuma',
      name: 'Chocolúcuma',
      price: 1500,
      available: true,
      featured: true,
      description: 'Rol suave con crema de lúcuma y chocolate. Dulce, tostado y muy peruano.',
      image: 'chocolucuma.webp',
      shape: 'flower',
      color: '#C98B2B',
    },
    {
      id: 'tres-leches',
      name: 'Tres leches',
      price: 1500,
      available: true,
      featured: true,
      description: 'El clásico postre hecho rol: suave, lechoso y con canela por encima.',
      image: 'tres-leches.webp',
      shape: 'oval',
      color: '#F5859B',
    },
    {
      id: 'pie-de-limon',
      name: 'Pie de limón',
      price: 1500,
      available: true,
      featured: true,
      description: 'Crema cítrica de limón sobre un rol esponjoso. Fresco y con contraste.',
      image: 'pie-de-limon.webp',
      shape: 'wave',
      color: '#FDD555',
    },
    {
      id: 'fresas-con-manjar',
      name: 'Fresas con manjar',
      price: 1500,
      available: true,
      featured: true,
      description: 'Manjar cremoso y fresas frescas sobre un rol recién horneado.',
      image: 'fresas-con-manjar.webp',
      shape: 'flower',
      color: '#F5859B',
    },
    {
      id: 'mocaccino',
      name: 'Mocaccino',
      price: 1500,
      available: true,
      featured: true,
      description: 'Café y chocolate en un rol tibio. Para quienes aman lo intenso.',
      image: 'mocaccino.webp',
      shape: 'oval',
      color: '#8ED0CF',
    },
  ],
};
