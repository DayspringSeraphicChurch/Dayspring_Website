// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

export default defineConfig({
  site: 'https://www.dayspringseraphicchurch.org',
  // Legacy pages live in /public and are served unchanged at their old URLs.
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  // Pages are static; only /api/* runs as a Vercel function.
  adapter: vercel({ maxDuration: 60 }),
  // Old About page now lives at /about/ (its anchors map to the new sub-pages).
  redirects: {
    '/About_Us/aboutus.html': '/about/',
    '/About_Us': '/about/',
    '/Testimony/testimony.html': '/testimonies/',
    '/Testimony': '/testimonies/',
    '/Announcements/announcement.html': '/announcements/',
    '/Announcements': '/announcements/',
    '/powerforexploit/pfe.html': '/power-for-exploit/',
    '/powerforexploit': '/power-for-exploit/',
  },
});
