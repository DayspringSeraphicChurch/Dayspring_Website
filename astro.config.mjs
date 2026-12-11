// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://www.dayspringsc.org',
  // Legacy pages live in /public and are served unchanged at their old URLs.
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  // Pages are static; only /api/* runs as a Vercel function.
  adapter: vercel({ maxDuration: 60 }),
  // sitemap-index.xml for Google — public pages only (no admin, student portal, previews or redirects).
  integrations: [sitemap({ filter: (page) => !/\/(admin|learn\/portal|pastors-desk\/admin|live\/admin|ics)\/|\/(About_Us|Testimony|Announcements|powerforexploit)/.test(page) })],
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
