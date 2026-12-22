import type { Cover, Filling, Topping } from '../data/catalog';
import { cartStore } from '../lib/cart-store';
import { formatSoles, unitPrice } from '../lib/pricing';
import { createRollStage, preloadImages, type RollStage } from '../lib/roll-stage';
import { readStoreData } from './store-data';

// Lógica de «Arma tu rol» (porte de la prueba aprobada, commit 3758af9): pasos, opciones, precio y escena.
const root = document.querySelector<HTMLElement>('[data-builder]');
if (root) initBuilder(root);

function initBuilder(root: HTMLElement) {
  const { catalog, settings } = readStoreData();
  // Sin ningún relleno disponible el armador sigue con el incluido (el primero del catálogo).
  const availableFillings = catalog.fillings.filter((f) => f.available);
  const fillings = availableFillings.length ? availableFillings : catalog.fillings.slice(0, 1);
  const covers = catalog.covers.filter((c) => c.available);
  const toppings = catalog.toppings.filter((t) => t.available);
  const max = catalog.maxToppings;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const title = q<HTMLElement>('[data-title]');
  const options = q<HTMLElement>('[data-options]');
  const limit = q<HTMLElement>('[data-limit]');
  const svg = q<SVGSVGElement>('[data-stage]');
  const base = q<SVGImageElement>('[data-base]');
  const priceText = q<HTMLElement>('[data-price-text]');
  const priceBox = q<HTMLElement>('[data-price]');
  const cta = q<HTMLButtonElement>('[data-cta]');
  const list = q<HTMLUListElement>('[data-list]');
  const again = q<HTMLButtonElement>('[data-again]');
  const stepsNav = q<HTMLElement>('[data-steps]');
  const status = q<HTMLElement>('[data-status]');
  const seeOrder = q<HTMLButtonElement>('[data-see-order]');

  const STEPS = [
    { name: 'Relleno', em: 'Arma', rest: ' tu rol', group: 'Rellenos' },
    { name: 'Cobertura', em: 'Cúbrelo', rest: ' a tu gusto', group: 'Coberturas' },
    { name: 'Topping', em: 'Ponle', rest: ' encima', group: 'Topping' },
    { name: 'Listo', em: 'Listo,', rest: ' es tuyo', group: 'Tu rol' },
  ];
  const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const ADDED_MS = 1500;

  const state = {
    step: 0,
    // El primero es el incluido en el precio: arranca elegido.
    filling: fillings[0] as Filling,
    cover: null as Cover | null,
    tops: [] as Topping[],
    busy: false,
    current: Promise.resolve(),
    addedUntil: 0,
  };

  /* ---------- Carga diferida ---------- */
  // Con 11 rellenos y 12 coberturas el arte pesa varios MB: se pide por etapas, nunca en la primera carga.
  // Al acercarse la sección (en celular ya está a una pantalla de la portada): solo el rol base.
  // Con la sección en pantalla: lo de cada relleno (espiral, rol con el copito y manga), el primer paso.
  // Al pasar a Cobertura: coberturas y chorros. Las piezas de los toppings y sus muestras esperan a la
  // primera cobertura elegida (llegan mientras cae el chorro).
  let stage: RollStage | null = null;
  let toppingArt = false;
  let coverArt = false;
  function activate() {
    if (stage) return stage;
    stage = createRollStage(svg, { reducedMotion: still, plain: base.dataset.src!, frame: root });
    base.setAttribute('href', base.dataset.src!);
    paintSwatches();
    root.dataset.ready = 'true';
    return stage;
  }
  function loadFillingArt() {
    activate();
    preloadImages(fillings.flatMap((f) => [f.layer, f.piped, f.bag].filter((src): src is string => !!src)));
  }
  function loadCoverArt() {
    if (coverArt) return;
    coverArt = true;
    preloadImages(covers.flatMap((c) => [c.layer, c.stream]));
  }
  function loadToppingArt() {
    if (toppingArt) return;
    toppingArt = true;
    preloadImages(toppings.flatMap((t) => t.pieces.map((p) => p.src)));
    paintSwatches();
  }
  // Se empieza a mirar recién con la página cargada: así el arte del armador no le quita
  // ancho de banda al rol de la portada (la imagen más grande de la primera pantalla, LCP).
  function whenNear(rootMargin: string, fn: () => void) {
    if (!('IntersectionObserver' in window)) {
      fn();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          fn();
        }
      },
      { rootMargin },
    );
    io.observe(root);
  }
  function watch() {
    // Una pantalla de margen arriba y abajo: carga antes de que la sección se vea.
    whenNear('100% 0px', activate);
    // Ya dentro de la pantalla (no solo asomando bajo la portada): el arte de los rellenos.
    whenNear('0px 0px -25% 0px', loadFillingArt);
  }
  if (document.readyState === 'complete') watch();
  else window.addEventListener('load', watch, { once: true });

  /* ---------- Acciones ---------- */
  // Una animación a la vez, como en la prueba: mientras corre, las opciones esperan.
  // Pase lo que pase dentro (también un error al pintar), busy vuelve a false.
  function locked(fn: (stage: RollStage) => Promise<void>) {
    if (state.busy) return;
    state.busy = true;
    state.current = (async () => {
      try {
        render();
        await fn(activate());
      } catch (error) {
        console.error(error);
      } finally {
        state.busy = false;
        try {
          render();
        } catch (error) {
          console.error(error);
        }
      }
    })();
  }
  const chooseFilling = (f: Filling) =>
    locked(async (s) => {
      if (state.filling === f) return;
      const previous = state.filling;
      state.filling = f;
      render();
      // Aquí nunca hay cobertura (al volver a este paso se quita): la manga rellena la espiral.
      // Si alguna imagen no carga, la escena no cambia: la elección vuelve al relleno anterior.
      if (!(await s.setFilling(f))) state.filling = previous;
    });
  const chooseCover = (c: Cover) =>
    locked(async (s) => {
      if (state.cover === c) return;
      loadToppingArt();
      const hadTops = [...state.tops];
      state.cover = c;
      render();
      // Al cambiar de cobertura los toppings se levantan y vuelven a caer sobre la nueva.
      await s.lift();
      await s.pour(c);
      for (const t of hadTops) await s.drop(t);
    });
  const toggleTop = (t: Topping) =>
    locked(async (s) => {
      if (!state.cover) return;
      if (state.tops.includes(t)) {
        state.tops = state.tops.filter((x) => x !== t);
        render();
        await s.lift(t.id);
      } else if (max === 1 && state.tops.length) {
        // Con un solo topping, tocar otro lo cambia: el anterior se levanta y cae el nuevo.
        const old = state.tops[0];
        state.tops = [t];
        render();
        await s.lift(old.id);
        await s.drop(t);
      } else if (state.tops.length < max) {
        state.tops = [...state.tops, t];
        render();
        await s.drop(t);
      }
    });
  // Al entrar al paso Relleno no queda cobertura ni toppings: así la espiral se ve.
  const clearRoll = async (s: RollStage) => {
    state.tops = [];
    state.cover = null;
    go(0);
    await s.lift();
    await s.clear();
  };
  const backToFilling = () => locked(clearRoll);
  const reset = () =>
    locked(async (s) => {
      state.filling = fillings[0];
      await clearRoll(s);
      await s.setFilling(fillings[0]);
    });

  function addToOrder() {
    if (!state.cover) return;
    cartStore.add({ kind: 'custom', fillingId: state.filling.id, coverId: state.cover.id, toppingIds: state.tops.map((t) => t.id) });
    state.addedUntil = performance.now() + ADDED_MS;
    status.textContent = 'Agregado al pedido';
    seeOrder.hidden = false;
    setTimeout(() => {
      status.textContent = '';
      render();
    }, ADDED_MS);
    // Si la escena todavía se mueve, se limpia al terminar.
    void state.current.then(reset);
  }

  /* ---------- Pantalla ---------- */
  function go(step: number) {
    if (step === state.step) return;
    state.step = step;
    if (step > 0) loadCoverArt();
    // Las opciones que se van no se pueden tocar durante el fundido.
    options.inert = true;
    title.classList.add('out');
    options.classList.add('out');
    setTimeout(
      () => {
        paintStep();
        title.classList.remove('out');
        options.classList.remove('out');
      },
      still ? 0 : 320,
    );
    render();
  }

  // La acción queda fijada al crear el botón: no depende del paso en que se toque.
  function optionButton<T extends Filling | Cover | Topping>(item: T, pick: (item: T) => void, kind: 'filling' | 'cover' | 'topping') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opt';
    b.dataset.id = item.id;
    b.dataset.kind = kind;
    const swatch = document.createElement('i');
    swatch.dataset.swatch = item.swatch;
    swatch.dataset.kind = kind;
    const name = document.createElement('b');
    name.textContent = item.name;
    const price = document.createElement('small');
    price.textContent = item.price === 0 ? 'Incluido' : `+ ${formatSoles(item.price)}`;
    const text = document.createElement('span');
    text.className = 'txt';
    text.append(name, ' ', price);
    b.append(swatch, text);
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') === 'true') return;
      pick(item);
    });
    return b;
  }

  // Las muestras se pintan recién cuando su grupo de imágenes ya se puede pedir.
  function paintSwatches() {
    if (!stage) return;
    options.querySelectorAll<HTMLElement>('[data-swatch]').forEach((i) => {
      if (i.dataset.kind === 'topping' && !toppingArt) return;
      i.style.background = i.dataset.swatch!;
    });
  }

  function deliveryDays() {
    const names = settings.deliveryWeekdays.map((d) => DAY_NAMES[d]);
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} o ${names[names.length - 1]}` : (names[0] ?? '');
  }

  function paintStep() {
    const step = STEPS[state.step];
    const span = document.createElement('span');
    const em = document.createElement('em');
    em.textContent = step.em;
    span.append(em, step.rest);
    title.replaceChildren(span);
    options.setAttribute('aria-label', step.group);
    options.inert = false;
    if (state.step === 3) {
      const p = document.createElement('p');
      p.className = 'ready-text';
      p.textContent = `Lo horneamos a pedido y te lo llevamos ${deliveryDays()}.`;
      options.replaceChildren(p);
    } else {
      options.replaceChildren(
        ...(state.step === 0
          ? fillings.map((f) => optionButton(f, chooseFilling, 'filling'))
          : state.step === 1
            ? covers.map((c) => optionButton(c, chooseCover, 'cover'))
            : toppings.map((t) => optionButton(t, toggleTop, 'topping'))),
      );
      paintSwatches();
    }
    options.scrollTop = 0;
    markMore();
    render();
  }

  // Si la lista se desplaza (escritorio con muchas opciones), el final se desvanece mientras quede algo abajo.
  function markMore() {
    options.classList.toggle('more', options.scrollHeight - options.scrollTop - options.clientHeight > 2);
  }
  options.addEventListener('scroll', markMore, { passive: true });
  window.addEventListener('resize', markMore);

  // Sin cobertura se muestra el precio del rol solo, como en la prueba.
  function total() {
    if (!state.cover) return catalog.baseRollPrice + state.filling.price;
    return unitPrice({ kind: 'custom', fillingId: state.filling.id, coverId: state.cover.id, toppingIds: state.tops.map((t) => t.id) }, catalog);
  }

  // Precio con dígitos que ruedan; el texto real va en una región que el lector anuncia.
  function paintPrice() {
    const text = formatSoles(total());
    const value = text.replace('S/ ', '');
    if (priceText.textContent !== text) priceText.textContent = text;
    if (priceBox.dataset.value === value) return;
    if (priceBox.dataset.len !== String(value.length)) {
      priceBox.dataset.len = String(value.length);
      const prefix = document.createElement('span');
      prefix.textContent = 'S/\u00a0';
      const parts = [...value].map((c) => {
        if (c === '.') {
          const dot = document.createElement('span');
          dot.textContent = '.';
          return dot;
        }
        const digit = document.createElement('span');
        digit.className = 'digit';
        const reel = document.createElement('span');
        for (let d = 0; d <= 9; d++) {
          const b = document.createElement('b');
          b.textContent = String(d);
          reel.append(b);
        }
        digit.append(reel);
        return digit;
      });
      priceBox.replaceChildren(prefix, ...parts);
    }
    priceBox.dataset.value = value;
    const digits = [...value].filter((c) => c !== '.');
    priceBox.querySelectorAll<HTMLElement>('.digit > span').forEach((n, i) => {
      n.style.transform = `translateY(-${digits[i]}em)`;
    });
  }

  let shownList = '';
  function paintList() {
    const rows = [state.filling, state.cover, ...state.tops].filter((r): r is Filling | Cover | Topping => !!r);
    const key = rows.map((r) => r.id).join();
    if (key === shownList) return;
    shownList = key;
    const hadFocus = list.contains(document.activeElement);
    list.replaceChildren(
      ...rows.map((r) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        // «Solo canela» (el incluido) ya dice lo que es; los demás rellenos se anuncian como tales.
        name.textContent = r === state.filling && r.id !== catalog.fillings[0].id ? `Relleno de ${r.name}` : r.name;
        li.append(name);
        if (r !== state.cover && r !== state.filling) {
          const x = document.createElement('button');
          x.type = 'button';
          x.textContent = '×';
          x.setAttribute('aria-label', `Quitar ${r.name}`);
          x.addEventListener('click', () => toggleTop(r as Topping));
          li.append(x);
        }
        return li;
      }),
    );
    // El botón quitado ya no existe: el foco pasa al botón principal.
    if (hadFocus && !list.contains(document.activeElement)) cta.focus();
  }

  const stepButtons = STEPS.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = s.name;
    b.addEventListener('click', () => (i === 0 && state.cover ? backToFilling() : go(i)));
    return b;
  });
  stepsNav.replaceChildren(...stepButtons);

  function render() {
    root.dataset.busy = String(state.busy);
    root.dataset.step = String(state.step);
    // Con un solo topping no se bloquea nada: tocar otro lo cambia.
    const full = max > 1 && state.tops.length >= max;
    options.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => {
      const id = b.dataset.id;
      // Los ids se repiten entre grupos (Nutella es relleno y cobertura): se compara por tipo.
      const kind = b.dataset.kind;
      const pressed =
        kind === 'filling' ? state.filling.id === id : kind === 'cover' ? state.cover?.id === id : state.tops.some((t) => t.id === id);
      b.setAttribute('aria-pressed', String(pressed));
      // Lleno: los que no están elegidos se desactivan y se explica por qué.
      const blocked = kind === 'topping' && full && !pressed;
      b.disabled = blocked;
      if (blocked) b.setAttribute('aria-describedby', 'rb-limit');
      else b.removeAttribute('aria-describedby');
      if (state.busy) b.setAttribute('aria-disabled', 'true');
      else b.removeAttribute('aria-disabled');
    });
    const showLimit = state.step === 2 && full;
    limit.hidden = !showLimit;
    limit.textContent = showLimit ? `Máximo ${max} toppings` : '';

    paintPrice();
    const added = performance.now() < state.addedUntil;
    // El relleno ya viene elegido: el paso 0 siempre puede seguir.
    const needsCover = state.step > 0 && !state.cover;
    cta.disabled = !added && needsCover;
    cta.textContent = added
      ? 'Agregado ✓'
      : state.step === 0
        ? 'Sigue: cobertura'
        : needsCover
          ? 'Elige una cobertura'
          : ['', 'Sigue: topping', 'Sigue: ver mi rol', 'Agregar al pedido'][state.step];
    paintList();
    stepButtons.forEach((b, i) => {
      b.disabled = i > 1 && !state.cover;
      if (i === state.step) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
  }

  // Quien apunta al botón «Sigue: cobertura» ya va a elegir cobertura: se adelanta su arte.
  for (const type of ['pointerenter', 'focus', 'touchstart']) {
    cta.addEventListener(type, () => {
      if (stage && state.step === 0) loadCoverArt();
    }, { passive: true });
  }
  cta.addEventListener('click', () => {
    if (performance.now() < state.addedUntil || (state.step > 0 && !state.cover)) return;
    if (state.step < 3) go(state.step + 1);
    else addToOrder();
  });
  again.addEventListener('click', reset);
  // «Ver mi pedido» aparece tras agregar y se va si el pedido queda vacío.
  seeOrder.addEventListener('click', () => window.dispatchEvent(new Event('belrolls:open-order')));
  cartStore.subscribe((cart) => {
    if (cart.length === 0) seeOrder.hidden = true;
  });

  paintStep();
}
