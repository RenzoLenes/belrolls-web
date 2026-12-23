// Siembra el catálogo del panel desde src/data/catalog.ts (idempotente).
import { catalog } from '../src/data/catalog';
import { seedCatalog } from '../src/server/catalog/seed';
import { getDb } from '../src/server/db/client';

const { inserted } = await seedCatalog(getDb(), catalog);
console.log(`Catálogo sembrado: ${inserted} filas nuevas`);
process.exit(0);
