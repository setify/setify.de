import { defineConfig, envField } from 'astro/config';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://setify.de',
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  integrations: [sitemap()],
  // Secrets werden zur Laufzeit aus process.env gelesen und nicht ins Bundle geschrieben.
  env: {
    schema: {
      RESEND_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      RESEND_FROM: envField.string({ context: 'server', access: 'secret', optional: true }),
      CONTACT_TO: envField.string({ context: 'server', access: 'secret', optional: true }),
      TURNSTILE_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: { include: ['gsap', 'gsap/ScrollTrigger', 'gsap/SplitText', 'lenis', 'zod'] },
  },
  redirects: {
    '/kontakt': '/#kontakt',
    '/cookie-richtlinie-eu': '/datenschutz',
    '/2024/08/10/hello-world': '/',
    '/category/uncategorized': '/',
  },
});
