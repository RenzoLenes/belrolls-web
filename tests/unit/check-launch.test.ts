import { describe, expect, it } from 'vitest';
import { launchBlockers, seasonWarning } from '../../scripts/check-launch.mjs';

// El proyecto no trae @types/node: los módulos de Node se usan con un tipo mínimo.
type ExecFileSync = (file: string, args: string[], options: object) => string;
const { execFileSync } = (await import('node:child_process' as string)) as { execFileSync: ExecFileSync };
const nodeBin = (globalThis as unknown as { process: { execPath: string } }).process.execPath;

// Control de salida: no se publica con datos de muestra ni sin dominio (spec §9).

const ready = { catalog: { isSample: false }, settings: { isSample: false }, site: 'https://belrolls.com' };

describe('launchBlockers', () => {
  it('sin muestras y con dominio no hay nada que bloquee', () => {
    expect(launchBlockers(ready)).toEqual([]);
  });

  it('bloquea por catálogo de muestra, ajustes de muestra y falta de dominio', () => {
    expect(launchBlockers({ ...ready, catalog: { isSample: true } })).toHaveLength(1);
    expect(launchBlockers({ ...ready, settings: { isSample: true } })).toHaveLength(1);
    expect(launchBlockers({ ...ready, site: undefined })).toHaveLength(1);
    expect(launchBlockers({ catalog: { isSample: true }, settings: { isSample: true }, site: undefined })).toHaveLength(3);
  });
});

// Aviso de fin de venta: no bloquea, pero avisa con tiempo para cargar la temporada siguiente.
describe('seasonWarning', () => {
  const settings = { seasons: [{ deliverTo: '2027-12-31' }] };
  const ending = 'La venta termina el 31 de diciembre de 2027: agrega la temporada siguiente en src/data/store-settings.ts.';

  it('con 60 días o más no avisa', () => {
    expect(seasonWarning({ settings, today: '2027-11-01' })).toBeNull();
    expect(seasonWarning({ settings, today: '2027-10-31' })).toBeNull();
  });

  it('con 59 días avisa cuándo termina', () => {
    expect(seasonWarning({ settings, today: '2027-11-02' })).toBe(ending);
  });

  it('si ya terminó, lo dice en pasado', () => {
    expect(seasonWarning({ settings, today: '2028-01-01' })).toMatch(/^La venta terminó el 31 de diciembre de 2027/);
  });

  it('con varias temporadas mira la que termina más tarde', () => {
    const two = { seasons: [{ deliverTo: '2027-12-31' }, { deliverTo: '2027-01-31' }] };
    expect(seasonWarning({ settings: two, today: '2027-01-20' })).toBeNull();
  });

  it('sin temporadas avisa que no hay ninguna', () => {
    expect(seasonWarning({ settings: { seasons: [] }, today: '2027-01-20' })).toBe(
      'No hay ninguna temporada de venta: agrega una en src/data/store-settings.ts.',
    );
  });
});

describe('pnpm check:launch', () => {
  it('con los datos reales termina bien', () => {
    const out = execFileSync(nodeBin, ['scripts/check-launch.mjs'], { encoding: 'utf8', stdio: 'pipe' });
    expect(out).toContain('Listo para publicar');
    expect(out).not.toContain('Datos que debe confirmar');
  });
});
