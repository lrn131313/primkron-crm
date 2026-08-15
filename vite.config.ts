import path from 'node:path';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vite';
import { devPdfApi } from './vite.dev-pdf';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        /**
         * Bucăţile mărunte se lipesc de vecinii lor.
         *
         * 🟥 Măsurat pe 15 aug 2026, pe build real, reţea „Fast 4G", memoria
         * browserului goală: o singură apăsare pe „Stoc" din meniu cerea **57
         * de fişiere JavaScript** — aproape toate de 1–3 KB. În total vreo 60
         * KB, adică nimic. Dar 57 de drumuri dus-întors pe o reţea de telefon
         * se aşază la coadă şi fac **1747 ms de ecran gol**.
         *
         * Comparaţie: nu cară greutatea, cară numărul de drumuri. 57 de
         * pungi cu câte o roşie fiecare, în loc de trei sacoşe.
         *
         * Rollup taie automat, pe cont propriu, tot ce e folosit de mai multe
         * pagini — de aici mulţimea de fişierele minuscule. `experimentalMinChunkSize`
         * îi spune: sub pragul ăsta, nu mai face fişier separat, pune codul
         * lângă cel care oricum îl cere. Bucăţile numite mai jos (`vendor`,
         * `recharts`, `pdfmake`, `fullcalendar`) rămân neatinse.
         *
         * ⚠️ „experimental" e numele de la Rollup, nu o judecată: opţiunea e
         * stabilă de la Rollup 3.x şi e recomandarea lor pentru exact cazul
         * ăsta. Dacă se schimbă la o versiune viitoare, semnul e o eroare de
         * încărcare a modulelor la pornire, nu o degradare tăcută.
         */
        experimentalMinChunkSize: 20_000,
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // Heavy feature libs — lazy-loaded, separate chunks.
          if (id.includes('/pdfmake/') || id.includes('/vfs_fonts/')) return 'pdfmake';
          if (id.includes('/recharts/')) return 'recharts';
          if (id.includes('/@fullcalendar/')) return 'fullcalendar';
          // One big vendor chunk for everything React-touching. Splitting
          // React from Radix/lucide caused a chunk-load ordering bug —
          // Radix calls React.forwardRef at module init, and once
          // @tiptap/react landed in node_modules the loose `/react/` rule
          // pulled it into vendor-core too, creating a cycle. vendor-ui
          // evaluated before vendor-core resolved its React import → app
          // crashed with "Cannot read properties of undefined (reading
          // 'forwardRef')". Path matchers anchored to `/node_modules/<pkg>/`
          // so nested deps like `@tiptap/react` stay in their own chunk.
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/react-router') ||
            id.includes('/node_modules/@tanstack/') ||
            id.includes('/node_modules/scheduler/') ||
            id.includes('/node_modules/@radix-ui/') ||
            id.includes('/node_modules/lucide-react/')
          )
            return 'vendor';
        },
      },
    },
  },
  server: {
    host: '::',
    port: 8080,
    allowedHosts: true,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    // Dev-only: serve the real /api/generate-pdf inside `vite dev` (system
    // Chrome + .env.local) so the PDF lifecycle is testable on localhost.
    devPdfApi(),
    sentryVitePlugin({
      org: process.env.SENTRY_ORG || 'primkron',
      project: process.env.SENTRY_PROJECT || 'javascript-react',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: {
        name: process.env.VITE_SENTRY_RELEASE || undefined,
        setCommits: { auto: true },
      },
      sourcemaps: {
        filesToDeleteAfterUpload: ['./dist/**/*.map'],
      },
      disable: mode === 'development',
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
}));
