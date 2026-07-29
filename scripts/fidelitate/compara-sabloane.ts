/**
 * Hârtia pe care o tipărește dealerul vine din codul de azi?
 *
 * # Problema
 *
 * Șabloanele NU stau în cod. Codul (`src/templates/defaults/`) e doar rețeta;
 * ce se tipărește stă în baza de date, în `dealership_document_templates`, pus
 * acolo de `scripts/seed-default-templates.ts`. Între cele două nu există nicio
 * legătură automată.
 *
 * Ce înseamnă asta, concret: poți repara un document, poți avea toate testele
 * verzi, poți da push — și dealerul să tipărească în continuare textul de acum
 * două luni. Nimic nu te avertizează. Nu e o ipoteză: măsurat pe 29 iulie 2026,
 * baza avea 294 de rânduri, din care 287 moarte și 7 active, și NICIO coloană
 * care să spună din ce versiune de cod vine cel viu.
 *
 * # Ce face unealta asta
 *
 * Randează șabloanele din cod exact ca seed-ul (aceleași extensii de editor,
 * deci același HTML) și le compară cu rândurile ACTIVE din bază. Spune, pentru
 * fiecare tip: identice, diferite, sau lipsă.
 *
 * E cel mai ieftin control pe care îl poți face înainte să crezi că ai reparat
 * ceva. „Diferit" nu e o eroare — înseamnă „mai trebuie rulat seed-ul".
 *
 * # Cum se rulează
 *
 *   source .env.local && npx tsx scripts/fidelitate/compara-sabloane.ts
 *
 * Cod de ieșire 0 dacă toate se potrivesc, 1 dacă vreunul diferă — ca să poată
 * fi pus într-o verificare automată mai târziu.
 *
 * Importuri relative: scripturile rulează sub tsx, în afara Vite.
 */
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { generateHTML } from '@tiptap/html';
import { buildEditorExtensions } from '../../src/components/contracts/document-editor/editorExtensions';
import { DEFAULT_TEMPLATES } from '../../src/templates/defaults/index';

const amprenta = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error(
    'Lipsesc variabilele de mediu. Trebuie VITE_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY — rulează întâi `source .env.local`.'
  );
  process.exit(2);
}

const db = createClient(url, serviceKey);

const { data: randuri, error } = await db
  .from('dealership_document_templates')
  .select('document_type, body_html, created_at')
  .is('dealership_id', null)
  .eq('is_active', true);
if (error) throw error;

const inBaza = new Map((randuri ?? []).map((r) => [r.document_type, r]));

let diferite = 0;
console.log('tip                 cod          bază         stare');
console.log('─'.repeat(64));

for (const sablon of DEFAULT_TEMPLATES) {
  const htmlDinCod = generateHTML(sablon.body, buildEditorExtensions());
  const randul = inBaza.get(sablon.documentType);
  const aCod = amprenta(htmlDinCod);

  if (!randul) {
    diferite++;
    console.log(`${sablon.documentType.padEnd(19)} ${aCod}  ${'—'.padEnd(12)} LIPSEȘTE din bază`);
    continue;
  }
  const aBaza = amprenta(randul.body_html ?? '');
  const potrivit = aCod === aBaza;
  if (!potrivit) diferite++;
  const varsta = randul.created_at ? ` (pus la ${randul.created_at.slice(0, 10)})` : '';
  console.log(
    `${sablon.documentType.padEnd(19)} ${aCod}  ${aBaza}  ${potrivit ? 'la fel' : `DIFERIT${varsta}`}`
  );
}

console.log('─'.repeat(64));
if (diferite === 0) {
  console.log('Toate cele 7 șabloane din bază vin din codul de acum. Nimic de făcut.');
  process.exit(0);
}
console.log(
  `${diferite} șablon(e) diferă de cod. Hârtia dealerului NU e cea din cod.\n` +
    'Rulează: source .env.local && npx tsx scripts/seed-default-templates.ts'
);
process.exit(1);
