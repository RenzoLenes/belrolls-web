// «Hoy» y los días de reportes se cuentan en America/Lima (UTC−5, sin horario de verano).
const LIMA_OFFSET_HOURS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function limaDay(d: Date): string {
  return dayFormatter.format(d);
}

// Instante UTC en que empieza `day` ('YYYY-MM-DD') en Lima.
export function limaDayStart(day: string): Date {
  return new Date(`${day}T0${LIMA_OFFSET_HOURS}:00:00.000Z`);
}

// `end` es exclusivo: inicio del día siguiente a `to`.
export function limaRange(from: string, to: string): { start: Date; end: Date } {
  return {
    start: limaDayStart(from),
    end: new Date(limaDayStart(to).getTime() + DAY_MS),
  };
}

// Días como 'YYYY-MM-DD'. Se calcula al mediodía UTC para que ningún corte mueva el día.
function dayParts(day: string): { y: number; m: number; d: number } {
  const [y, m, d] = day.split('-').map(Number);
  return { y, m, d };
}

export function addDays(day: string, n: number): string {
  const { y, m, d } = dayParts(day);
  return new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10);
}

// «Esta semana»: de lunes a domingo, contados en Lima. El domingo 23:30 en Lima
// (ya lunes en UTC) sigue en la semana que termina ese domingo.
export function limaWeek(now: Date): { from: string; to: string } {
  const today = limaDay(now);
  const { y, m, d } = dayParts(today);
  const weekday = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay(); // 0 = domingo
  const from = addDays(today, -((weekday + 6) % 7));
  return { from, to: addDays(from, 6) };
}

// «Este mes»: del 1 al último día del mes en curso en Lima.
export function limaMonth(now: Date): { from: string; to: string } {
  const { y, m } = dayParts(limaDay(now));
  const last = new Date(Date.UTC(y, m, 0, 12)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}` };
}

// Tope de los reportes: un rango de más de 2 años arma consultas y hojas de Excel enormes.
export const MAX_REPORT_YEARS = 2;
export const RANGE_TOO_LONG = 'El rango no puede pasar de 2 años';

// ¿`to` pasa de la misma fecha `years` años después de `from`? (fechas 'YYYY-MM-DD' válidas).
// Se compara como texto: un 29 de febrero tiene de tope el 28 de febrero de un año no bisiesto.
export function exceedsYears(from: string, to: string, years: number = MAX_REPORT_YEARS): boolean {
  const limit = `${String(Number(from.slice(0, 4)) + years).padStart(4, '0')}${from.slice(4)}`;
  return to > limit;
}
