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
const chispa = (n: number, x: number, y: number, s: number, r: number) => piece('chispas-chocolate', n, x, y, s, r);
const fresa = (n: number, x: number, y: number, s: number, r: number) => piece('fresa', n, x, y, s, r);
const pecana = (n: number, x: number, y: number, s: number, r: number) => piece('pecana', n, x, y, s, r);
const arandano = (n: number, x: number, y: number, s: number, r: number) => piece('arandano', n, x, y, s, r);
const durazno = (n: number, x: number, y: number, s: number, r: number) => piece('durazno', n, x, y, s, r);
const colores = (n: number, x: number, y: number, s: number, r: number) => piece('chispas-colores', n, x, y, s, r);

// Opciones reales de «Arma tu rol» (la carta de ella). Las descripciones de los sabores aún están por confirmar.
// Los «Exclusivos» suman S/ 2.50; los toppings van incluidos, uno por rol.
export const catalog: Catalog = {
  isSample: true,
  baseRollPrice: 1600,
  maxToppings: 1,
  fillings: [
    {
      id: 'canela',
      name: 'Solo canela',
      price: 0,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#d9a066,#a8662f 55%,#7a4219)',
      layer: '/builder/base.webp',
    },
    {
      id: 'chocolate',
      name: 'Chocolate',
      price: 0,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#5a2f22,#2a0f08 55%,#140603)',
      layer: '/builder/fill-chocolate.webp',
      piped: '/builder/inyectado-chocolate.webp',
      bag: '/builder/manga-chocolate.webp',
    },
    {
      id: 'manjar',
      name: 'Manjar',
      price: 0,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#e8b567,#c98a3a 55%,#a5681f)',
      layer: '/builder/fill-manjar.webp',
      piped: '/builder/inyectado-manjar.webp',
      bag: '/builder/manga-manjar.webp',
    },
    {
      id: 'manzana',
      name: 'Compota de manzana',
      price: 0,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#d99a4a,#b46909 55%,#7f4306)',
      layer: '/builder/fill-manzana.webp',
      piped: '/builder/inyectado-manzana.webp',
      bag: '/builder/manga-manzana.webp',
    },
    {
      id: 'arandano',
      name: 'Mermelada de arándano',
      price: 0,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#7a3a55,#3a0f20 55%,#1f030d)',
      layer: '/builder/fill-arandano.webp',
      piped: '/builder/inyectado-arandano.webp',
      bag: '/builder/manga-arandano.webp',
    },
    {
      id: 'durazno',
      name: 'Durazno',
      price: 0,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#f5b356,#e58d13 55%,#b8600b)',
      layer: '/builder/fill-durazno.webp',
      piped: '/builder/inyectado-durazno.webp',
      bag: '/builder/manga-durazno.webp',
    },
    {
      id: 'limon',
      name: 'Limón',
      price: 0,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#f8e7a8,#e8c968 55%,#c49a2c)',
      layer: '/builder/fill-limon.webp',
      piped: '/builder/inyectado-limon.webp',
      bag: '/builder/manga-limon.webp',
    },
    {
      id: 'avellana',
      name: 'Crema de avellana',
      price: 0,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#ead3b5,#d0ac82 55%,#a87a4c)',
      layer: '/builder/fill-avellana.webp',
      piped: '/builder/inyectado-avellana.webp',
      bag: '/builder/manga-avellana.webp',
    },
    {
      id: 'nutella',
      name: 'Nutella',
      price: 250,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#9a6a48,#5c3420 55%,#33190c)',
      layer: '/builder/fill-nutella.webp',
      piped: '/builder/inyectado-nutella.webp',
      bag: '/builder/manga-nutella.webp',
    },
    {
      id: 'lucuma',
      name: 'Manjar de lúcuma',
      price: 250,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#ecbd7e,#d39645 55%,#a86a22)',
      layer: '/builder/fill-lucuma.webp',
      piped: '/builder/inyectado-lucuma.webp',
      bag: '/builder/manga-lucuma.webp',
    },
    {
      id: 'pistacho',
      name: 'Manjar de pistacho',
      price: 250,
      available: true,
      swatch: 'radial-gradient(circle at 35% 30%,#d6d08f,#ada857 55%,#7b7a2c)',
      layer: '/builder/fill-pistacho.webp',
      piped: '/builder/inyectado-pistacho.webp',
      bag: '/builder/manga-pistacho.webp',
    },
  ],
  covers: [
    {
      id: 'caramelo',
      name: 'Salsa de caramelo',
      price: 0,
      available: true,
      layer: '/builder/caramelo.webp',
      stream: '/builder/caramelo-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#c56d20,#892a01 55%,#741a01)',
      seed: 2.3,
      colors: { base: '#892a01', dark: '#741a01', light: '#c56d20' },
      drips: [
        { x: 173, y: 603, len: 105, w: 58, delay: 750, time: 900 },
        { x: 283, y: 672, len: 74, w: 58, delay: 1120, time: 1130 },
        { x: 418, y: 706, len: 120, w: 58, delay: 790, time: 1150 },
        { x: 588, y: 702, len: 44, w: 58, delay: 1160, time: 1090 },
        { x: 712, y: 665, len: 90, w: 58, delay: 830, time: 1150 },
        { x: 809, y: 601, len: 53, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'chocolate',
      name: 'Salsa de chocolate',
      price: 0,
      available: true,
      layer: '/builder/chocolate.webp',
      stream: '/builder/chocolate-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#865138,#3b1402 55%,#2f1001)',
      seed: 4.6,
      colors: { base: '#3b1402', dark: '#2f1001', light: '#865138' },
      drips: [
        { x: 171, y: 601, len: 103, w: 58, delay: 750, time: 900 },
        { x: 274, y: 668, len: 87, w: 58, delay: 1120, time: 1130 },
        { x: 391, y: 702, len: 125, w: 58, delay: 790, time: 1150 },
        { x: 567, y: 705, len: 53, w: 58, delay: 1160, time: 1090 },
        { x: 701, y: 670, len: 104, w: 58, delay: 830, time: 1150 },
        { x: 800, y: 609, len: 57, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'manjar',
      name: 'Manjar',
      price: 0,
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
      id: 'crocante-manzana',
      name: 'Crocante de manzana',
      price: 0,
      available: true,
      layer: '/builder/crocante-manzana.webp',
      stream: '/builder/crocante-manzana-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#d8a359,#bd720e 55%,#984702)',
      seed: 6.2,
      colors: { base: '#bd720e', dark: '#984702', light: '#d8a359' },
      drips: [
        { x: 171, y: 601, len: 110, w: 58, delay: 750, time: 900 },
        { x: 279, y: 670, len: 88, w: 58, delay: 1120, time: 1130 },
        { x: 413, y: 705, len: 132, w: 58, delay: 790, time: 1150 },
        { x: 591, y: 701, len: 67, w: 58, delay: 1160, time: 1090 },
        { x: 712, y: 665, len: 108, w: 58, delay: 830, time: 1150 },
        { x: 804, y: 606, len: 64, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'tres-leches',
      name: 'Tres leches',
      price: 0,
      available: true,
      layer: '/builder/tres-leches.webp',
      stream: '/builder/tres-leches-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#f3e7d5,#e7d5b5 55%,#c48a49)',
      seed: 8.3,
      colors: { base: '#e7d5b5', dark: '#c48a49', light: '#f3e7d5' },
      drips: [
        { x: 168, y: 598, len: 110, w: 58, delay: 750, time: 900 },
        { x: 275, y: 668, len: 71, w: 58, delay: 1120, time: 1130 },
        { x: 396, y: 703, len: 103, w: 58, delay: 790, time: 1150 },
        { x: 588, y: 702, len: 43, w: 58, delay: 1160, time: 1090 },
        { x: 720, y: 662, len: 76, w: 58, delay: 830, time: 1150 },
        { x: 810, y: 600, len: 45, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'arandano',
      name: 'Mermelada de arándano',
      price: 0,
      available: true,
      layer: '/builder/arandano.webp',
      stream: '/builder/arandano-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#784a64,#390b21 55%,#20010f)',
      seed: 9.7,
      colors: { base: '#390b21', dark: '#20010f', light: '#784a64' },
      drips: [
        { x: 169, y: 599, len: 108, w: 58, delay: 750, time: 900 },
        { x: 284, y: 672, len: 75, w: 58, delay: 1120, time: 1130 },
        { x: 403, y: 704, len: 107, w: 58, delay: 790, time: 1150 },
        { x: 589, y: 702, len: 44, w: 58, delay: 1160, time: 1090 },
        { x: 713, y: 665, len: 82, w: 58, delay: 830, time: 1150 },
        { x: 803, y: 607, len: 52, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'fresa',
      name: 'Mermelada de fresa',
      price: 0,
      available: true,
      layer: '/builder/fresa.webp',
      stream: '/builder/fresa-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#d45347,#ae1009 55%,#860501)',
      seed: 11.4,
      colors: { base: '#ae1009', dark: '#860501', light: '#d45347' },
      drips: [
        { x: 173, y: 603, len: 101, w: 58, delay: 750, time: 900 },
        { x: 279, y: 670, len: 73, w: 58, delay: 1120, time: 1130 },
        { x: 400, y: 703, len: 128, w: 58, delay: 790, time: 1150 },
        { x: 570, y: 705, len: 52, w: 58, delay: 1160, time: 1090 },
        { x: 697, y: 672, len: 90, w: 58, delay: 830, time: 1150 },
        { x: 799, y: 610, len: 44, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'frosting',
      name: 'Frosting de queso crema',
      price: 0,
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
      id: 'avellana',
      name: 'Crema de avellana',
      price: 0,
      available: true,
      layer: '/builder/avellana.webp',
      stream: '/builder/avellana-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#ebc9a8,#d6ac76 55%,#9c5817)',
      seed: 12.8,
      colors: { base: '#d6ac76', dark: '#9c5817', light: '#ebc9a8' },
      drips: [
        { x: 171, y: 601, len: 103, w: 58, delay: 750, time: 900 },
        { x: 281, y: 671, len: 62, w: 58, delay: 1120, time: 1130 },
        { x: 397, y: 703, len: 103, w: 58, delay: 790, time: 1150 },
        { x: 589, y: 702, len: 39, w: 58, delay: 1160, time: 1090 },
        { x: 722, y: 661, len: 82, w: 58, delay: 830, time: 1150 },
        { x: 808, y: 602, len: 49, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'nutella',
      name: 'Nutella',
      price: 250,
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
      id: 'lucuma',
      name: 'Manjar de lúcuma',
      price: 250,
      available: true,
      layer: '/builder/lucuma.webp',
      stream: '/builder/lucuma-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#e0aa76,#c68343 55%,#824007)',
      seed: 14.1,
      colors: { base: '#c68343', dark: '#824007', light: '#e0aa76' },
      drips: [
        { x: 175, y: 605, len: 100, w: 58, delay: 750, time: 900 },
        { x: 285, y: 672, len: 74, w: 58, delay: 1120, time: 1130 },
        { x: 405, y: 704, len: 117, w: 58, delay: 790, time: 1150 },
        { x: 591, y: 701, len: 53, w: 58, delay: 1160, time: 1090 },
        { x: 718, y: 662, len: 97, w: 58, delay: 830, time: 1150 },
        { x: 809, y: 601, len: 57, w: 58, delay: 1200, time: 1050 },
      ],
    },
    {
      id: 'pistacho',
      name: 'Pistacho',
      price: 250,
      available: true,
      layer: '/builder/pistacho.webp',
      stream: '/builder/pistacho-stream.webp',
      swatch: 'radial-gradient(circle at 35% 30%,#d3d181,#a8a939 55%,#7b7a2c)',
      seed: 15.9,
      colors: { base: '#a8a939', dark: '#7b7a2c', light: '#d3d181' },
      drips: [
        { x: 174, y: 604, len: 88, w: 58, delay: 750, time: 900 },
        { x: 278, y: 670, len: 84, w: 58, delay: 1120, time: 1130 },
        { x: 408, y: 704, len: 128, w: 58, delay: 790, time: 1150 },
        { x: 573, y: 704, len: 37, w: 58, delay: 1160, time: 1090 },
        { x: 710, y: 666, len: 94, w: 58, delay: 830, time: 1150 },
        { x: 801, y: 608, len: 51, w: 58, delay: 1200, time: 1050 },
      ],
    },
  ],
  toppings: [
    {
      id: 'chispas-chocolate',
      name: 'Chispas de chocolate',
      price: 0,
      available: true,
      swatch: '#efe2d6 url(/builder/chispas-chocolate-1.webp) center/82% no-repeat',
      gapMs: 70,
      pieces: [
        chispa(1, 345, 470, 62, -20),
        chispa(2, 560, 560, 58, 15),
        chispa(3, 700, 455, 56, 40),
        chispa(4, 420, 585, 60, -10),
        chispa(5, 610, 370, 54, 10),
        chispa(6, 262, 560, 56, 25),
        chispa(7, 735, 560, 54, -30),
        chispa(8, 360, 385, 56, 5),
        chispa(9, 505, 630, 54, 50),
        chispa(10, 480, 430, 58, -35),
        chispa(11, 640, 480, 56, 20),
        chispa(12, 520, 515, 52, -5),
      ],
    },
    {
      id: 'fresas',
      name: 'Fresas',
      price: 0,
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
      id: 'pecanas',
      name: 'Pecanas',
      price: 0,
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
      id: 'arandanos',
      name: 'Arándanos',
      price: 0,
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
      id: 'durazno',
      name: 'Durazno',
      price: 0,
      available: true,
      swatch: '#fde6c8 url(/builder/durazno-2.webp) center/82% no-repeat',
      gapMs: 120,
      pieces: [
        durazno(1, 465, 382, 136, -12),
        durazno(2, 320, 475, 126, 22),
        durazno(3, 632, 442, 130, -30),
        durazno(4, 505, 548, 124, 15),
        durazno(5, 700, 568, 116, 35),
        durazno(6, 352, 600, 118, -20),
      ],
    },
    {
      id: 'chispas-colores',
      name: 'Chispas de colores',
      price: 0,
      available: true,
      swatch: '#f7e4ee url(/builder/chispas-colores-1.webp) center/82% no-repeat',
      gapMs: 70,
      pieces: [
        colores(1, 330, 450, 68, 30),
        colores(2, 470, 382, 64, -15),
        colores(3, 615, 410, 62, 60),
        colores(4, 722, 500, 60, -40),
        colores(5, 560, 522, 66, 10),
        colores(6, 410, 540, 64, -60),
        colores(7, 268, 565, 60, 20),
        colores(8, 642, 600, 62, -25),
        colores(9, 500, 625, 58, 45),
        colores(10, 360, 632, 58, -5),
        colores(11, 585, 342, 56, 80),
        colores(12, 425, 460, 60, -30),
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
      description: 'Bañado en crema de avellana con cacao, untada a mano.',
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
      description: 'Masa con chispas de chocolate, frosting de queso crema y adorno navideño. Solo por temporada.',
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
