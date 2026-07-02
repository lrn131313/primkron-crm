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
