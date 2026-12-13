import { defineMiddleware } from 'astro:middleware';
import { loadSettings } from './lib/settings';

// Before each page is drawn, bring in the latest Admin → Site settings (cached for a minute).
// API routes and pages built ahead of time skip this.
export const onRequest = defineMiddleware(async (ctx, next) => {
  if (!ctx.isPrerendered && !ctx.url.pathname.startsWith('/api/')) await loadSettings();
  return next();
});
