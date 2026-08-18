import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Un act emis nu se mai rescrie. Nici antetul, nici LINIILE.
 *
 * ## Ce se vedea
 *
 * 🟥 Măsurat pe 18 aug 2026, pe factura REALĂ PKR-2026-0002 — număr fiscal
 * atribuit, 37.500 lei — cu schimbările date înapoi:
 *
 *     1) schimbă linia : A TRECUT
 *     2) adaugă linie  : A TRECUT   ← se putea STRECURA o linie pe un act emis
 *     3) şterge linia  : A TRECUT   ← se putea GOLI un act emis
 *
 * Paza din bază se uita DOAR la `anaf_status`. Dar numărul fiscal se dă la
 * „Emite factura", iar starea ANAF rămâne `draft` până e trimisă. Între cele
 * două momente actul avea număr, putea fi tipărit şi dat clientului — şi totuşi
 * îşi putea schimba liniile în tăcere.
 *
 * Comparaţie: chitanţierul are numere tipărite. Odată ce ai rupt fila şi ai scris
 * pe ea, nu mai adaugi un rând — scrii o chitanţă de corecţie. Aici se putea
 * adăuga rândul pe fila deja ruptă.
 *
 * ## Singura excepţie
 *
 * `create_storno_invoice` scrie stornul CU numărul lui fiscal, apoi îi copiază
 * liniile negate. Ca să nu-şi blocheze propriile linii, aprinde un semn local
 * tranzacţiei care poartă ID-ul ACELEI facturi, şi îl stinge imediat după.
 *
 * Prima variantă a fost `xmin = pg_current_xact_id()::xid`. Controlul negativ a
 * prins-o: un bloc `BEGIN … EXCEPTION` deschide o SUBtranzacţie cu alt număr,
 * iar stornarea pica cu `42501`. De aici forma explicită.
 *
 * ## Ce păzeşte proba
 *
 * Că cele două jumătăţi ale excepţiei nu se despart: paza care CITEŞTE semnul şi
 * funcţia care îl APRINDE. Dacă una se schimbă fără cealaltă, ori stornarea se
 * rupe, ori lacătul se deschide — şi ambele se observă abia pe un act fiscal.
 *
 * Purtarea în sine (6 cazuri, cu 3 controale negative) a fost măsurată direct pe
 * bază.
 */

const RADACINA = path.resolve(__dirname, '../../../..');

/**
 * 🟥 Căutarea e FĂRĂ literă mare/mică. Prima formă folosea `includes('function
 * public.X')`, iar o migrare scrisă cu `CREATE OR REPLACE FUNCTION` (majuscule)
 * nu se potrivea — proba se uita atunci la migrarea VECHE şi cădea arătând un
 * fişier care nu mai avea ultimul cuvânt. Prins pe 18 aug 2026.
 */
/** Migrarea VIE pentru un simbol — ultima pe număr care îl (re)scrie. */
function migrareaVie(simbol: string): { fisier: string; text: string } {
  const dir = path.join(RADACINA, 'supabase/migrations');
  const potrivite = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) =>
      readFileSync(path.join(dir, f), 'utf8').match(
        new RegExp(`function\\s+public\\.${simbol}\\b`, 'i')
      )
    );
  if (!potrivite.length) throw new Error(`nicio migrare nu scrie \`${simbol}\``);
  const fisier = potrivite[potrivite.length - 1];
  return { fisier, text: readFileSync(path.join(dir, fisier), 'utf8') };
}

const SEMNUL = 'app.factura_in_creare';

describe('numărul fiscal încuie şi liniile facturii', () => {
  it('🟥 paza refuză liniile pe o factură care are deja număr', () => {
    const { fisier, text } = migrareaVie('_invoice_lines_block_after_send');
    expect(text, `migrarea vie: ${fisier}`).toMatch(
      /f\.invoice_number !~ '\^\(DRAFT\|TEST-LIVE\)-'/
    );
    expect(text, fisier).toContain('are deja număr fiscal');
  });

  it('🟥 paza păstrează şi regula veche, pe starea ANAF', () => {
    // Cele două reguli sunt diferite: una prinde actele TRIMISE, alta pe cele
    // doar EMISE. A înlocui una cu alta ar lăsa o jumătate de uşă deschisă.
    const { text } = migrareaVie('_invoice_lines_block_after_send');
    expect(text).toMatch(/anaf_status NOT IN \('draft', 'xml_generated'\)/);
    expect(text).toContain('a fost deja trimisă la ANAF');
  });

  it('🟥 stornarea aprinde semnul, iar paza îl citeşte — aceeaşi cheie', () => {
    expect(migrareaVie('_invoice_lines_block_after_send').text).toContain(SEMNUL);
    expect(migrareaVie('create_storno_invoice').text).toContain(SEMNUL);
  });

  it('🟥 semnul poartă ID-ul facturii, nu un „da" general', () => {
    // Un steag boolean ar deschide liniile TUTUROR facturilor cât timp e aprins.
    const paza = migrareaVie('_invoice_lines_block_after_send').text;
    const storno = migrareaVie('create_storno_invoice').text;
    expect(paza).toMatch(
      new RegExp(
        `current_setting\\('${SEMNUL.replace('.', '\\.')}', true\\)[^\\n]*<> v_invoice_id::text`
      )
    );
    expect(storno).toMatch(
      new RegExp(`set_config\\('${SEMNUL.replace('.', '\\.')}', v_new_invoice_id::text, true\\)`)
    );
  });

  it('🟥 semnul se stinge după ce liniile sunt scrise', () => {
    // Altfel ar rămâne aprins până la capătul tranzacţiei, iar orice scriere de
    // linii de după ar trece.
    const storno = migrareaVie('create_storno_invoice').text;
    expect(storno).toMatch(new RegExp(`set_config\\('${SEMNUL.replace('.', '\\.')}', '', true\\)`));
    // Şi se stinge DUPĂ inserarea liniilor, nu înainte.
    const iAprins = storno.indexOf('v_new_invoice_id::text, true');
    const iLinii = storno.indexOf('INSERT INTO public.invoice_lines');
    const iStins = storno.indexOf("app.factura_in_creare', '', true");
    expect(iAprins).toBeGreaterThan(-1);
    expect(iLinii).toBeGreaterThan(iAprins);
    expect(iStins).toBeGreaterThan(iLinii);
  });

  it('🟥 ecranul urmează BAZA: controalele dispar când factura are număr', () => {
    // Dacă ecranul ar oferi „Adaugă linie" pe un act emis, dealerul ar apăsa şi
    // ar primi o eroare din bază. Iar dacă baza s-ar relaxa fără ecran, ecranul
    // ar ascunde un control care de fapt merge. Cele două trebuie să spună la
    // fel — de aceea condiţia din pagină e verificată aici.
    const pagina = readFileSync(
      path.join(RADACINA, 'src/pages/invoices/InvoiceDetailPage.tsx'),
      'utf8'
    );
    expect(pagina).toMatch(
      /liniiEditabile =[\s\S]{0,220}!areNumarFiscal\(invoice\?\.invoice_number\)/
    );
    // Şi păstrează şi regula veche, pe starea ANAF.
    expect(pagina).toMatch(/liniiEditabile =[\s\S]{0,220}anaf_status === 'draft'/);
  });

  it('🟥 spune DE CE controalele lipsesc, nu doar le ascunde', () => {
    const pagina = readFileSync(
      path.join(RADACINA, 'src/pages/invoices/InvoiceDetailPage.tsx'),
      'utf8'
    );
    // Două motive diferite: act emis vs act trimis la ANAF. Un singur mesaj
    // pentru amândouă ar minţi într-unul din cazuri.
    expect(pagina).toContain('are număr fiscal — un act emis nu se rescrie');
    expect(pagina).toContain('a plecat la ANAF');
    // Ancorat pe PARAGRAFUL care-l scrie, nu pe simpla apariţie a numelui:
    // `motivBlocare={motivLiniiBlocate}` conţine acelaşi şir, iar prima formă a
    // probei trecea şi cu paragraful golit. (Prins de controlul negativ.)
    expect(pagina).toMatch(/<p[^>]*>\{motivLiniiBlocate\}<\/p>/);
  });

  it('🟥 butoanele apar doar cât timp liniile sunt editabile', () => {
    const pagina = readFileSync(
      path.join(RADACINA, 'src/pages/invoices/InvoiceDetailPage.tsx'),
      'utf8'
    );
    expect(pagina).toMatch(/\{liniiEditabile && \(\s*<AdaugaLinieFactura/);
    expect(pagina).toMatch(/\{liniiEditabile && \(\s*<TableCell[\s\S]{0,400}Șterge linia/);
  });

  it('stornarea nu şi-a pierdut niciuna din regulile ei', () => {
    const { text } = migrareaVie('create_storno_invoice');
    for (const regula of [
      'Doar facturile acceptate de ANAF pot fi stornate',
      'Nu se poate storna o factură storno',
      'Această factură a fost deja stornată',
      'Motivul stornării este obligatoriu',
      'Data stornării nu poate fi în viitor',
    ]) {
      expect(text, `regulă pierdută: ${regula}`).toContain(regula);
    }
  });
});
