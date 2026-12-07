// @ts-check
import { defineConfig, envField } from 'astro/config';
import react from '@astrojs/react';

// Static site. Vercel detects Astro and runs `npm run build`, serving dist/.
export default defineConfig({
  // Used for canonical and Open Graph URLs.
  site: 'https://charsiuroadmap.vercel.app',
  integrations: [react()],
  env: {
    schema: {
      // Which languages are built and linked (src/i18n/locale.ts): a comma list such as
      // "en" or "en,zh-hans,yue", or "all". Unset: every language in `npm run dev`, English
      // only in `npm run build`, so unfinished translations stay off the public site.
      ENABLED_LOCALES: envField.string({ context: 'client', access: 'public', optional: true }),
    },
  },
  // One page at a time: src/middleware.ts sets the page's locale in module state (src/i18n/locale.ts).
  build: { concurrency: 1 },
});
