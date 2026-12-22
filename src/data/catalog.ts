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

export interface Filling extends Product {
  swatch: string;
  layer: string; // rol base con ese relleno en la espiral
  piped?: string; // el mismo rol con el copito que deja la manga encima (imagen final)
  bag?: string; // manga pastelera con ese relleno; sin manga el relleno no se inyecta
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
  fillings: Filling[]; // el primero es el incluido en el precio base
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
const arandano = (n: number, x: number, y: number, s: number, r: number) => piece('arandano', n, x, y, s, r);
const oreo = (n: number, x: number, y: number, s: number, r: number) => piece('oreo', n, x, y, s, r);

// Datos de muestra: reemplazar por los reales antes de publicar.
export const catalog: Catalog = {
  isSample: true,
  baseRollPrice: 1600,
  maxToppings: 3,
  fillings: [
    {
      id: 'canela',
      name: 'Canela clásica',
      price: 0,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#d9a066,#a8662f 55%,#7a4219)',
      layer: '/builder/base.webp',
    },
    {
      id: 'nutella',
      name: 'Nutella',
      price: 300,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#9a6a48,#5c3420 55%,#33190c)',
      layer: '/builder/fill-nutella.webp',
      piped: '/builder/inyectado-nutella.webp',
      bag: '/builder/manga-nutella.webp',
    },
    {
      id: 'manjar',
      name: 'Manjar',
      price: 200,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#e8b567,#c98a3a 55%,#a5681f)',
      layer: '/builder/fill-manjar.webp',
      piped: '/builder/inyectado-manjar.webp',
      bag: '/builder/manga-manjar.webp',
    },
    {
      id: 'chocolate',
      name: 'Chocolate',
      price: 300,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#5a2f22,#2a0f08 55%,#140603)',
      layer: '/builder/fill-chocolate.webp',
      piped: '/builder/inyectado-chocolate.webp',
      bag: '/builder/manga-chocolate.webp',
    },
  ],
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
      id: 'manjar',
      name: 'Manjar',
      price: 200,
      available: true,
      layer: '/builder/manjar.webp',
      stream: '/builder/manjar-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#dfa763,#b56713 55%,#8a4a0b)',
      seed: 5.2,
      colors: { base: '#b56713', dark: '#8a4a0b', light: '#dfa763' },
      drips: [
        { x: 165, y: 612, len: 88, w: 58, delay: 750, time: 900 },
        { x: 277, y: 650, len: 88, w: 58, delay: 1120, time: 1130 },
        { x: 400, y: 730, len: 92, w: 58, delay: 790, time: 1150 },
        { x: 585, y: 667, len: 88, w: 58, delay: 1160, time: 1090 },
        { x: 717, y: 667, len: 88, w: 58, delay: 830, time: 1150 },
        { x: 810, y: 562, len: 88, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'maracumango',
      name: 'Maracumango',
      price: 300,
      available: true,
      layer: '/builder/maracumango.webp',
      stream: '/builder/maracumango-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#ffd86b,#f2a60a 55%,#d17f0c)',
      seed: 7.1,
      colors: { base: '#f2a60a', dark: '#d17f0c', light: '#ffd86b' },
      drips: [
        { x: 165, y: 611, len: 88, w: 58, delay: 750, time: 900 },
        { x: 290, y: 647, len: 88, w: 58, delay: 1120, time: 1130 },
        { x: 405, y: 716, len: 92, w: 58, delay: 790, time: 1150 },
        { x: 575, y: 684, len: 88, w: 58, delay: 1160, time: 1090 },
        { x: 735, y: 632, len: 88, w: 58, delay: 830, time: 1150 },
        { x: 810, y: 570, len: 88, w: 58, delay: 1200, time: 1050 },
      ],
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
      swatch: '#dfe3f3 url(/builder/arandano-1.webp) center/82% no-repeat',
      gapMs: 100,
      pieces: [
        arandano(1, 310, 470, 66, 10),
        arandano(2, 390, 575, 62, -20),
        arandano(3, 520, 595, 66, 30),
        arandano(4, 640, 545, 64, 0),
        arandano(5, 705, 435, 62, 15),
        arandano(6, 600, 352, 60, -10),
        arandano(7, 340, 385, 62, 40),
        arandano(8, 250, 540, 60, 5),
        arandano(9, 745, 565, 58, -25),
        arandano(10, 470, 520, 60, 20),
      ],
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
      swatch: '#e9e4dc url(/builder/oreo-1.webp) center/82% no-repeat',
      gapMs: 100,
      pieces: [
        oreo(1, 345, 490, 116, -20),
        oreo(2, 580, 560, 112, 15),
        oreo(3, 712, 458, 102, 40),
        oreo(4, 410, 580, 108, -10),
        oreo(5, 615, 368, 84, 10),
        oreo(6, 245, 570, 88, 25),
        oreo(7, 735, 565, 86, -30),
        oreo(8, 352, 393, 82, 5),
        oreo(9, 510, 630, 80, 50),
        oreo(10, 345, 615, 64, -15),
        oreo(11, 505, 515, 34, 0),
        oreo(12, 285, 440, 30, 0),
      ],
    },
  ],
  // La carta de ella: Favoritos a S/16 y Exclusivos a S/21. Descripciones por confirmar con ella.
  flavors: [
    {
      id: 'chocolate-caramelo',
      name: 'Chocolate con salsa de caramelo',
      price: 1600,
      available: true,
      featured: false,
      description: 'Cubierto de fudge de chocolate y bañado en salsa de caramelo.',
      image: 'chocolate-caramelo.png',
      shape: 'flower',
      color: '#E0A955',
    },
    {
      id: 'chispas-fudge',
      name: 'Chispas de chocolate con fudge',
      price: 1600,
      available: true,
      featured: false,
      description: 'Fudge de chocolate y chispas de chocolate sobre un rol suave.',
      image: 'chispas-fudge.png',
      shape: 'oval',
      color: '#F5859B',
    },
    {
      id: 'manjar-chocolate',
      name: 'Manjar con chocolate',
      price: 1600,
      available: true,
      featured: false,
      description: 'Manjar cremoso con hilos de salsa de chocolate.',
      image: 'manjar-chocolate.png',
      shape: 'wave',
      color: '#FDD555',
    },
    {
      id: 'crocante-manzana',
      name: 'Crocante de manzana',
      price: 1600,
      available: true,
      featured: false,
      description: 'Compota de manzana con un crocante dorado por encima.',
      image: 'crocante-manzana.png',
      shape: 'flower',
      color: '#8ED0CF',
    },
    {
      id: 'fresas-con-manjar',
      name: 'Fresas con manjar',
      price: 1600,
      available: true,
      featured: true,
      description: 'Manjar cremoso y fresas frescas sobre un rol recién horneado.',
      image: 'fresas-con-manjar.png',
      shape: 'oval',
      color: '#E0A955',
    },
    {
      id: 'tres-leches',
      name: 'Tres leches',
      price: 1600,
      available: true,
      featured: true,
      description: 'El clásico postre hecho rol: suave, lechoso y con canela por encima.',
      image: 'tres-leches.png',
      shape: 'wave',
      color: '#F5859B',
    },
    {
      id: 'pecanas-caramelo',
      name: 'Pecanas con salsa de caramelo',
      price: 1600,
      available: true,
      featured: false,
      description: 'Salsa de caramelo y pecanas tostadas.',
      image: 'pecanas-caramelo.png',
      shape: 'flower',
      color: '#FDD555',
    },
    {
      id: 'arandano',
      name: 'Arándano',
      price: 1600,
      available: true,
      featured: false,
      description: 'Mermelada de arándano con arándanos frescos.',
      image: 'arandano.png',
      shape: 'oval',
      color: '#8ED0CF',
    },
    {
      id: 'clasico',
      name: 'Clásico',
      price: 1600,
      available: true,
      featured: true,
      description: 'Canela y frosting de queso crema. El de siempre.',
      image: 'clasico.png',
      shape: 'wave',
      color: '#E0A955',
    },
    {
      id: 'avellana',
      name: 'Avellana',
      price: 1600,
      available: true,
      featured: false,
      description: 'Crema de avellana con avellanas tostadas.',
      image: 'avellana.png',
      shape: 'flower',
      color: '#F5859B',
    },
    {
      id: 'navidad',
      name: 'Versión Navidad',
      price: 2100,
      available: true,
      featured: false,
      description: 'Nuestra edición de Navidad, solo por temporada.',
      image: 'navidad.png',
      shape: 'oval',
      color: '#FDD555',
    },
    {
      id: 'nutella',
      name: 'Nutella',
      price: 2100,
      available: true,
      featured: false,
      description: 'Bañado en Nutella, para los que no se resisten.',
      image: 'nutella.png',
      shape: 'wave',
      color: '#8ED0CF',
    },
    {
      id: 'fresas-nutella',
      name: 'Fresas con Nutella',
      price: 2100,
      available: true,
      featured: false,
      description: 'Nutella y fresas frescas.',
      image: 'fresas-nutella.png',
      shape: 'flower',
      color: '#E0A955',
    },
    {
      id: 'chocolucuma',
      name: 'Lúcuma con chocolate',
      price: 2100,
      available: true,
      featured: true,
      description: 'Rol suave con crema de lúcuma y chocolate. Dulce, tostado y muy peruano.',
      image: 'chocolucuma.png',
      shape: 'oval',
      color: '#F5859B',
    },
    {
      id: 'pistacho',
      name: 'Pistacho',
      price: 2100,
      available: true,
      featured: true,
      description: 'Crema de pistacho con pistachos picados.',
      image: 'pistacho.png',
      shape: 'wave',
      color: '#FDD555',
    },
  ],
};
