import type { Catalog } from '../data/catalog';
import type { StoreSettings } from '../data/store-settings';

// Catálogo y ajustes que la página incrusta en <script type="application/json" id="store-data">.
// Los scripts del navegador leen los datos solo de ahí, nunca importando src/data.
export interface StoreData {
  catalog: Catalog;
  settings: StoreSettings;
}

export const STORE_DATA_ID = 'store-data';

// Para la página: JSON seguro dentro de <script> (un «</script>» en un texto no lo cierra).
export function serializeStoreData(data: StoreData): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

let cached: StoreData | null = null;

export function readStoreData(): StoreData {
  if (cached) return cached;
  const node = document.getElementById(STORE_DATA_ID);
  if (!node?.textContent) throw new Error(`Falta #${STORE_DATA_ID} en la página`);
  cached = JSON.parse(node.textContent) as StoreData;
  return cached;
}
