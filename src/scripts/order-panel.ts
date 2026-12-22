import type { Cart, CartLine } from '../lib/cart';
import { cartStore } from '../lib/cart-store';
import { deliveryOptions, formatDeliveryDate } from '../lib/delivery';
import { amountUntilFreeShipping, cartTotal, describeRoll, formatSoles, rollCount, unitPrice } from '../lib/pricing';
import { buildOrderMessage, whatsappUrl } from '../lib/whatsapp-message';
import { readStoreData } from './store-data';

// Panel «Tu pedido»: líneas editables, envío gratis, día de entrega, datos y salida a WhatsApp.
// El botón de WhatsApp es siempre un <a href> real (el navegador de Instagram bloquea
// ventanas abiertas por código); su enlace se rehace con cada cambio.
type Field = 'date' | 'name' | 'district' | 'address';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const joinY = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
const formatPhone = (n: string) => `+${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 8)} ${n.slice(8)}`;

const dialog = document.querySelector<HTMLDialogElement>('[data-order]');
if (dialog) initOrderPanel(dialog);

function initOrderPanel(dialog: HTMLDialogElement) {
  const { catalog, settings } = readStoreData();
  const q = <T extends Element>(sel: string) => dialog.querySelector<T>(sel)!;
  const closeButton = q<HTMLButtonElement>('[data-close]');
  const removedNotice = q<HTMLElement>('[data-removed]');
  const empty = q<HTMLElement>('[data-empty]');
  const emptyLink = q<HTMLAnchorElement>('[data-empty-link]');
  const filled = q<HTMLElement>('[data-filled]');
  const lines = q<HTMLUListElement>('[data-lines]');
  const qtyStatus = q<HTMLElement>('[data-qty-status]');
  const shipText = q<HTMLElement>('[data-ship-text]');
  const shipBar = q<HTMLElement>('[data-ship-bar]');
  const shipNote = q<HTMLElement>('[data-ship-note]');
  const total = q<HTMLElement>('[data-total]');
  const closed = q<HTMLElement>('[data-closed]');
  const closedText = q<HTMLElement>('[data-closed-text]');
  const form = q<HTMLFormElement>('[data-form]');
  const daysField = q<HTMLFieldSetElement>('[data-days-field]');
  const days = q<HTMLElement>('[data-days]');
  const nameInput = q<HTMLInputElement>('[data-field="name"]');
  const districtInput = q<HTMLInputElement>('[data-field="district"]');
  const addressInput = q<HTMLInputElement>('[data-field="address"]');
  const noteInput = q<HTMLTextAreaElement>('[data-field="giftNote"]');
  const foot = q<HTMLElement>('[data-foot]');
  const error = q<HTMLElement>('[data-error]');
  const whatsapp = q<HTMLAnchorElement>('[data-whatsapp]');
  const copyButton = q<HTMLButtonElement>('[data-copy]');
  const copyStatus = q<HTMLElement>('[data-copy-status]');

  const COPY_LABEL = 'Copiar pedido';
  const phone = formatPhone(settings.whatsapp);
  q<HTMLElement>('[data-phone]').textContent = `¿No se abre WhatsApp? Escríbenos al ${phone}`;

  let dates: string[] = [];
  let reopensOn: string | null = null;
  let firstDays = true;
  let opener: HTMLElement | null = null;
  let copyTimer = 0;
  const items = new Map<string, HTMLLIElement>();

  /* ---------- Días de entrega ---------- */
  const radios = () => [...days.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
  const selectedDate = () => radios().find((r) => r.checked)?.value ?? null;

  function renderDays(selected: string | null) {
    days.replaceChildren(
      ...dates.map((date) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'deliveryDate';
        input.value = date;
        input.checked = date === selected;
        label.append(input, capitalize(formatDeliveryDate(date)));
        return label;
      }),
    );
  }

  // Recalcula con la hora actual. Devuelve true si el día elegido dejó de ofrecerse.
  function refreshDates(): boolean {
    const chosen = selectedDate();
    const next = deliveryOptions(new Date(), settings);
    reopensOn = next.reopensOn;
    const stale = chosen !== null && !next.dates.includes(chosen);
    if (next.dates.join() !== dates.join() || firstDays) {
      dates = next.dates;
      // Solo la primera vez se elige el día más cercano; tras un día vencido se pide elegir.
      renderDays(stale ? null : (chosen ?? (firstDays ? (dates[0] ?? null) : null)));
      firstDays = dates.length === 0;
    }
    return stale;
  }

  /* ---------- Líneas ---------- */
  function createLine(line: CartLine): HTMLLIElement {
    const name = describeRoll(line.spec, catalog);
    const li = document.createElement('li');
    li.dataset.key = line.key;
    const title = document.createElement('p');
    title.className = 'name';
    const unit = document.createElement('small');
    unit.textContent = `${formatSoles(unitPrice(line.spec, catalog))} c/u`;
    title.append(name, unit);

    const stepper = document.createElement('div');
    stepper.className = 'stepper';
    stepper.setAttribute('role', 'group');
    stepper.setAttribute('aria-label', `Cantidad de ${name}`);
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.dataset.step = '-1';
    minus.textContent = '−';
    const qty = document.createElement('span');
    qty.className = 'qty';
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.dataset.step = '1';
    plus.textContent = '+';
    plus.setAttribute('aria-label', `Agregar uno: ${name}`);
    stepper.append(minus, qty, plus);

    const lineTotal = document.createElement('span');
    lineTotal.className = 'line-total';
    li.append(title, stepper, lineTotal);
    return li;
  }

  function paintLine(li: HTMLLIElement, line: CartLine) {
    const name = describeRoll(line.spec, catalog);
    li.querySelector('.qty')!.textContent = String(line.qty);
    li.querySelector('.line-total')!.textContent = formatSoles(unitPrice(line.spec, catalog) * line.qty);
    li.querySelector('[data-step="-1"]')!.setAttribute(
      'aria-label',
      line.qty === 1 ? `Quitar ${name} del pedido` : `Quitar uno: ${name}`,
    );
    // El máximo por línea es 24 (cart.ts).
    li.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled = line.qty >= 24;
  }

  function renderLines(cart: Cart) {
    const keys = new Set(cart.map((l) => l.key));
    for (const [key, li] of items) {
      if (keys.has(key)) continue;
      li.remove();
      items.delete(key);
    }
    // El orden del pedido no cambia: las líneas nuevas van al final.
    for (const line of cart) {
      let li = items.get(line.key);
      if (!li) {
        li = createLine(line);
        items.set(line.key, li);
        lines.append(li);
      }
      paintLine(li, line);
    }
  }

  lines.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-step]');
    const li = button?.closest<HTMLLIElement>('li');
    if (!button || !li) return;
    const line = cartStore.get().find((l) => l.key === li.dataset.key);
    if (!line) return;
    const qty = line.qty + Number(button.dataset.step);
    const name = describeRoll(line.spec, catalog);
    // Si la línea se va, el foco pasa a la línea vecina o al cierre del panel.
    const neighbor = qty === 0 ? (li.nextElementSibling ?? li.previousElementSibling) : null;
    cartStore.setQty(line.key, qty);
    qtyStatus.textContent = qty === 0 ? `Quitaste ${name} del pedido` : `${name}: ${Math.min(qty, 24)}`;
    if (qty === 0) {
      const target = neighbor?.querySelector<HTMLButtonElement>('[data-step="-1"]');
      (target ?? (cartStore.get().length ? closeButton : emptyLink)).focus();
    }
  });

  /* ---------- Pintado ---------- */
  function render(cart: Cart = cartStore.get()) {
    const count = rollCount(cart);
    const isClosed = dates.length === 0;
    empty.hidden = count > 0;
    filled.hidden = count === 0;
    foot.hidden = count === 0 || isClosed;
    form.hidden = isClosed;
    closed.hidden = !isClosed;
    closedText.textContent = reopensOn
      ? `Volvemos a recibir pedidos el ${formatDeliveryDate(reopensOn)}.`
      : 'Pronto anunciaremos nuevas fechas.';

    renderLines(cart);
    const missing = amountUntilFreeShipping(cart, catalog, settings);
    shipText.textContent = missing === 0 ? 'Tienes envío gratis' : `Te faltan ${formatSoles(missing)} para el envío gratis`;
    shipNote.hidden = missing === 0;
    shipBar.style.width = `${Math.min(100, ((settings.freeShippingMin - missing) / settings.freeShippingMin) * 100)}%`;
    total.textContent = formatSoles(cartTotal(cart, catalog));
    updateLink();
  }

  function message(date: string): string {
    return buildOrderMessage(
      cartStore.get(),
      {
        name: nameInput.value,
        district: districtInput.value,
        address: addressInput.value,
        deliveryDate: date,
        giftNote: noteInput.value,
      },
      catalog,
      settings,
    );
  }

  // Sin día elegido no hay mensaje que armar: el enlace abre el chat vacío.
  function updateLink() {
    const date = selectedDate();
    whatsapp.href =
      date && cartStore.get().length ? whatsappUrl(message(date), settings) : `https://wa.me/${settings.whatsapp}`;
  }

  /* ---------- Validación ---------- */
  const FIELD_TEXT: Record<Field, string> = {
    date: 'el día de entrega',
    name: 'tu nombre',
    district: 'tu distrito',
    address: 'tu dirección',
  };

  const missingFields = (): Field[] => {
    const out: Field[] = [];
    if (!selectedDate()) out.push('date');
    if (!nameInput.value.trim()) out.push('name');
    if (!districtInput.value.trim()) out.push('district');
    if (!addressInput.value.trim()) out.push('address');
    return out;
  };

  const INPUTS: Record<Exclude<Field, 'date'>, HTMLInputElement> = { name: nameInput, district: districtInput, address: addressInput };
  const targetsOf = (field: Field): HTMLElement[] => (field === 'date' ? [daysField, ...radios()] : [INPUTS[field]]);

  function showError(text: string, fields: Field[]) {
    error.textContent = text;
    error.hidden = false;
    whatsapp.setAttribute('aria-describedby', 'order-error');
    for (const field of ['date', 'name', 'district', 'address'] as Field[]) {
      const bad = fields.includes(field);
      for (const el of targetsOf(field)) {
        if (bad) {
          el.setAttribute('aria-invalid', 'true');
          el.setAttribute('aria-describedby', 'order-error');
        } else {
          el.removeAttribute('aria-invalid');
          el.removeAttribute('aria-describedby');
        }
      }
    }
  }

  function clearError() {
    showError('', []);
    error.hidden = true;
    whatsapp.removeAttribute('aria-describedby');
  }

  const STALE_TEXT = 'Ese día ya no está disponible. Elige otro día de entrega.';

  const missingText = (fields: Field[]) =>
    `${fields.length > 1 ? 'Faltan' : 'Falta'} ${joinY(fields.map((f) => FIELD_TEXT[f]))}.`;

  // Antes de salir: recalcula los días con la hora actual y revisa los datos.
  function readyToSend(): boolean {
    const stale = refreshDates();
    if (dates.length === 0) {
      clearError();
      render();
      closed.tabIndex = -1;
      closed.focus();
      return false;
    }
    if (stale) {
      showError(STALE_TEXT, ['date']);
      updateLink();
      radios()[0]?.focus();
      return false;
    }
    const missing = missingFields();
    if (missing.length > 0) {
      showError(missingText(missing), missing);
      const first = missing[0];
      (first === 'date' ? radios()[0] : targetsOf(first)[0])?.focus();
      return false;
    }
    clearError();
    updateLink();
    return true;
  }

  // Mientras se corrige, el aviso se actualiza y desaparece al quedar todo completo.
  form.addEventListener('input', () => {
    updateLink();
    if (error.hidden) return;
    const missing = missingFields();
    if (missing.length === 0) clearError();
    else showError(missingText(missing), missing);
  });

  whatsapp.addEventListener('click', (event) => {
    if (!readyToSend()) event.preventDefault();
  });

  /* ---------- Copiar ---------- */
  async function copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Sin API de portapapeles (o sin permiso): se copia desde un campo oculto.
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      dialog.append(area);
      area.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      area.remove();
      copyButton.focus();
      return ok;
    }
  }

  copyButton.addEventListener('click', async () => {
    if (!readyToSend()) return;
    const ok = await copyText(message(selectedDate()!));
    copyButton.textContent = ok ? 'Pedido copiado' : 'No se pudo copiar';
    copyStatus.textContent = ok
      ? `Listo. Pégalo en un chat de WhatsApp con ${phone}.`
      : `No se pudo copiar. Escríbenos al ${phone}.`;
    clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      copyButton.textContent = COPY_LABEL;
    }, 2500);
  });

  /* ---------- Abrir y cerrar ---------- */
  const removed = cartStore.removedOnLoad;
  if (removed.length > 0) {
    removedNotice.textContent = `Retiramos de tu pedido: ${joinY(removed)}, ya no ${
      removed.length === 1 ? 'está disponible' : 'están disponibles'
    }.`;
    removedNotice.hidden = false;
  }

  function open() {
    if (dialog.open) return;
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Pestaña abierta desde antes: si el día elegido venció mientras el panel estaba cerrado, se avisa.
    const stale = refreshDates();
    render();
    if (stale) showError(STALE_TEXT, ['date']);
    dialog.showModal();
    document.documentElement.classList.add('order-open');
  }

  window.addEventListener('belrolls:open-order', open);
  cartStore.subscribe((cart) => render(cart));
  closeButton.addEventListener('click', () => dialog.close());
  // Un toque fuera del panel (en el fondo) lo cierra.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  emptyLink.addEventListener('click', () => {
    opener = null;
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('order-open');
    opener?.focus();
    opener = null;
  });
}
