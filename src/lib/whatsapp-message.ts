import type { Catalog } from '../data/catalog';
import type { StoreSettings } from '../data/store-settings';
import type { Cart } from './cart';
import { formatDeliveryDate } from './delivery';
import { cartTotal, describeRoll, formatSoles, rollCount, unitPrice } from './pricing';

export interface OrderDetails {
  name: string;
  district: string;
  deliveryDate: string; // AAAA-MM-DD
  giftNote?: string;
}

// Los saltos de línea y tabuladores romperían el formato del mensaje: se vuelven un espacio.
const clean = (text: string): string => text.replace(/[\r\n\t]+/g, ' ').trim();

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
  const shipping = rollCount(cart) >= settings.freeShippingFrom ? 'envío gratis' : 'envío por coordinar';

  const message = [
    '¡Hola, Belrolls! Quiero hacer este pedido:',
    '',
    ...lines,
    '',
    `Total: ${formatSoles(cartTotal(cart, catalog))} + ${shipping}`,
    `Entrega: ${formatDeliveryDate(details.deliveryDate)}`,
    `Nombre: ${clean(details.name)}`,
    `Distrito: ${clean(details.district)}`,
  ];
  const note = clean(details.giftNote ?? '');
  if (note) message.push(`Dedicatoria: ${note}`);
  return message.join('\n');
}

export function whatsappUrl(message: string, settings: StoreSettings): string {
  return `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(message)}`;
}
