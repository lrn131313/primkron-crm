/**
 * Tipărește un document REAL și măsoară unde a nimerit cerneala pe hârtie.
 *
 * # De ce există
 *
 * Testele de mai sus verifică cifrele din cod. Cifra poate fi corectă și
 * documentul tot strâmb — de la o clasă CSS moștenită, de la un subsol pe altă
 * margine, de la Chromium care rotunjește altfel. Singura dovadă că un act arată
 * bine e actul tipărit, măsurat cu ruler.
 *
 * Măsurătoarea folosește `pdftotext -bbox`, care dă pentru fiecare vorbă
 * dreptunghiul în care a fost desenată, în puncte tipografice (1 pt = 1/72 inch).
 *
 * # Cum se cheamă
 *
 *   set -a; source .env.local; set +a
 *   PDF_LOCAL_CHROME=/usr/bin/google-chrome npx tsx scripts/fidelitate/masoara-pdf.ts
 *
 * Fără `PDF_LOCAL_CHROME` încearcă binarul împachetat pentru Lambda, care pe
 * calculator nu pornește.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { renderHtmlToPdf } from '../../api/_pdf/renderer.js';
import { marginile } from '../../api/_pdf/utils/geometriaPaginii.js';
import { renderBodyHtmlDocument } from '../../api/_pdf/utils/template-engine.js';

const PT_PE_MM = 72 / 25.4;
const mm = (pt: number) => Number((pt / PT_PE_MM).toFixed(2));

const url = process.env.VITE_SUPABASE_URL;
const cheie = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !cheie) {
  console.error('lipsesc VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const db = createClient(url, cheie, { auth: { persistSession: false } });

/** Ce documente măsurăm și de unde le luăm textul. */
const TIPURI = process.argv[2]
  ? [process.argv[2]]
  : ['cvc_national', 'cvc_cadru', 'anexa_spec', 'gdpr', 'oferta', 'pvr'];

const dosar = mkdtempSync(join(tmpdir(), 'masoara-pdf-'));

interface Cutie {
  x: number;
  y: number;
  pagina: number;
}

/** Toate vorbele din PDF, cu dreptunghiul fiecăreia, în milimetri. */
function vorbele(cale: string): Cutie[] {
  const xml = execFileSync('pdftotext', ['-bbox', cale, '-'], { encoding: 'utf8' });
  const cutii: Cutie[] = [];
  let pagina = 0;
  for (const linie of xml.split('\n')) {
    if (linie.includes('<page ')) pagina += 1;
    const m = linie.match(/<word xMin="([\d.]+)" yMin="([\d.]+)"/);
    if (m) cutii.push({ x: mm(Number(m[1])), y: mm(Number(m[2])), pagina });
  }
  return cutii;
}

for (const tip of TIPURI) {
  // Textul îngheţat al unui document real de tipul ăsta; altfel, șablonul global.
  const { data: contract } = await db
    .from('contracts')
    .select('contract_number, body_html')
    .eq('document_type', tip)
    .not('body_html', 'is', null)
    .limit(1)
    .maybeSingle();

  let corp = contract?.body_html ?? null;
  if (!corp) {
    const { data: sablon } = await db
      .from('dealership_document_templates')
      .select('body_html')
      .eq('document_type', tip)
      .is('dealership_id', null)
      .maybeSingle();
    corp = sablon?.body_html ?? null;
  }
  if (!corp) {
    console.log(`${tip.padEnd(14)} — n-am găsit nici document, nici șablon`);
    continue;
  }

  const html = renderBodyHtmlDocument(corp, undefined, tip);
  const pdf = await renderHtmlToPdf(html, undefined, tip);
  const cale = join(dosar, `${tip}.pdf`);
  writeFileSync(cale, pdf);

  const cutii = vorbele(cale);
  const pagini = Math.max(...cutii.map((c) => c.pagina), 0);
  const stangaMasurata = Math.min(...cutii.map((c) => c.x));
  const m = marginile(tip);

  const diferenta = Number((stangaMasurata - m.stanga).toFixed(2));
  const semn = Math.abs(diferenta) <= 1 ? 'OK' : '🟥';
  console.log(
    `${tip.padEnd(14)} pagini: ${pagini}  ` +
      `stânga cerută: ${String(m.stanga).padStart(5)} mm  ` +
      `stânga măsurată: ${String(stangaMasurata).padStart(6)} mm  ` +
      `diferență: ${String(diferenta).padStart(6)} mm  ${semn}`
  );
}

console.log(`\nPDF-urile au rămas în ${dosar}`);
