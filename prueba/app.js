// Prueba del armador: cada cobertura es una capa que se revela con una máscara líquida
// y cada topping es un grupo de piezas sueltas que caen una por una.
const { BASE_PRICE, COVERS, TOPPINGS, POUR } = window.CONFIG;
const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.append(n);
  return n;
};
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

const animate = (ms, draw) => new Promise(done => {
  if (still) { draw(1, ms); return done(); }
  const t0 = performance.now();
  const tick = now => {
    const t = clamp((now - t0) / ms);
    draw(t, now - t0);
    t < 1 ? requestAnimationFrame(tick) : done();
  };
  requestAnimationFrame(tick);
});

const state = { step: 0, cover: null, tops: [], busy: false };
const STEPS = [
  { name: 'Cobertura', title: '<em>Arma</em> tu rol' },
  { name: 'Toppings', title: '<em>Ponle</em> encima' },
  { name: 'Listo', title: '<em>Listo,</em> es tuyo' },
];

/* ---------- Cobertura ---------- */
let maskId = 0;
async function pour(cover) {
  const id = 'm' + ++maskId;
  const old = [...$('covers').children];
  const g = el('g', {}, $('covers'));
  const mask = el('mask', { id, maskUnits: 'userSpaceOnUse', x: -100, y: -100, width: 1200, height: 1200 }, g);
  const blob = el('g', { filter: 'url(#goo)', fill: '#fff', stroke: '#fff', 'stroke-linecap': 'round' }, mask);
  const pool = el('path', { stroke: 'none' }, blob);
  const drips = cover.drips.map(d => ({ ...d, n: el('line', { 'stroke-width': d.w }, blob) }));
  const rest = el('rect', { x: -100, y: -100, width: 1200, height: 1200, fill: '#fff', opacity: 0 }, mask);
  el('image', { href: cover.src, width: 1000, height: 1000, mask: `url(#${id})` }, g);

  const s = el('g', {}, $('stream'));
  const grad = el('linearGradient', { id: id + 'g' }, s);
  [[0, cover.dark], [.16, cover.color], [.34, cover.light], [.5, cover.color], [.82, cover.color], [1, cover.dark]].forEach(([offset, c]) => el('stop', { offset, 'stop-color': c }, grad));
  const splash = el('ellipse', { cx: POUR.x, cy: POUR.y + 6, fill: cover.color, stroke: cover.light, 'stroke-width': 5, 'stroke-opacity': .7 }, s);
  const body = el('path', { fill: `url(#${id}g)` }, s);

  const TOTAL = 2900, FALL = 260, STOP = 1750;
  await animate(TOTAL, (t, ms) => {
    // Chorro: cae, se mantiene con un vaivén corto y al final se corta desde arriba.
    const head = clamp(ms / FALL), tail = clamp((ms - STOP) / 300);
    const y0 = -420 + (POUR.y + 420) * tail * tail, y1 = -420 + (POUR.y + 420) * head * head;
    // Contorno irregular: ancho arriba, se afina al caer y se abre al tocar el rol.
    const L = [], R = [], N = 70;
    for (let i = 0; i <= N; i++) {
      const u = i / N, y = y0 + (y1 - y0) * u, fall = (y + 420) / (POUR.y + 420);
      const x = POUR.x + Math.sin(ms / 340 + fall * 2.2) * 15 * fall * (1 - tail);
      const flare = head >= 1 ? Math.pow(clamp((fall - .93) / .07), 2) * 26 : 0;
      const tip = head < 1 || tail > 0 ? Math.sqrt(clamp((head < 1 ? 1 - u : u) / .12)) : 1;
      const half = ((44 - 22 * Math.pow(fall, .7)) + 2.6 * Math.sin(y / 85 - ms / 90) + 1.2 * Math.sin(y / 38 - ms / 70) + flare) * tip * (1 - tail * .5);
      L.push(`${(x - half).toFixed(1)} ${y.toFixed(1)}`); R.unshift(`${(x + half).toFixed(1)} ${y.toFixed(1)}`);
    }
    body.setAttribute('d', `M${L.join('L')}L${R.join('L')}Z`);
    const ring = head < 1 ? 0 : 1 - tail, wob = Math.sin(ms / 95) * 4;
    splash.setAttribute('rx', (58 + wob) * ring); splash.setAttribute('ry', (21 + wob * .4) * ring);
    s.style.display = tail >= 1 ? 'none' : '';

    // Charco: crece en el centro; luego bajan las gotas, cada una a su ritmo.
    const p = easeOut(clamp((ms - FALL) / 1500));
    rest.setAttribute('opacity', clamp((ms - TOTAL + 450) / 450));
    const cx = POUR.x + (POUR.cx - POUR.x) * p, cy = POUR.y + (POUR.cy - POUR.y) * p, pts = [];
    for (let a = 0; a < 6.283; a += .08) {
      const k = p * (1 + .055 * Math.sin(a * 5 + cover.seed) + .035 * Math.sin(a * 11 + cover.seed * 2) - .03);
      pts.push(`${(cx + Math.cos(a) * POUR.rx * k).toFixed(1)} ${(cy + Math.sin(a) * POUR.ry * k).toFixed(1)}`);
    }
    pool.setAttribute('d', `M${pts.join('L')}Z`);
    for (const d of drips) {
      const q = easeInOut(clamp((ms - FALL - d.delay) / d.time));
      const top = Math.min(d.y, POUR.cy + POUR.ry * .7);
      d.n.setAttribute('x1', d.x); d.n.setAttribute('y1', top);
      d.n.setAttribute('x2', d.x); d.n.setAttribute('y2', top + (d.y + d.len - top) * q);
      d.n.setAttribute('visibility', q > 0 ? 'visible' : 'hidden');
    }
  });
  g.lastChild.removeAttribute('mask');
  mask.remove(); s.remove(); old.forEach(n => n.remove());
}

async function clearCover() {
  const nodes = [...$('covers').children];
  await animate(300, t => nodes.forEach(n => n.setAttribute('opacity', 1 - t)));
  nodes.forEach(n => n.remove());
}

/* ---------- Toppings ---------- */
function sortByDepth() {
  [...$('tops').children].sort((a, b) => a.dataset.y - b.dataset.y).forEach(n => $('tops').append(n));
}
async function drop(top) {
  const pieces = top.pieces.map((p, i) => {
    const g = el('g', { 'data-top': top.id }, $('tops'));
    g.dataset.y = p.y;
    const shade = el('ellipse', { cx: p.x + p.s * .06, cy: p.y + p.s * .22, rx: p.s * .46, ry: p.s * .3, fill: '#2a0c02', filter: 'url(#soft3)', opacity: 0 }, g);
    const img = el('image', { href: p.src, x: -p.s / 2, y: -p.s / 2, width: p.s, height: p.s }, g);
    img.setAttribute('transform', 'translate(0 -2000)');
    return { p, shade, img, delay: i * (top.gap || 90), spin: (i % 2 ? -1 : 1) * (120 + (i * 53) % 140) };
  });
  sortByDepth();
  const FALL = 430, BOUNCE = 260, last = pieces.at(-1).delay + FALL + BOUNCE + 60;
  await animate(last, (_, ms) => {
    for (const { p, shade, img, delay, spin } of pieces) {
      const t = ms - delay;
      let h, r;
      if (t < 0) { h = 900; r = spin; }
      else if (t < FALL) { const q = t / FALL; h = 900 * (1 - q * q); r = spin * (1 - q); }
      else { const q = clamp((t - FALL) / BOUNCE); h = p.s * .3 * 4 * q * (1 - q); r = spin * .05 * Math.sin(q * Math.PI); }
      img.setAttribute('transform', `translate(${p.x} ${p.y - h}) rotate(${p.r + r})`);
      shade.setAttribute('opacity', .68 * clamp(1 - h / 220));
    }
  });
}
async function lift(id) {
  const nodes = [...$('tops').children].filter(n => !id || n.dataset.top === id);
  if (!nodes.length) return;
  await animate(340, t => nodes.forEach(n => { n.setAttribute('transform', `translate(0 ${-700 * t * t})`); n.setAttribute('opacity', 1 - t * t); }));
  nodes.forEach(n => n.remove());
}

/* ---------- Acciones ---------- */
async function locked(fn) {
  if (state.busy) return;
  state.busy = true; render();
  try { await fn(); } finally { state.busy = false; render(); }
}
const chooseCover = c => locked(async () => {
  if (state.cover === c) return;
  const hadTops = [...state.tops];
  state.cover = c; render();
  await lift();
  await pour(c);
  for (const t of hadTops) await drop(t);
});
const toggleTop = t => locked(async () => {
  if (state.tops.includes(t)) { state.tops = state.tops.filter(x => x !== t); render(); await lift(t.id); }
  else { state.tops = [...state.tops, t]; render(); await drop(t); }
});
const reset = () => locked(async () => {
  state.tops = []; state.cover = null; go(0);
  await lift(); await clearCover();
});

/* ---------- Pantalla ---------- */
function go(step) {
  if (step === state.step) return;
  state.step = step;
  $('title').classList.add('out'); $('options').classList.add('out');
  setTimeout(() => { paintStep(); $('title').classList.remove('out'); $('options').classList.remove('out'); }, still ? 0 : 320);
  render();
}
function paintStep() {
  $('title').innerHTML = `<span>${STEPS[state.step].title}</span>`;
  const items = state.step === 0 ? COVERS : state.step === 1 ? TOPPINGS : [];
  $('options').replaceChildren(...items.map(o => {
    const b = document.createElement('button');
    b.className = 'opt'; b.dataset.id = o.id;
    b.innerHTML = `<i style="background:${o.swatch}"></i><b>${o.name}</b><small>+ S/ ${o.price}</small>`;
    b.onclick = () => state.step === 0 ? chooseCover(o) : toggleTop(o);
    return b;
  }));
  if (state.step === 2) $('options').innerHTML = '<p style="max-width:26ch;opacity:.85">Lo horneamos a pedido y te lo llevamos lunes, miércoles o viernes.</p>';
  render();
}
function total() { return BASE_PRICE + (state.cover?.price || 0) + state.tops.reduce((s, t) => s + t.price, 0); }
function paintPrice() {
  const text = total().toFixed(2), box = $('price');
  if (box.dataset.len !== String(text.length)) {
    box.dataset.len = text.length;
    box.innerHTML = '<span>S/&nbsp;</span>' + [...text].map(c => c === '.' ? '<span>.</span>' : `<div class="digit"><span>${[...'0123456789'].map(d => `<b>${d}</b>`).join('')}</span></div>`).join('');
  }
  box.setAttribute('aria-label', 'S/ ' + text);
  const digits = [...text].filter(c => c !== '.');
  box.querySelectorAll('.digit>span').forEach((n, i) => { n.style.transform = `translateY(-${digits[i]}em)`; });
}
let shown = '';
function render() {
  $('app').classList.toggle('done', state.step === 2);
  document.querySelectorAll('.opt').forEach(b => {
    b.disabled = state.busy;
    b.setAttribute('aria-pressed', state.cover?.id === b.dataset.id || state.tops.some(t => t.id === b.dataset.id));
  });
  paintPrice();
  const cta = $('cta');
  cta.disabled = !state.cover;
  cta.textContent = !state.cover ? 'Elige una cobertura' : ['Sigue: toppings', 'Sigue: ver mi rol', 'Pedir por WhatsApp'][state.step];

  const rows = [state.cover, ...state.tops].filter(Boolean), key = rows.map(r => r.id).join();
  if (key !== shown) {
    shown = key;
    $('list').replaceChildren(...rows.map(r => {
      const li = document.createElement('li');
      li.innerHTML = `<span>${r.name}</span>`;
      if (r !== state.cover) {
        const x = document.createElement('button');
        x.textContent = '×'; x.setAttribute('aria-label', 'Quitar ' + r.name); x.onclick = () => toggleTop(r); li.append(x);
      }
      return li;
    }));
  }
  $('steps').replaceChildren(...STEPS.map((s, i) => {
    const b = document.createElement('button');
    b.textContent = s.name; b.disabled = i > 0 && !state.cover; b.onclick = () => go(i);
    if (i === state.step) b.setAttribute('aria-current', 'step');
    return b;
  }));
}
$('cta').onclick = () => {
  if (state.step < 2) return go(state.step + 1);
  const extras = state.tops.map(t => t.name.toLowerCase()).join(' y ');
  const msg = `¡Hola! Quiero un rol con ${state.cover.name.toLowerCase()}${extras ? ' y ' + extras : ''}. Total: S/ ${total().toFixed(2)}`;
  window.open('https://wa.me/51914907495?text=' + encodeURIComponent(msg), '_blank', 'noopener');
};
$('again').onclick = reset;

// Precarga para que la primera caída no parpadee.
[...COVERS.map(c => c.src), ...TOPPINGS.flatMap(t => t.pieces.map(p => p.src))].forEach(src => { new Image().src = src; });
paintStep();
