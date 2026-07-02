import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv, type Plugin } from 'vite';

/**
 * DEV-ONLY /api/generate-pdf — mounts the REAL Vercel handler
 * (api/generate-pdf.ts) inside the vite dev server so „Marchează generat" /
 * „Descarcă PDF" work on localhost too (user 2026-07-02). On Vercel the
 * function is deployed normally and this plugin never applies (`apply:
 * 'serve'`, so it is excluded from `vite build`).
 *
 * How it works:
 *  * the handler module is loaded through `server.ssrLoadModule` — vite
 *    transpiles the api/ TypeScript (incl. the NodeNext `./x.js` specifiers)
 *    on the fly, and `import.meta.url` still points at the real files so the
 *    font/template `readFileSync` calls in template-engine.ts resolve;
 *  * the Supabase env the handler needs is copied from .env.local into
 *    process.env (vite loads .env files but does not populate process.env);
 *  * the renderer gets PDF_LOCAL_CHROME pointing at the system browser — the
 *    @sparticuz/chromium binary is packaged for the Lambda runtime;
 *  * req/res are adapted to the tiny VercelRequest/VercelResponse surface the
 *    handler actually uses (json body + status/json/send/setHeader).
 */

const HANDLER_ENV_KEYS = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
];

const LOCAL_CHROME_CANDIDATES = [
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export function devPdfApi(): Plugin {
  return {
    name: 'dev-api-generate-pdf',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '');
      for (const key of HANDLER_ENV_KEYS) {
        if (!process.env[key] && env[key]) process.env[key] = env[key];
      }
      if (!process.env.PDF_LOCAL_CHROME) {
        const chrome = LOCAL_CHROME_CANDIDATES.find((p) => fs.existsSync(p));
        if (chrome) process.env.PDF_LOCAL_CHROME = chrome;
      }

      server.middlewares.use('/api/generate-pdf', (req, res) => {
        void (async () => {
          try {
            const mod = await server.ssrLoadModule('/api/generate-pdf.ts');
            const handler = mod.default as (req: unknown, res: unknown) => Promise<unknown>;

            const body = await readJsonBody(req);
            // Vercel parses the JSON body onto req; mirror that.
            (req as IncomingMessage & { body: unknown }).body = body;

            // Minimal VercelResponse adapter over node's ServerResponse —
            // only the members the handler calls (status/json/send/setHeader).
            const vres = res as ServerResponse & {
              status: (code: number) => typeof vres;
              json: (payload: unknown) => typeof vres;
              send: (payload: Buffer | string) => typeof vres;
            };
            vres.status = (code: number) => {
              res.statusCode = code;
              return vres;
            };
            vres.json = (payload: unknown) => {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(payload));
              return vres;
            };
            vres.send = (payload: Buffer | string) => {
              res.end(payload);
              return vres;
            };

            await handler(req, vres);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            server.config.logger.error(`[dev-pdf] ${message}`);
            if (!res.writableEnded) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: `Dev PDF middleware: ${message}` }));
            }
          }
        })();
      });
    },
  };
}
