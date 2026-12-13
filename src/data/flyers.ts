// Event flyers in src/assets/flyers, looked up by file name (without .jpg).
import type { ImageMetadata } from 'astro';
const files = import.meta.glob<{ default: ImageMetadata }>('../assets/flyers/*.{jpg,jpeg,png,webp}', { eager: true });
export const flyers: Record<string, ImageMetadata> = Object.fromEntries(
  Object.entries(files).map(([path, mod]) => [path.split('/').pop()!.replace(/\.[^.]+$/, ''), mod.default]),
);
export const flyerFor = (name?: string) => (name ? flyers[name] : undefined);

/** An uploaded flyer (Admin → Events) is stored as a full web address instead of a file name. */
export const flyerUrl = (name?: string) => (name && /^https?:\/\//.test(name) ? name : '');
