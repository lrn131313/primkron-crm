import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Cursul unei facturi se îngheață la EMITERE, la cursul zilei ei.
 *
 * # Ce se vedea
 *
 * Pe toate cele 20 de facturi din bază, rubrica de curs era goală. Patru dintre
 * ele erau în euro — adică documente pe care ANAF le respinge fără să se uite la
 * ele (`BR-RO-030`: taxa trebuie raportată și în lei), și pe care „Total
 * facturat" le sărea complet. Restul afișau sume convertite cu **cursul de azi**,
 * deci aceeași factură de acum trei luni arăta alt total în fiecare dimineață.
 *
 * # Care e cursul corect
 *
 * Cel din ziua în care documentul devine fiscal — art. 290 alin. (2) Cod fiscal
 * leagă cursul de data la care taxa devine exigibilă, iar pentru o livrare aia e
 * data facturii. Nu cursul plății care vine peste o săptămână, nu cel de azi.
 *
 * Comparație: e ca prețul scris pe bonul de la magazin. Se scrie o dată, când
 * dai banii, și rămâne așa pe hârtie — nu se rescrie singur când se scumpește
 * pâinea.
 *
 * # De ce la `emite_factura` și nu la crearea ciornei
 *
 * O ciornă nu e document fiscal: n-are număr, n-a plecat nicăieri, se poate
 * șterge. Momentul în care devine act e cel în care primește numărul din serie —
 * exact ce face RPC-ul `emite_factura`, care e deja atomic și deja refuză să
 * lucreze de două ori pe același document.
 *
 * # Storno
 *
 * O factură storno anulează **același fapt** ca originala, deci folosește cursul
 * ORIGINALEI, nu pe cel din ziua stornării. Altfel anularea nu iese exact la
 * zero și rămâne o coadă de TVA pe care n-o explică nimeni. (Confirmat la sursă:
 * la stornarea unei facturi în valută se folosește cursul istoric al facturii
 * stornate.)
 *
 * # De ce testul citește fișierele ca text
 *
 * Ce se verifică e o LEGĂTURĂ între două locuri — ce dată se dă hook-ului de
 * curs, și ce curs ajunge în RPC. `tsc` vede două variabile `number` și e
 * mulțumit de oricare.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (rel: string) => readFileSync(path.join(RADACINA, rel), 'utf-8');

const PAGINA = citeste('src/pages/invoices/InvoiceDetailPage.tsx');
const HOOK = citeste('src/hooks/useEmiteFactura.ts');

describe('cursul facturii', () => {
  it('se cere pentru data facturii, nu pentru ziua în care apeși butonul', () => {
    expect(PAGINA).toMatch(/useBnrRateLaData\(\s*invoice\?\.issue_date/);
  });

  it('pleacă spre RPC-ul de emitere, ca să fie înghețat de bază', () => {
    expect(HOOK).toContain('p_exchange_rate');
    // Hook-ul primeşte cursul de la apelant — nu-l inventează singur.
    expect(HOOK).toMatch(/exchangeRate\s*[?:]/);
    expect(PAGINA).toMatch(/emiteFactura\.mutate\(\{[\s\S]{0,200}exchangeRate/);
  });

  it('nu se emite o factură în euro fără curs', () => {
    // Butonul se stinge înainte, ca omul să vadă cauza, nu o eroare de la bază.
    expect(PAGINA).toMatch(/cursLipsaLaEmitere/);
    expect(PAGINA).toMatch(/poateEmite[\s\S]{0,400}!cursLipsaLaEmitere/);
  });

  it('„Achitat" aduce fiecare încasare cu cursul EI, nu toate cu unul singur', () => {
    // Cursul folosit e al PLĂȚII (`p.exchange_rate`), nu al facturii și nu cel
    // de azi. Măsurat pe ecran: o plată de 5.000 € pe o factură în euro se
    // scria „4.747,62 €" cât timp suma trecea prin lei și înapoi cu alt curs.
    expect(PAGINA).toMatch(/payments\.reduce\([\s\S]{0,400}p\.exchange_rate/);
    // Moneda plății se citește de pe rând, nu se presupune.
    expect(PAGINA).toMatch(/invoiceCurrency\(p\.currency\)/);
    // Vechea formă: toate plățile presupuse euro, convertite cu un singur curs.
    expect(PAGINA).not.toMatch(/payments\.reduce\([\s\S]{0,160}'EUR',\s*\n?\s*monedaFactura/);
  });

  it('🟥 modelul cu DOUĂ cursuri a plecat de tot', () => {
    // Aici se socotea baza „pe evenimente fiscale": avansul rămânea la cursul
    // din ziua lui, restul la cursul livrării — citând normele pct. 35 alin. (2).
    //
    // Contabilul dealerului a cerut altceva (9 aug 2026, prin owner): factura
    // de avans se stornează ÎNTREAGĂ, ca document separat, iar factura finală
    // se emite pe toată valoarea, la cursul zilei ei. UN SINGUR curs.
    //
    // Dacă avansul e stornat integral, nu mai există fiscal — deci n-are ce să
    // mai fie „definitivat", iar amestecul de cursuri dispare de la sine.
    expect(PAGINA).not.toContain('avansuriCuAltCurs');
    expect(PAGINA).not.toContain('regularizeazaAvansurile');
    expect(PAGINA).not.toContain('efectDeCursLei');
  });

  it('şi spune de ce a plecat, ca să nu se întoarcă din reflex', () => {
    // Un model fiscal şters fără explicaţie se rescrie peste şase luni de
    // cineva care găseşte norma şi crede că lipseşte.
    expect(PAGINA).toMatch(/stornează|stornează|se stornează/i);
    expect(PAGINA).toMatch(/emite_factura/);
  });
});
