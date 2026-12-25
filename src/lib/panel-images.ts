import { getImage } from 'astro:assets';
import type { PanelCatalog } from '../domain/types';
import { flavorImage } from './flavor-images';

// Fotos de los sabores de la casa para las tarjetas del POS, en WebP del tamaño de la
// tarjeta. Un producto creado desde el panel no tiene foto: la tarjeta muestra su inicial.
// Solo corre en el servidor (páginas .astro).
export async function catalogImages(catalog: PanelCatalog): Promise<Record<string, string>> {
  const images: Record<string, string> = {};
  await Promise.all(
    catalog.products
      .filter((p) => p.image)
      .map(async (p) => {
        try {
          const img = await getImage({ src: flavorImage(p.image!), width: 360, format: 'webp' });
          images[p.id] = img.src;
        } catch {
          // Archivo que ya no existe: sin foto.
        }
      }),
  );
  // El rol armado usa la foto del rol base del armador de la web.
  for (const p of catalog.products) if (p.kind === 'custom_roll' && !images[p.id]) images[p.id] = '/builder/base.webp';
  return images;
}
