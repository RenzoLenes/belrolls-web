import type { Cover, Topping } from '../data/catalog';

// Escena del armador (porte de la prueba aprobada, commit 3758af9). Cada cobertura es una capa que se revela
// con una máscara líquida bajo un chorro; cada topping es un grupo de piezas que caen una
// por una. No sabe de precios ni de pedido: solo dibuja lo que le piden.
export interface RollStage {
  // false si la imagen no cargó y la escena quedó como estaba.
  setFilling(src: string): Promise<boolean>;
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
// Si una imagen tarda más que esto, la escena sigue sin esperarla.
const LOAD_TIMEOUT = 8000;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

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

export function createRollStage(svg: SVGSVGElement, options: { reducedMotion: boolean }): RollStage {
  const still = options.reducedMotion;
  const prefix = `rs${++stageCount}`;

  const defs = el('defs', {}, svg);
  const goo = el('filter', { id: `${prefix}-goo`, x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
  el('feGaussianBlur', { stdDeviation: 13 }, goo);
  el('feColorMatrix', { values: '1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 22 -9' }, goo);
  const soft = el('filter', { id: `${prefix}-soft`, x: '-60%', y: '-60%', width: '220%', height: '220%' }, defs);
  el('feGaussianBlur', { stdDeviation: 5 }, soft);

  // El rol con su relleno va justo sobre la imagen base, debajo de coberturas y toppings.
  const fillLayer = el('g', {}, svg);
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

  // Cambia la espiral: la nueva imagen se ve encima de la actual y se funde; luego se quita la anterior.
  // La base de la página (rol de canela) queda debajo y no se mueve.
  let fillingSrc: string | null = null;
  let fillingSeq = 0;
  async function setFilling(src: string) {
    const seq = ++fillingSeq;
    const ok = await loadImage(src);
    if (!ok) return false;
    if (seq !== fillingSeq || src === fillingSrc) return true;
    fillingSrc = src;
    const old = [...fillLayer.children];
    const img = el('image', { href: src, width: 1000, height: 1000, opacity: 0 }, fillLayer);
    await animate(still ? 0 : 400, (t) => img.setAttribute('opacity', String(t)));
    if (seq === fillingSeq) old.forEach((n) => n.remove());
    return true;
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
