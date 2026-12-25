import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Regla del repo: nunca «Cargando» ni «…» como estado de carga.
const ROOTS = ['src/components/panel', 'src/pages/panel', 'src/layouts/PanelLayout.astro'];

function files(path: string): string[] {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).flatMap((n) => files(join(path, n)));
}

describe('texto de carga prohibido', () => {
  const all = ROOTS.flatMap(files);

  it('revisa al menos un archivo', () => {
    expect(all.length).toBeGreaterThan(0);
  });

  it.each(all)('%s no dice «Cargando» ni usa «…»', (file) => {
    const src = readFileSync(file, 'utf8');
    expect(src).not.toMatch(/cargando/i);
    expect(src).not.toContain('…');
  });
});
