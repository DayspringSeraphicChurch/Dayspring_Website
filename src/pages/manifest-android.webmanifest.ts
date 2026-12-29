// The app manifest for Chrome on Android: the same as public/manifest.webmanifest, but with a plain dark launch
// screen instead of the logo. Chrome picks a "maskable" icon by size: the home screen icon wants at most about
// 332 px (83 dp) and the launch screen at least 384 px (192 dp), so the logo is offered up to 336 px and a plain
// picture from 384 px. Base.astro links this file only in Chrome on Android, because browsers that simply take
// the biggest icon would show an empty app icon.
import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';

export const prerender = true;

export const GET: APIRoute = () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  const icon = (src: string, size: number) => ({ src, sizes: `${size}x${size}`, type: 'image/png', purpose: 'maskable' });
  manifest.icons = [
    ...manifest.icons.filter((i: { purpose?: string }) => i.purpose !== 'maskable'),
    icon('/icon-192.png', 192),
    icon('/icon-336.png', 336),
    icon('/launch-plain-384.png', 384),
    icon('/launch-plain-512.png', 512),
  ];
  return new Response(JSON.stringify(manifest), { headers: { 'Content-Type': 'application/manifest+json' } });
};
