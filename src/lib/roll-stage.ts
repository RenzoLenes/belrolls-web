import type { Cover, Filling, Topping } from '../data/catalog';

// Escena del armador (porte de la prueba aprobada, commit 3758af9). Cada cobertura es una capa que se revela
// con una máscara líquida bajo un chorro; cada topping es un grupo de piezas que caen una
// por una. El relleno entra con una manga pastelera por el centro de la espiral.
// No sabe de precios ni de pedido: solo dibuja lo que le piden.

// Lo que la escena usa de un relleno: la espiral y, si se inyecta, la imagen final y la manga.
export type FillingArt = Pick<Filling, 'layer' | 'piped' | 'bag'>;

export interface RollStage {
  // false si alguna imagen no cargó y la escena quedó como estaba.
  setFilling(filling: FillingArt): Promise<boolean>;
  pour(cover: Cover): Promise<void>;
  drop(topping: Topping): Promise<void>;
  lift(toppingId?: string): Promise<void>;
  clear(): Promise<void>;
}

const NS = 'http://www.w3.org/2000/svg';

// Dónde cae el chorro y hasta dónde se extiende el charco, sobre el lienzo de 1000 × 1000.
const POUR = { x: 478, y: 395, cx: 490, cy: 470, rx: 376, ry: 232 };
// Chorro: la imagen (120 × 800) se recorta arriba de la punta redondeada y se repite en dos
// copias espejadas que bajan; se estira a lo ancho para cubrir el contorno irregular.
const STREAM = { srcW: 120, srcH: 800, cropH: 700, width: 330, speed: 0.95 };
// Manga pastelera (porte de la prueba aprobada «prueba-inyectado»), sobre el mismo lienzo.
// Centro de la espiral, donde entra la boquilla, y cuánto se hunde en el pan.
const INJECT = { x: 476, y: 382, depth: 46 };
// La imagen (420 × 1008, cuadro completo) se dibuja a 210 × 504. La punta medida queda en
// (103.8, 492.5); se ancla unos 5 px más arriba, en la boca de la boquilla, como en la prueba.
const BAG = { w: 210, h: 504, tipX: 103.6, tipY: 487, tilt: 10 };
// Cuánto sube la manga sobre la punta a tamaño completo, ya inclinada (el borde opaco del nudo está
// unas 10 unidades bajo el borde de la imagen) y con el estirón del apretón (hasta 4 %).
const BAG_RISE = 481 * 1.04;
// La manga se achica hasta que entra entera bajo el borde de arriba de la sección, con este aire en px;
// nunca a menos de BAG_MIN_SCALE.
const BAG_MARGIN_PX = 10;
const BAG_MIN_SCALE = 0.4;
// El rol se hincha desde su base.
const PUFF = { x: 495, y: 880 };
// Tiempos en ms: baja, entra, aprieta, sale despacio y se va (unos 2,3 s en total).
const BAG_MS = { enter: 320, insert: 240, squeeze: 950, pull: 480, leave: 280 };
// Volver al rol solo antes de inyectar otro relleno, y al elegir el incluido.
const UNFILL_MS = 250;
const PLAIN_MS = 400;
// Si una imagen tarda más que esto, la escena sigue sin esperarla.
const LOAD_TIMEOUT = 8000;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeIn3 = (t: number) => t * t * t;
const easeInOut3 = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

type Attrs = Record<string, string | number>;
function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, parent?: Element): SVGElementTagNameMap[K] {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, String(attrs[k]));
  if (parent) parent.append(n);
  return n;
}

// Resuelve siempre: true si cargó (o tardó demasiado y se sigue igual), false si falló.
const loads = new Map<string, Promise<boolean>>();
function loadImage(src: string): Promise<boolean> {
  let p = loads.get(src);
  if (!p) {
    p = new Promise<boolean>((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => resolve(true), LOAD_TIMEOUT);
      img.onload = () => {
        clearTimeout(timer);
        resolve(true);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };
      img.src = src;
    });
    loads.set(src, p);
  }
  return p;
}

// Pide las imágenes antes de usarlas para que la primera caída no parpadee.
export function preloadImages(srcs: string[]): void {
  for (const src of srcs) void loadImage(src);
}

let stageCount = 0;

// plain: el rol sin relleno que la página pinta debajo de la escena.
// frame: la caja que recorta la escena (la sección); la manga se achica para no cortarse en su borde.
export function createRollStage(
  svg: SVGSVGElement,
  options: { reducedMotion: boolean; plain: string; frame?: Element },
): RollStage {
  const still = options.reducedMotion;
  const plain = options.plain;
  const prefix = `rs${++stageCount}`;

  const defs = el('defs', {}, svg);
  const goo = el('filter', { id: `${prefix}-goo`, x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
  el('feGaussianBlur', { stdDeviation: 13 }, goo);
  el('feColorMatrix', { values: '1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 22 -9' }, goo);
  const soft = el('filter', { id: `${prefix}-soft`, x: '-60%', y: '-60%', width: '220%', height: '220%' }, defs);
  el('feGaussianBlur', { stdDeviation: 5 }, soft);
  const bagShadow = el('filter', { id: `${prefix}-bag-shadow`, x: '-30%', y: '-30%', width: '160%', height: '180%' }, defs);
  el('feDropShadow', { dx: 0, dy: 16, stdDeviation: 10, 'flood-color': '#3a0a00', 'flood-opacity': 0.45 }, bagShadow);
  const canvas = { filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1000, height: 1000 };
  el('feGaussianBlur', { stdDeviation: 22 }, el('filter', { id: `${prefix}-blur-big`, ...canvas }, defs));
  el('feGaussianBlur', { stdDeviation: 7 }, el('filter', { id: `${prefix}-blur-small`, ...canvas }, defs));
  // El relleno se abre paso por la espiral desde el centro hacia afuera.
  const spreadMask = el('mask', { id: `${prefix}-spread`, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1000, height: 1000 }, defs);
  const spreadE = el('ellipse', { fill: '#fff', filter: `url(#${prefix}-blur-big)`, rx: 0, ry: 0 }, spreadMask);
  // El copito aparece bajo la boquilla mientras sube.
  const dollopMask = el('mask', { id: `${prefix}-dollop`, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1000, height: 1000 }, defs);
  const dollopE = el('ellipse', { fill: '#fff', filter: `url(#${prefix}-blur-small)`, rx: 0, ry: 0 }, dollopMask);
  // La boquilla se esconde al entrar en el pan: solo se ve lo que queda sobre la superficie.
  const above = el('clipPath', { id: `${prefix}-above`, clipPathUnits: 'userSpaceOnUse' }, defs);
  el('rect', { x: -1000, y: -1000, width: 3000, height: 1000 + INJECT.y + 4 }, above);

  // El rol con su relleno va justo sobre la imagen base; la manga, encima; luego coberturas y toppings.
  const fillLayer = el('g', { 'data-fill': '' }, svg);
  const bagLayer = el('g', { 'data-bag': '', 'clip-path': `url(#${prefix}-above)` }, svg);
  const coversLayer = el('g', {}, svg);
  const streamLayer = el('g', {}, svg);
  const topsLayer = el('g', {}, svg);

  const animate = (ms: number, draw: (t: number, elapsed: number) => void) =>
    new Promise<void>((done) => {
      if (still) {
        draw(1, ms);
        done();
        return;
      }
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = clamp((now - t0) / ms);
        draw(t, now - t0);
        if (t < 1) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });

  let maskId = 0;

  // Textura del chorro: dos copias espejadas, una sobre otra, sin la punta redondeada.
  function streamPattern(id: string, src: string, parent: Element) {
    const { srcW, cropH, width } = STREAM;
    const pattern = el(
      'pattern',
      { id, patternUnits: 'userSpaceOnUse', x: POUR.x - width / 2, y: 0, width, height: cropH * 2 },
      parent,
    );
    const copy = (into: Element) => {
      // Dos unidades de más: las copias se solapan y no queda una raya en la unión.
      const crop = el(
        'svg',
        { width, height: cropH + 2, viewBox: `0 0 ${srcW} ${cropH + 2}`, preserveAspectRatio: 'none' },
        into,
      );
      el('image', { href: src, width: srcW, height: STREAM.srcH, preserveAspectRatio: 'none' }, crop);
    };
    copy(pattern);
    copy(el('g', { transform: `translate(0 ${cropH * 2}) scale(1 -1)` }, pattern));
    return pattern;
  }

  // Cambia el relleno. La base de la página (rol de canela) queda debajo y no se mueve: el
  // relleno se dibuja encima. Con manga, primero se vuelve al rol solo y luego se inyecta.
  // Un cambio a la vez: el siguiente espera al anterior y, si ya hay otro más nuevo, no hace nada.
  let shownFill: string | null = null; // imagen a la vista; null = solo el rol de la página
  let fillingSeq = 0;
  let fillingQueue: Promise<unknown> = Promise.resolve();
  function setFilling(filling: FillingArt) {
    const seq = ++fillingSeq;
    const run = fillingQueue.then(() => changeFilling(filling, seq));
    fillingQueue = run.catch(() => undefined);
    return run;
  }

  async function changeFilling({ layer, piped, bag }: FillingArt, seq: number) {
    const target = piped && bag ? piped : null;
    const srcs = piped && bag ? [plain, layer, piped, bag] : [];
    if ((await Promise.all(srcs.map(loadImage))).includes(false)) return false;
    if (seq !== fillingSeq || target === shownFill) return true;
    if (shownFill) {
      const old = [...fillLayer.children];
      await animate(target ? UNFILL_MS : PLAIN_MS, (t) => old.forEach((n) => n.setAttribute('opacity', String(1 - t))));
      old.forEach((n) => n.remove());
      shownFill = null;
    }
    if (!piped || !bag || seq !== fillingSeq) return true;
    if (still) el('image', { href: piped, width: 1000, height: 1000 }, fillLayer);
    else await inject(layer, piped, bag);
    shownFill = piped;
    return true;
  }

  // Escala de la manga: 1 si cabe entera sobre la boquilla; si no, la que la deja justo bajo el borde
  // de arriba del marco. Se mide en cada inyección: depende del tamaño de la pantalla.
  function bagScale() {
    const ctm = svg.getScreenCTM();
    const frame = options.frame?.getBoundingClientRect();
    if (!ctm || !frame || ctm.d <= 0) return 1;
    const room = (ctm.d * INJECT.y + ctm.f - frame.top - BAG_MARGIN_PX) / ctm.d;
    return clamp(room / BAG_RISE, BAG_MIN_SCALE, 1);
  }

  // La manga baja, mete la boquilla en el centro, aprieta (el rol se hincha apenas y el relleno
  // corre por la espiral), sale despacio dejando un copito y se va.
  async function inject(layer: string, piped: string, bagSrc: string) {
    const { x, y, depth } = INJECT;
    // Tamaño de la manga; los recorridos de entrada y salida se achican con ella.
    const k = bagScale();
    const full = { width: 1000, height: 1000 };
    // Todo el rol va dentro del grupo que se hincha, sobre una copia opaca del rol solo:
    // al crecer (nunca baja de 1) tapa la base de la página y no se ve un doble borde.
    const roll = el('g', {}, fillLayer);
    const under = el('image', { href: plain, ...full }, roll);
    const spread = el('image', { href: layer, ...full, mask: `url(#${prefix}-spread)` }, roll);
    const top = el('image', { href: piped, ...full, mask: `url(#${prefix}-dollop)`, opacity: 0 }, roll);
    const bagG = el('g', { opacity: 0 }, bagLayer);
    el('image', { href: bagSrc, width: BAG.w, height: BAG.h, filter: `url(#${prefix}-bag-shadow)` }, bagG);

    const ell = (e: SVGEllipseElement, cx: number, cy: number, rx: number, ry: number) => {
      e.setAttribute('cx', cx.toFixed(1));
      e.setAttribute('cy', cy.toFixed(1));
      e.setAttribute('rx', Math.max(0, rx).toFixed(1));
      e.setAttribute('ry', Math.max(0, ry).toFixed(1));
    };
    const puff = (s: number) =>
      roll.setAttribute('transform', `translate(${PUFF.x} ${PUFF.y}) scale(${Math.max(1, s).toFixed(4)}) translate(${-PUFF.x} ${-PUFF.y})`);
    // La punta de la manga en (px, py), apretada según squeeze.
    const placeBag = (px: number, py: number, squeeze = 1) =>
      bagG.setAttribute(
        'transform',
        `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${BAG.tilt}) scale(${(k * squeeze).toFixed(4)} ${(k * (2 - squeeze)).toFixed(4)}) translate(${-BAG.tipX} ${-BAG.tipY})`,
      );
    ell(spreadE, x, y, 0, 0);
    ell(dollopE, x, y, 0, 0);
    try {
      // 1. Baja y mete la boquilla en el centro de la espiral.
      await animate(BAG_MS.enter, (t) => {
        const e = easeOut(t);
        placeBag(x + 70 * k * (1 - e), y - 230 * k * (1 - e));
        bagG.setAttribute('opacity', String(t));
      });
      await animate(BAG_MS.insert, (t) => placeBag(x, y + depth * easeInOut3(t)));
      // 2. Aprieta: el rol se hincha un poco y el relleno se abre paso por la espiral.
      await animate(BAG_MS.squeeze, (t) => {
        placeBag(x, y + depth, 1 + 0.035 * Math.sin(t * Math.PI * 6));
        puff(1 + 0.028 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - 0.4 * t) + 0.004 * t);
        const r = 40 + 400 * easeOut(t);
        ell(spreadE, x + 25 * t, y + 40 * t, r, r * 0.62);
      });
      spread.removeAttribute('mask');
      under.remove();
      // 3. Sale despacio y deja un copito de relleno arriba.
      top.setAttribute('opacity', '1');
      await animate(BAG_MS.pull, (t) => {
        placeBag(x + 6 * k * Math.sin(t * Math.PI * 2) * (1 - t), y + depth * (1 - easeInOut3(t)), 1 + 0.03 * Math.sin(t * 18));
        const r = 85 * easeOut(t);
        ell(dollopE, x, y - 10 * t, r, r * 0.8);
        puff(1.004 - 0.004 * t);
      });
      // 4. Se va.
      await animate(BAG_MS.leave, (t) => {
        placeBag(x + 60 * k * t, y - 230 * k * easeIn3(t));
        bagG.setAttribute('opacity', String(1 - t));
      });
    } finally {
      // Queda solo el rol con el copito, quieto y sin máscaras.
      bagG.remove();
      roll.removeAttribute('transform');
      top.removeAttribute('mask');
      top.setAttribute('opacity', '1');
      spread.remove();
      under.remove();
    }
  }

  async function pour(cover: Cover) {
    const [hasLayer, hasStream] = await Promise.all([loadImage(cover.layer), loadImage(cover.stream)]);
    const old = [...coversLayer.children];
    if (!hasLayer) {
      // Sin capa no hay nada que verter: la escena la omite.
      old.forEach((n) => n.remove());
      return;
    }
    const id = `${prefix}-m${++maskId}`;
    const g = el('g', { 'data-cover': cover.id }, coversLayer);
    const mask = el('mask', { id, maskUnits: 'userSpaceOnUse', x: -100, y: -100, width: 1200, height: 1200 }, g);
    const blob = el('g', { filter: `url(#${prefix}-goo)`, fill: '#fff', stroke: '#fff', 'stroke-linecap': 'round' }, mask);
    const pool = el('path', { stroke: 'none' }, blob);
    const drips = cover.drips.map((d) => ({ ...d, n: el('line', { 'stroke-width': d.w }, blob) }));
    const rest = el('rect', { x: -100, y: -100, width: 1200, height: 1200, fill: '#fff', opacity: 0 }, mask);
    const layer = el('image', { href: cover.layer, width: 1000, height: 1000, mask: `url(#${id})` }, g);

    const s = el('g', {}, streamLayer);
    const pattern = hasStream ? streamPattern(`${id}p`, cover.stream, s) : null;
    // El charquito de impacto lleva la misma textura que el chorro: no se nota la unión.
    const fill = pattern ? `url(#${id}p)` : cover.colors.base;
    // Debajo, el color de la cobertura rellena los bordes transparentes de la textura.
    const splashBase = el('ellipse', { cx: POUR.x, cy: POUR.y + 6, fill: cover.colors.base }, s);
    const splash = el(
      'ellipse',
      { cx: POUR.x, cy: POUR.y + 6, fill, stroke: cover.colors.light, 'stroke-width': 5, 'stroke-opacity': 0.7 },
      s,
    );
    const body = el('path', { fill }, s);

    const TOTAL = 2900,
      FALL = 260,
      STOP = 1750;
    await animate(TOTAL, (_t, ms) => {
      // Chorro: cae, se mantiene con un vaivén corto y al final se corta desde arriba.
      const head = clamp(ms / FALL),
        tail = clamp((ms - STOP) / 300);
      const y0 = -420 + (POUR.y + 420) * tail * tail,
        y1 = -420 + (POUR.y + 420) * head * head;
      // Contorno irregular: ancho arriba, se afina al caer y se abre al tocar el rol.
      const L: string[] = [],
        R: string[] = [],
        N = 70;
      for (let i = 0; i <= N; i++) {
        const u = i / N,
          y = y0 + (y1 - y0) * u,
          fall = (y + 420) / (POUR.y + 420);
        const x = POUR.x + Math.sin(ms / 340 + fall * 2.2) * 15 * fall * (1 - tail);
        const flare = head >= 1 ? Math.pow(clamp((fall - 0.93) / 0.07), 2) * 26 : 0;
        const tip = head < 1 || tail > 0 ? Math.sqrt(clamp((head < 1 ? 1 - u : u) / 0.12)) : 1;
        const half =
          (44 - 22 * Math.pow(fall, 0.7) + 2.6 * Math.sin(y / 85 - ms / 90) + 1.2 * Math.sin(y / 38 - ms / 70) + flare) *
          tip *
          (1 - tail * 0.5);
        L.push(`${(x - half).toFixed(1)} ${y.toFixed(1)}`);
        R.unshift(`${(x + half).toFixed(1)} ${y.toFixed(1)}`);
      }
      body.setAttribute('d', `M${L.join('L')}L${R.join('L')}Z`);
      // La textura baja: parece que la crema corre.
      pattern?.setAttribute('patternTransform', `translate(0 ${((ms * STREAM.speed) % (STREAM.cropH * 2)).toFixed(1)})`);
      const ring = head < 1 ? 0 : 1 - tail,
        wob = Math.sin(ms / 95) * 4;
      for (const e of [splashBase, splash]) {
        e.setAttribute('rx', String((58 + wob) * ring));
        e.setAttribute('ry', String((21 + wob * 0.4) * ring));
      }
      s.style.display = tail >= 1 ? 'none' : '';

      // Charco: crece en el centro; luego bajan las gotas, cada una a su ritmo.
      const p = easeOut(clamp((ms - FALL) / 1500));
      rest.setAttribute('opacity', String(clamp((ms - TOTAL + 450) / 450)));
      const cx = POUR.x + (POUR.cx - POUR.x) * p,
        cy = POUR.y + (POUR.cy - POUR.y) * p,
        pts: string[] = [];
      for (let a = 0; a < 6.283; a += 0.08) {
        const k = p * (1 + 0.055 * Math.sin(a * 5 + cover.seed) + 0.035 * Math.sin(a * 11 + cover.seed * 2) - 0.03);
        pts.push(`${(cx + Math.cos(a) * POUR.rx * k).toFixed(1)} ${(cy + Math.sin(a) * POUR.ry * k).toFixed(1)}`);
      }
      pool.setAttribute('d', `M${pts.join('L')}Z`);
      for (const d of drips) {
        const q = easeInOut(clamp((ms - FALL - d.delay) / d.time));
        const top = Math.min(d.y, POUR.cy + POUR.ry * 0.7);
        d.n.setAttribute('x1', String(d.x));
        d.n.setAttribute('y1', String(top));
        d.n.setAttribute('x2', String(d.x));
        d.n.setAttribute('y2', String(top + (d.y + d.len - top) * q));
        d.n.setAttribute('visibility', q > 0 ? 'visible' : 'hidden');
      }
    });
    layer.removeAttribute('mask');
    mask.remove();
    s.remove();
    old.forEach((n) => n.remove());
  }

  async function clear() {
    const nodes = [...coversLayer.children];
    await animate(300, (t) => nodes.forEach((n) => n.setAttribute('opacity', String(1 - t))));
    nodes.forEach((n) => n.remove());
  }

  function sortByDepth() {
    [...topsLayer.children]
      .sort((a, b) => Number((a as SVGElement).dataset.y) - Number((b as SVGElement).dataset.y))
      .forEach((n) => topsLayer.append(n));
  }

  async function drop(top: Topping) {
    const loaded = await Promise.all(top.pieces.map((p) => loadImage(p.src)));
    const gap = top.gapMs || 90;
    const pieces = top.pieces
      .filter((_, i) => loaded[i])
      .map((p, i) => {
        const g = el('g', { 'data-top': top.id }, topsLayer);
        g.dataset.y = String(p.y);
        const shade = el(
          'ellipse',
          { cx: p.x + p.s * 0.06, cy: p.y + p.s * 0.22, rx: p.s * 0.46, ry: p.s * 0.3, fill: '#2a0c02', filter: `url(#${prefix}-soft)`, opacity: 0 },
          g,
        );
        const img = el('image', { href: p.src, x: -p.s / 2, y: -p.s / 2, width: p.s, height: p.s }, g);
        img.setAttribute('transform', 'translate(0 -2000)');
        return { p, shade, img, delay: i * gap, spin: (i % 2 ? -1 : 1) * (120 + ((i * 53) % 140)) };
      });
    if (!pieces.length) return;
    sortByDepth();
    const FALL = 430,
      BOUNCE = 260,
      last = pieces[pieces.length - 1].delay + FALL + BOUNCE + 60;
    await animate(last, (_t, ms) => {
      for (const { p, shade, img, delay, spin } of pieces) {
        const t = ms - delay;
        let h: number, r: number;
        if (t < 0) {
          h = 900;
          r = spin;
        } else if (t < FALL) {
          const q = t / FALL;
          h = 900 * (1 - q * q);
          r = spin * (1 - q);
        } else {
          const q = clamp((t - FALL) / BOUNCE);
          h = p.s * 0.3 * 4 * q * (1 - q);
          r = spin * 0.05 * Math.sin(q * Math.PI);
        }
        img.setAttribute('transform', `translate(${p.x} ${p.y - h}) rotate(${p.r + r})`);
        shade.setAttribute('opacity', String(0.68 * clamp(1 - h / 220)));
      }
    });
  }

  async function lift(toppingId?: string) {
    const nodes = [...topsLayer.children].filter((n) => !toppingId || (n as SVGElement).dataset.top === toppingId);
    if (!nodes.length) return;
    await animate(340, (t) =>
      nodes.forEach((n) => {
        n.setAttribute('transform', `translate(0 ${-700 * t * t})`);
        n.setAttribute('opacity', String(1 - t * t));
      }),
    );
    nodes.forEach((n) => n.remove());
  }

  return { setFilling, pour, drop, lift, clear };
}
