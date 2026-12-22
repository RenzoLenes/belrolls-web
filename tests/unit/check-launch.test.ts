import { describe, expect, it } from 'vitest';
import { launchBlockers } from '../../scripts/check-launch.mjs';

// El proyecto no trae @types/node: los módulos de Node se usan con un tipo mínimo.
type ExecFileSync = (file: string, args: string[], options: object) => string;
const { execFileSync } = (await import('node:child_process' as string)) as { execFileSync: ExecFileSync };
const nodeBin = (globalThis as unknown as { process: { execPath: string } }).process.execPath;

// Control de salida: no se publica con datos de muestra ni sin dominio (spec §9).

const ready = { catalog: { isSample: false }, settings: { isSample: false }, site: 'https://belrolls.pe' };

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

describe('pnpm check:launch', () => {
  it('con los datos de muestra actuales termina con error y lista lo pendiente', () => {
    let status = 0;
    let out = '';
    try {
      execFileSync(nodeBin, ['scripts/check-launch.mjs'], { encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      const err = e as { status: number; stdout: string; stderr: string };
      status = err.status;
      out = err.stdout + err.stderr;
    }
    expect(status).toBe(1);
    for (const text of [
      'Todavía no se puede publicar',
      'El catálogo tiene valores de muestra',
      'Los ajustes de la tienda tienen valores de muestra',
      'Falta el dominio',
      'Precio base y precio de cada relleno, cobertura y topping',
      'Qué coberturas y toppings ofrece de verdad.',
      'la cobertura y el topping que quieras',
      'Lista de sabores de la casa con su precio',
      'anticipación',
      'viernes 25',
      'Logo original y fotos sin texto encima',
      'el rol generado se parece al suyo',
      '«hechos a mano»',
      'Arma o elige',
      'Revisa tu pedido',
      'Confirma por WhatsApp',
      'Lúcuma con chocolate',
    ]) {
      expect(out).toContain(text);
    }
    // Ella confirmó que el máximo es 1 topping: ya no queda pendiente.
    expect(out).not.toContain('buen máximo');
  });
});
