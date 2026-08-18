import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Menţiunea obligatorie a regimului de marjă trăieşte în TREI locuri, şi
 * trebuie să fie aceeaşi literă în toate trei.
 *
 * # De ce trei
 *
 * | locul | de ce nu poate împrumuta |
 * |---|---|
 * | migrarea `regimul_de_tva_al_facturii` | Postgres nu poate importa din TypeScript |
 * | `src/lib/fiscal/regimMarja.ts` | ecranul şi XML-ul o citesc de aici |
 * | `api/_pdf/data/fetchInvoiceData.ts` | `api/` nu importă din `src/` — fiecare import umflă funcţia Vercel, iar planul are limită de 12 |
 *
 * Aceeaşi socoteală ca la `CONTRACT_PDF_SIGNED_URL_TTL_SECONDS`, şi acelaşi
 * leac: testul CITEŞTE celelalte fişiere ca text, în loc să le importe. E
 * singurul fir care leagă cele trei copii.
 *
 * # De ce contează litera exactă
 *
 * Textul nu e decorativ. Ajunge pe hârtia clientului ŞI în
 * `<cbc:TaxExemptionReason>` din XML-ul trimis la ANAF. Probat pe validatorul
 * public: aceeaşi factură a fost RESPINSĂ fără el (`BR-E-10`) şi acceptată cu
 * el. Formularea e cea dictată de owner pe 9 aug 2026, după ce a confirmat-o cu
 * contabilul, şi se potriveşte cu factura reală HTM 0230.
 */

const RADACINA = join(import.meta.dirname, '..', '..', '..');
const citeste = (rel: string) => readFileSync(join(RADACINA, rel), 'utf8');

/** Menţiunea, aşa cum o scrie hârtia. Sursa de comparat pentru celelalte două. */
const PE_HARTIE = citeste('api/_pdf/data/fetchInvoiceData.ts');
const IN_APLICATIE = citeste('src/lib/fiscal/regimMarja.ts');

const TEXTUL = 'Regim special conform art. 312 regimul marjei - bunuri second-hand';

/**
 * 🟥 Căutarea e FĂRĂ literă mare/mică. Prima formă folosea `includes('function
 * public.X')`, iar o migrare scrisă cu `CREATE OR REPLACE FUNCTION` (majuscule)
 * nu se potrivea — proba se uita atunci la migrarea VECHE şi cădea arătând un
 * fişier care nu mai avea ultimul cuvânt. Prins pe 18 aug 2026.
 */
/** Migrarea VIE — ultima pe număr care rescrie funcţia de regim. */
function migrareaVie(simbol: string): string {
  const dir = join(RADACINA, 'supabase/migrations');
  const potrivite = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) =>
      readFileSync(join(dir, f), 'utf8').match(new RegExp(`function\\s+public\\.${simbol}\\b`, 'i'))
    );
  if (!potrivite.length) throw new Error(`nicio migrare nu scrie \`${simbol}\``);
  return readFileSync(join(dir, potrivite[potrivite.length - 1]), 'utf8');
}

describe('menţiunea regimului de marjă, pe cele trei drumuri', () => {
  it('e aceeaşi pe hârtie şi în aplicaţie', () => {
    expect(PE_HARTIE, 'api/_pdf/data/fetchInvoiceData.ts').toContain(TEXTUL);
    expect(IN_APLICATIE, 'src/lib/fiscal/regimMarja.ts').toContain(TEXTUL);
  });

  it('e aceeaşi şi în bază', () => {
    expect(migrareaVie('regimul_de_tva_al_facturii')).toContain(TEXTUL);
  });

  it('🟥 hârtia nu-şi scrie singură menţiunea când factura o are deja', () => {
    // Textul din `api/` e o PLASĂ pentru rândurile vechi fără notă, nu sursa.
    // Dacă hârtia l-ar folosi necondiţionat, o factură a cărei menţiune s-a
    // schimbat în bază s-ar tipări cu formularea veche.
    expect(PE_HARTIE).toMatch(
      /mentiune:\s*esteMarja\s*\?\s*\(mentiune \?\? MENTIUNE_MARJA_PE_HARTIE\)/
    );
  });

  it('🟥 menţiunea ţine locul cifrei pentru AMBELE regimuri fără TVA', () => {
    // Marjă (art. 312) şi firmă neplătitoare (art. 310). Aici se uita doar la
    // marjă, iar o firmă neplătitoare tipărea „0.00" fără nicio explicaţie.
    expect(PE_HARTIE).toMatch(
      /mentiuneInLocDeCifra\s*=\s*esteMarja \|\| \(faraTva && mentiune !== null\)/
    );
  });

  it('şablonul tipăreşte menţiunea în loc de cifră, nu lângă ea', () => {
    const sablon = citeste('api/_pdf/templates/invoice/factura.html');
    expect(sablon).toContain('{{#if ../invoice.mentiune_in_loc_de_cifra}}{{../invoice.mentiune}}');
    expect(sablon).toContain('{{else}}{{this.vat_amount}}{{/if}}');
  });
});
