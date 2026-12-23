import { getViteConfig } from 'astro/config';

// getViteConfig deja compilar componentes .astro (Container API) dentro de Vitest.
export default getViteConfig({
  test: { include: ['tests/unit/**/*.test.{ts,tsx}'], setupFiles: ['tests/setup.ts'] },
});
