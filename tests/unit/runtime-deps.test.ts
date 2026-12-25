import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';

// En la imagen de Docker (pnpm, node_modules estricto) el servidor compilado busca `sharp` en
// node_modules/sharp: si no es dependencia directa, /_image responde 500 y las fotos del panel
// salen rotas. En local no falla, por eso se fija aquí.
describe('dependencias de producción', () => {
  it('sharp es dependencia directa', () => {
    expect(pkg.dependencies).toHaveProperty('sharp');
  });
});
