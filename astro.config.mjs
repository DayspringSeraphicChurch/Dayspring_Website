// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://www.dayspringseraphicchurch.org',
  // Legacy pages live in /public and are served unchanged at their old URLs.
  trailingSlash: 'ignore',
  build: { format: 'directory' },
});
