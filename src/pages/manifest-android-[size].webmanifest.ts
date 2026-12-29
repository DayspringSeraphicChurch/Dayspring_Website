// The app manifests for Chrome on Android: the same as public/manifest.webmanifest, but with a plain dark launch
// screen instead of the logo. Chrome picks a "maskable" icon by size, the nearest one at least as big as it wants:
// 83 dp for the home screen icon, 128 dp for the launch screen (tablets more). So the logo is offered at one size
// between those two and the plain picture at 512 px. That size depends on the phone's screen density, so
// there is one manifest per range of densities; the script in Base.astro picks it:
//   232 px: density 1.9 to 2.7 | 330 px: 2.7 to 3.75 | 440 px: 3.75 to 5
// A wrong pick would give an empty app icon, so keep 83 x highest density <= size < 128 x lowest density.
// Every other browser keeps the normal manifest.
import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';

export const prerender = true;
export const getStaticPaths = () => ['232', '330', '440'].map((size) => ({ params: { size } }));

export const GET: APIRoute = ({ params }) => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  const icon = (src: string, size: string) => ({ src, sizes: `${size}x${size}`, type: 'image/png', purpose: 'maskable' });
  manifest.icons = [
    ...manifest.icons.filter((i: { purpose?: string }) => i.purpose !== 'maskable'),
    icon(`/icon-${params.size}.png`, params.size!),
    icon('/launch-plain-512.png', '512'),
  ];
  return new Response(JSON.stringify(manifest), { headers: { 'Content-Type': 'application/manifest+json' } });
};
