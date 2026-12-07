// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Static site. Vercel detects Astro and runs `npm run build`, serving dist/.
export default defineConfig({
  // Used for canonical and Open Graph URLs.
  site: 'https://charsiuroadmap.vercel.app',
  integrations: [react()],
  // One page at a time: src/middleware.ts sets the page's locale in module state (src/i18n/locale.ts).
  build: { concurrency: 1 },
});
