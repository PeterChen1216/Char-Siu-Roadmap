// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Static site. Vercel detects Astro and runs `npm run build`, serving dist/.
export default defineConfig({
  integrations: [react()],
});
