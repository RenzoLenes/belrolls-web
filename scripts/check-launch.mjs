// Control de salida (spec §9): termina con error mientras el catálogo o los ajustes sean de
// muestra, o mientras no haya dominio en astro.config.mjs (sin él, la imagen al compartir por
// WhatsApp o Facebook queda con una ruta relativa y no se ve).
// Uso: pnpm check:launch
import { pathToFileURL } from 'node:url';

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

// Datos que ella debe confirmar antes de publicar (spec §9).
const pendingData = [
  'Precio base y precio de cada relleno, cobertura y topping.',
  'Qué coberturas y toppings ofrece de verdad, y si 3 toppings es un buen máximo.',
  'Lista de sabores de la casa con su precio.',
  'Con cuánta anticipación recibe pedidos (valor de muestra: 24 horas).',
  'Fechas en que la cocina está abierta (dato del post: 21 al 31 de diciembre) y si entrega el viernes 25, Navidad.',
  'Logo original y fotos sin texto encima.',
  'Visto bueno de que el rol generado se parece al suyo.',
];

// Textos escritos para la web que ella todavía no aprobó.
const pendingCopy = (flavors) => [
  'Nota a mano de la portada: «hechos a mano» (src/components/Hero.astro).',
  'Párrafo de la portada: «Roles de canela hechos a pedido. Arma el tuyo con relleno, cobertura y toppings, o elige un sabor de la casa.» (src/components/Hero.astro).',
  'Los tres pasos de «Cómo pedir» (src/components/HowToOrder.astro):',
  '  1. Arma o elige: «Arma tu rol con el relleno, la cobertura y los toppings que quieras, o elige un sabor de la casa.»',
  '  2. Revisa tu pedido: «Ajusta las cantidades, elige el día de entrega y deja tu nombre y distrito.»',
  '  3. Confirma por WhatsApp: «El mensaje sale listo con todo tu pedido: lo envías y te confirmamos.»',
  'Descripción de cada sabor (src/data/catalog.ts):',
  ...flavors.map((f) => `  - ${f.name}: «${f.description}»`),
];

async function main() {
  const { catalog } = await import('../src/data/catalog.ts');
  const { storeSettings } = await import('../src/data/store-settings.ts');
  const { default: config } = await import('../astro.config.mjs');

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
    'Datos que debe confirmar ella (spec §9):',
    ...pendingData.map((d, i) => `  ${i + 1}. ${d}`),
    '',
    'Textos que necesitan su visto bueno:',
    ...pendingCopy(catalog.flavors).map((c) => `  ${c}`),
    '',
    'Cuando todo esté confirmado: pon isSample: false en ambos archivos y agrega `site` en astro.config.mjs.',
  ];
  console.error(lines.join('\n'));
  process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
