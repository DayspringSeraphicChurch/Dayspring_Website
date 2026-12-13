// Shrink a photo in the browser (max 2400 px, WebP) and upload it to the public `site-media` bucket.
import { supabase } from '@/scripts/chat';

export async function shrink(file: File, max = 2400): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not read that picture'))), 'image/webp', 0.82));
}

/** Upload and return the photo's public address. `folder` like "events/youth-camp". */
export async function uploadPhoto(file: File, folder: string, name = 'photo'): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP photo.');
  const blob = await shrink(file);
  const path = `${folder}/${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${Date.now()}.webp`;
  const sb = supabase()!;
  const { error } = await sb.storage.from('site-media').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' });
  if (error) throw error;
  return sb.storage.from('site-media').getPublicUrl(path).data.publicUrl;
}
