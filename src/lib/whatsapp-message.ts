import type { Catalog } from '../data/catalog';
import type { StoreSettings } from '../data/store-settings';
import type { Cart } from './cart';
import { formatDeliveryDate } from './delivery';
import { amountUntilFreeShipping, cartTotal, describeRoll, formatSoles, unitPrice } from './pricing';

export interface OrderDetails {
  name: string;
  district: string;
  address: string;
  deliveryDate: string; // AAAA-MM-DD
  giftNote?: string;
}

// Cualquier separador de línea o tabulador rompería el formato del mensaje: se vuelve un espacio.
const LINE_BREAKS = /[\r\n\t\v\f\u0085\u2028\u2029]+/g;
// Un sustituto UTF-16 suelto (mitad de un emoji) haría fallar encodeURIComponent: se quita.
// Con la bandera u solo coinciden los sueltos (un par válido es un solo punto de código).
// Sin lookbehind: Safari < 16.4 no lo entiende y tumbaría todo el módulo del pedido.
const LONE_SURROGATES = /[\uD800-\uDFFF]/gu;

const clean = (text: string): string => text.replace(LONE_SURROGATES, '').replace(LINE_BREAKS, ' ').trim();

export function buildOrderMessage(
  cart: Cart,
  details: OrderDetails,
  catalog: Catalog,
  settings: StoreSettings,
): string {
  const lines = cart.map((line) => {
    const unit = formatSoles(unitPrice(line.spec, catalog));
    const each = line.qty > 1 ? ' c/u' : '';
    return `${line.qty} x ${describeRoll(line.spec, catalog)} (${unit}${each})`;
  });
  const shipping = amountUntilFreeShipping(cart, catalog, settings) === 0 ? 'envío gratis' : 'envío por coordinar';

  const message = [
    '¡Hola, Belrolls! Quiero hacer este pedido:',
    '',
    ...lines,
    '',
    `Total: ${formatSoles(cartTotal(cart, catalog))} + ${shipping}`,
    `Entrega: ${formatDeliveryDate(details.deliveryDate)}`,
    `Nombre: ${clean(details.name)}`,
    `Distrito: ${clean(details.district)}`,
    `Dirección: ${clean(details.address)}`,
  ];
  const note = clean(details.giftNote ?? '');
  if (note) message.push(`Dedicatoria: ${note}`);
  return message.join('\n');
}

export function whatsappUrl(message: string, settings: StoreSettings): string {
  return `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(message)}`;
}
