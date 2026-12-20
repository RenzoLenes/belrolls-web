import type { ImageMetadata } from 'astro';

// Fotos de los sabores de la casa: Flavor.image es un nombre de archivo dentro de src/assets/flavors.
const files = import.meta.glob<{ default: ImageMetadata }>('../assets/flavors/*.{png,jpg,jpeg,webp,avif}', {
  eager: true,
});

const byName = new Map(Object.entries(files).map(([path, mod]) => [path.split('/').pop()!, mod.default]));

export function flavorImage(fileName: string): ImageMetadata {
  const image = byName.get(fileName);
  if (!image) throw new Error(`Falta la foto del sabor en src/assets/flavors: ${fileName}`);
  return image;
}
