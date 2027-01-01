// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { events } from './src/data/events';
import { sermons } from './src/data/sermons';
import { letters } from './src/data/letters';
import { courses } from './src/data/learn';
import { discussions } from './src/data/discussions';

// Item pages are drawn on demand, so list them for Google's sitemap here.
const SITE = 'https://www.dayspringsc.org';
const itemPages = [
  ...events.filter((e) => !e.href).map((e) => `/events/${e.slug}/`),
  ...sermons.map((s) => `/sermons/${s.slug}/`),
  ...sermons.filter((s) => discussions[s.id]).map((s) => `/sermon-discussions/${s.slug}/`),
  ...letters.map((l) => `/pastors-desk/${l.slug}/`),
  ...courses.filter((c) => c.slug !== 'school-of-ministry').map((c) => `/learn/${c.slug}/`),
].map((p) => SITE + p);

export default defineConfig({
  site: SITE,
  // Legacy pages live in /public and are served unchanged at their old URLs.
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  // Pages are built when first visited and kept in Vercel's cache; each one quietly re-checks
  // at most once a minute, so changes made in Admin → Site settings go live within about a minute.
  // /api/* and the calendar files always run fresh.
  output: 'server',
  adapter: vercel({ maxDuration: 60, isr: { expiration: 60, exclude: [/^\/api\//, /^\/ics\//] } }),
  // sitemap-index.xml for Google — public pages only (no admin, student portal, previews or redirects).
  // React (with Tailwind + shadcn/ui) is used only for admin screens; see src/styles/ui.css.
  vite: { plugins: [tailwindcss()] },
  integrations: [react(), sitemap({ customPages: itemPages, filter: (page) => !/\/(Jay-of-clay-09|learn\/portal|account|ics|speak)\/|\/(About_Us|Contact_Us|thankyou|Sermons|GOAP|Testimony|Announcements|powerforexploit)/.test(page) })],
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
    '/Contact_Us/contact.html': '/contact/',
    '/Contact_Us': '/contact/',
    '/thankyou.html': '/contact/',
    '/Sermons/Messages.html': '/sermons/',
    '/GOAP.2025/GOP.2026.html': '/events/gap-convention-2026/',
    '/live/travailing-prayer': '/live/nmnm/',
  },
});
