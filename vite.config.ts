import path from 'node:path';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vite';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // Heavy feature libs — lazy-loaded, separate chunks
          if (id.includes('/pdfmake/') || id.includes('/vfs_fonts/')) return 'pdfmake';
          if (id.includes('/recharts/')) return 'recharts';
          if (id.includes('/@fullcalendar/')) return 'fullcalendar';
          // Core vendor — stable, rarely changes, one cacheable chunk
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/react-router') ||
            id.includes('/@tanstack/') ||
            id.includes('/scheduler/')
          )
            return 'vendor-core';
          // UI framework — radix + lucide, changes with shadcn updates
          if (id.includes('/@radix-ui/') || id.includes('/lucide-react/'))
            return 'vendor-ui';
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
