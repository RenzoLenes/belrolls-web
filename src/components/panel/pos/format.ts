import { formatMoney } from '../../../domain/money';
import { limaDay } from '../../../domain/time';
import type { LineInput, OptionKind, PanelCatalog } from '../../../domain/types';

const DAY_MS = 24 * 60 * 60 * 1000;

// Fechas del POS en hora de Lima (UTC−5, sin horario de verano).
export const todayInLima = (now = new Date()) => limaDay(now);
export const tomorrowInLima = (now = new Date()) => limaDay(new Date(now.getTime() + DAY_MS));

const longDay = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

// '2026-12-24' → «jueves, 24 de diciembre». Mediodía UTC para que el día no se corra.
export function formatDay(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  return longDay.format(new Date(`${day}T12:00:00Z`));
}

const productName = (cat: PanelCatalog, id: string) => cat.products.find((p) => p.id === id)?.name ?? id;
const optionName = (cat: PanelCatalog, kind: OptionKind, id: string) =>
  cat.options.find((o) => o.kind === kind && o.id === id)?.name ?? id;

// Nombre y detalle de una línea, como se leen en el carrito y en el resumen.
export function describeLine(line: LineInput, cat: PanelCatalog): { name: string; detail: string | null } {
  const name = productName(cat, line.productId);
  if (line.kind === 'custom_roll') {
    const parts = [optionName(cat, 'filling', line.fillingId), optionName(cat, 'cover', line.coverId)];
    for (const t of line.toppingIds) parts.push(optionName(cat, 'topping', t));
    return { name, detail: parts.join(' · ') };
  }
  if (line.kind === 'box') {
    return { name, detail: line.flavors.map((f) => `${f.qty} ${productName(cat, f.productId)}`).join(', ') };
  }
  return { name, detail: null };
}

export interface SummaryData {
  number: number;
  lines: (LineInput & { charged: number })[];
  total: number;
  deliveryDate: string;
  deliveryAddress: string;
}

// Resumen en texto plano para pegar en WhatsApp.
export function summaryText(d: SummaryData, cat: PanelCatalog): string {
  const rows = d.lines.map((l) => {
    const { name, detail } = describeLine(l, cat);
    return `${l.qty} × ${name}${detail ? ` (${detail})` : ''}: ${formatMoney(l.qty * l.charged)}`;
  });
  return [
    `Pedido #${d.number} · Belrolls`,
    ...rows,
    `Total: ${formatMoney(d.total)}`,
    `Entrega: ${formatDay(d.deliveryDate)}`,
    `Dirección: ${d.deliveryAddress}`,
  ].join('\n');
}

// «16.50» o «16,50» → 1650. null si no es un monto válido.
export function parseSoles(text: string): number | null {
  const clean = text.trim().replace(/^S\/\s*/i, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}
