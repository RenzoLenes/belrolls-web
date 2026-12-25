// Control de salida: termina con error mientras el catálogo o los ajustes sean de muestra, o
// mientras no haya dominio en astro.config.mjs (sin él, la imagen al compartir por WhatsApp o
// Facebook queda con una ruta relativa y no se ve). Además avisa, sin bloquear, cuando la venta
// está por terminar. Corre en CI en cada PR y en cada push a main.
// Uso: pnpm check:launch
import { pathToFileURL } from 'node:url';

const DAY_MS = 86_400_000;
const LIMA_OFFSET_MS = 5 * 3_600_000; // Lima es UTC−5 todo el año.
const WARN_DAYS = 60;
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/**
 * Motivos que impiden publicar. Vacío = se puede publicar.
 * @param {{ catalog: { isSample: boolean }, settings: { isSample: boolean }, site: string | URL | undefined }} input
 * @returns {string[]}
 */
export function launchBlockers({ catalog, settings, site }) {
  const blockers = [];
  if (catalog.isSample) {
    blockers.push('El catálogo tiene valores de muestra (src/data/catalog.ts, isSample: true).');
  }
  if (settings.isSample) {
    blockers.push('Los ajustes de la tienda tienen valores de muestra (src/data/store-settings.ts, isSample: true).');
  }
  if (!site) {
    blockers.push('Falta el dominio: agrega `site` en astro.config.mjs para que la imagen al compartir sea una dirección completa.');
  }
  return blockers;
}

/** @param {string} date AAAA-MM-DD */
function dayNumber(date) {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/** @param {string} date AAAA-MM-DD */
function longDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
}

/**
 * Aviso cuando la última temporada termina en menos de 60 días, ya terminó o no hay ninguna.
 * @param {{ settings: { seasons: { deliverTo: string }[] }, today: string }} input today en AAAA-MM-DD de Lima
 * @returns {string | null}
 */
export function seasonWarning({ settings, today }) {
  if (settings.seasons.length === 0) {
    return 'No hay ninguna temporada de venta: agrega una en src/data/store-settings.ts.';
  }
  // AAAA-MM-DD ordena como texto.
  const last = settings.seasons.map((s) => s.deliverTo).sort().at(-1);
  const daysLeft = dayNumber(last) - dayNumber(today);
  if (daysLeft >= WARN_DAYS) return null;
  const verb = daysLeft < 0 ? 'terminó' : 'termina';
  return `La venta ${verb} el ${longDate(last)}: agrega la temporada siguiente en src/data/store-settings.ts.`;
}

async function main() {
  const { catalog } = await import('../src/data/catalog.ts');
  const { storeSettings } = await import('../src/data/store-settings.ts');
  const { default: config } = await import('../astro.config.mjs');

  const today = new Date(Date.now() - LIMA_OFFSET_MS).toISOString().slice(0, 10);
  const warning = seasonWarning({ settings: storeSettings, today });
  if (warning) {
    // En GitHub Actions sale como advertencia amarilla en la corrida.
    console.log(process.env.GITHUB_ACTIONS === 'true' ? `::warning::${warning}` : `Aviso: ${warning}`);
  }

  const blockers = launchBlockers({ catalog, settings: storeSettings, site: config.site });
  if (blockers.length === 0) {
    console.log('Listo para publicar: datos reales y dominio configurado.');
    return;
  }

  const lines = [
    'Todavía no se puede publicar.',
    '',
    'Bloquea:',
    ...blockers.map((b) => `  - ${b}`),
    '',
    'Cuando esté resuelto: pon isSample: false en ambos archivos y agrega `site` en astro.config.mjs.',
  ];
  console.error(lines.join('\n'));
  process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
