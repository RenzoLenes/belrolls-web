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
