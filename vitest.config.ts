import path from 'node:path';
import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: [
      'src/**/*.{test,spec}.{ts,tsx}',
      'api/**/__tests__/*.{test,spec}.ts',
      // 🟥 Funcţiile de margine nu intrau în nicio verificare — nici `tsc`, nici
      // Vitest. Partea lor pură (texte, date, calcule) stă în fişiere fără
      // niciun import din Deno, exact ca să poată fi probată de aici.
      'supabase/functions/**/__tests__/*.{test,spec}.ts',
    ],
    pool: 'forks',
    poolOptions: {
      forks: {
        maxForks: 1,
        execArgv: ['--max-old-space-size=4096'],
      },
    },
    fileParallelism: false,
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
});
