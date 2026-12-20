import type { StoreSettings } from '../data/store-settings';

const HOUR_MS = 3_600_000;
const LIMA_OFFSET_HOURS = 5; // Lima es UTC−5 todo el año, sin horario de verano.

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

function parseDate(date: string): { y: number; m: number; d: number } {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m, d };
}

function toDateString(ms: number): string {
  const dt = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

// Fecha de calendario en Lima del instante dado, sin usar la zona de la máquina.
function limaToday(now: Date): string {
  return toDateString(now.getTime() - LIMA_OFFSET_HOURS * HOUR_MS);
}

// Mediodía de Lima (12:00) de esa fecha, como instante absoluto.
function limaNoon(date: string): number {
  const { y, m, d } = parseDate(date);
  return Date.UTC(y, m - 1, d, 12 + LIMA_OFFSET_HOURS);
}

function weekdayOf(date: string): number {
  const { y, m, d } = parseDate(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function deliveryOptions(
  now: Date,
  settings: StoreSettings,
  count = 3,
): { dates: string[]; reopensOn: string | null } {
  const today = limaToday(now);
  const found = new Set<string>();

  for (const season of settings.seasons) {
    if (today < season.ordersFrom) continue; // AAAA-MM-DD ordena como texto
    const { y, m, d } = parseDate(season.deliverFrom);
    for (let ms = Date.UTC(y, m - 1, d); ; ms += 24 * HOUR_MS) {
      const date = toDateString(ms);
      if (date > season.deliverTo) break;
      if (!settings.deliveryWeekdays.includes(weekdayOf(date))) continue;
      if (settings.closedDates.includes(date)) continue;
      if (limaNoon(date) - now.getTime() < settings.leadHours * HOUR_MS) continue;
      found.add(date);
    }
  }

  const dates = [...found].sort().slice(0, count);
  if (dates.length > 0) return { dates, reopensOn: null };

  const upcoming = settings.seasons
    .map((s) => s.ordersFrom)
    .filter((from) => from > today)
    .sort();
  return { dates, reopensOn: upcoming[0] ?? null };
}

export function formatDeliveryDate(date: string): string {
  const { m, d } = parseDate(date);
  return `${WEEKDAYS[weekdayOf(date)]} ${d} de ${MONTHS[m - 1]}`;
}

// Días de entrega en orden de semana (lunes primero): «lunes, miércoles y viernes».
export function formatWeekdays(days: number[]): string {
  const names = [...new Set(days)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAYS[d]);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : (names[0] ?? '');
}
