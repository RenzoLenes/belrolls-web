import type { Flavor } from '../data/catalog';
import { cartStore } from '../lib/cart-store';
import { formatSoles } from '../lib/pricing';
import { readStoreData } from './store-data';

// «Sabores de la casa»: carrusel del destacado y «+» del menú. Qué sabores hay lo decide la
// página al compilar (data-flavor-id); nombres, precios y descripciones salen de #store-data.
const ADDED_MS = 1500;

const openOrder = () => window.dispatchEvent(new Event('belrolls:open-order'));

function flavorsById(): Map<string, Flavor> {
  return new Map(readStoreData().catalog.flavors.map((f) => [f.id, f]));
}

// «Ver mi pedido» aparece tras agregar y se va si el pedido queda vacío.
function bindSeeOrder(button: HTMLButtonElement | null) {
  if (!button) return () => {};
  button.addEventListener('click', openOrder);
  cartStore.subscribe((cart) => {
    if (cart.length === 0) button.hidden = true;
  });
  return () => {
    button.hidden = false;
  };
}

function initShowcase(root: HTMLElement) {
  const flavors = flavorsById();
  const slides = [...root.querySelectorAll<HTMLElement>('[data-slide]')];
  const ids = slides.map((s) => s.dataset.flavorId ?? '');
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel);
  const name = q<HTMLElement>('[data-current-name]')!;
  const price = q<HTMLElement>('[data-current-price]')!;
  const desc = q<HTMLElement>('[data-current-desc]');
  const add = q<HTMLButtonElement>('[data-add]')!;
  const addLabel = q<HTMLElement>('[data-add-label]')!;
  const addName = q<HTMLElement>('[data-add-name]')!;
  const status = q<HTMLElement>('[data-status]')!;
  const sides = {
    prev: q<HTMLElement>('[data-side="prev"]'),
    next: q<HTMLElement>('[data-side="next"]'),
  };
  const thumbs = [...root.querySelectorAll<HTMLButtonElement>('[data-thumb]')];
  const showSeeOrder = bindSeeOrder(q<HTMLButtonElement>('[data-see-order]'));
  let index = 0;
  let addedTimer = 0;

  const at = (i: number) => flavors.get(ids[(i + ids.length) % ids.length]);

  function paintSide(node: HTMLElement | null, flavor: Flavor | undefined) {
    if (!node || !flavor) return;
    node.querySelector('[data-side-name]')!.textContent = flavor.name;
    node.querySelector('[data-side-price]')!.textContent = formatSoles(flavor.price);
  }

  function show(i: number) {
    index = (i + slides.length) % slides.length;
    slides.forEach((slide, n) => {
      const active = n === index;
      slide.toggleAttribute('data-active', active);
      slide.inert = !active;
      if (active) slide.removeAttribute('aria-hidden');
      else slide.setAttribute('aria-hidden', 'true');
    });
    thumbs.forEach((thumb, n) => {
      if (n === index) thumb.setAttribute('aria-current', 'true');
      else thumb.removeAttribute('aria-current');
    });
    const flavor = at(index);
    if (flavor) {
      name.textContent = flavor.name;
      price.textContent = formatSoles(flavor.price);
      if (desc) desc.textContent = flavor.description;
      addName.textContent = `${flavor.name} al pedido`;
    }
    paintSide(sides.prev, at(index - 1));
    paintSide(sides.next, at(index + 1));
  }

  q<HTMLButtonElement>('[data-prev]')?.addEventListener('click', () => show(index - 1));
  q<HTMLButtonElement>('[data-next]')?.addEventListener('click', () => show(index + 1));
  thumbs.forEach((thumb, n) => thumb.addEventListener('click', () => show(n)));

  // Flechas del teclado cuando el foco está dentro del carrusel.
  root.addEventListener('keydown', (event) => {
    if (slides.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') show(index - 1);
    else if (event.key === 'ArrowRight') show(index + 1);
    else return;
    event.preventDefault();
  });

  add.addEventListener('click', () => {
    const flavor = at(index);
    if (!flavor) return;
    cartStore.add({ kind: 'flavor', flavorId: flavor.id });
    addLabel.textContent = 'Agregado ✓';
    status.textContent = `${flavor.name} agregado al pedido`;
    showSeeOrder();
    clearTimeout(addedTimer);
    addedTimer = window.setTimeout(() => {
      addLabel.textContent = 'Agregar';
      status.textContent = '';
    }, ADDED_MS);
  });

  show(0);
  root.dataset.ready = 'true';
}

function initMenu(root: HTMLElement) {
  const flavors = flavorsById();
  const status = root.querySelector<HTMLElement>('[data-menu-status]')!;
  const showSeeOrder = bindSeeOrder(root.querySelector<HTMLButtonElement>('[data-see-order]'));
  const timers = new WeakMap<HTMLElement, number>();

  root.querySelectorAll<HTMLButtonElement>('[data-menu-add]').forEach((button) => {
    button.addEventListener('click', () => {
      const flavor = flavors.get(button.dataset.menuAdd ?? '');
      if (!flavor) return;
      cartStore.add({ kind: 'flavor', flavorId: flavor.id });
      status.textContent = `${flavor.name} está en tu pedido.`;
      showSeeOrder();
      button.toggleAttribute('data-added', true);
      clearTimeout(timers.get(button));
      timers.set(
        button,
        window.setTimeout(() => button.removeAttribute('data-added'), ADDED_MS),
      );
    });
  });
}

const showcase = document.querySelector<HTMLElement>('[data-flavor-showcase]');
if (showcase) initShowcase(showcase);
const menu = document.querySelector<HTMLElement>('[data-flavor-menu]');
if (menu) initMenu(menu);
