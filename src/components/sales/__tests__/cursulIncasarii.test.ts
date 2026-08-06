import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Cursul unei încasări se îngheață la DATA PLĂȚII.
 *
 * # Ce se întâmpla înainte
 *
 * `sale_payments.amount` era presupus EURO fără nicio coloană care s-o spună,
 * iar eticheta din dialog zicea „Sumă **(RON)**". Două afirmații contrare, în
 * același flux. (Datele au dat dreptate registrului: cinci încasări sunt exact
 * egale cu prețul mașinii lor — 42.000 din 42.000 € — deci sunt euro.)
 *
 * Rapoartele converteau apoi suma cu cursul de AZI. Adică aceeași încasare de
 * acum șase luni raporta altă valoare în fiecare dimineață.
 *
 * # De ce data plății și nu ziua introducerii
 *
 * Oamenii înregistrează banii cu două-trei zile întârziere. Cursul luat de la
 * tastare e pur și simplu alt număr — iar fiind îngheţat, nu s-ar mai putea
 * corecta niciodată.
 *
 * Legea spune același lucru: art. 282 Cod fiscal face TVA-ul exigibil la data
 * încasării avansului, iar art. 290 leagă cursul de data exigibilității.
 *
 * # De ce testul citește fișierul ca text
 *
 * Ce se verifică aici nu e o valoare calculată, ci o LEGĂTURĂ: că data pe care
 * o alege omul în formular e chiar data pentru care se cere cursul. `tsc` vede
 * două variabile de tip `string` și e mulțumit.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const SURSA = readFileSync(
  path.join(RADACINA, 'src/components/sales/AddPaymentDialog.tsx'),
  'utf-8'
);

describe('cursul unei încasări', () => {
  it('se cere pentru data plății, nu pentru ziua introducerii', () => {
    // Hook-ul primește chiar starea `date` a formularului.
    expect(SURSA).toMatch(/useBnrRateLaData\(\s*date\s*\)/);
  });

  it('oferă aceleași trei moduri ca la generarea contractului', () => {
    expect(SURSA).toContain('bnr_plus1');
    expect(SURSA).toContain('manual');
    // Refolosește calculul existent, nu îl rescrie.
    expect(SURSA).toContain('effectiveLeiRate');
  });

  it('trimite spre bază moneda și cursul îngheţat', () => {
    for (const camp of ['currency', 'exchange_rate', 'rate_mode', 'rate_date'] as const) {
      expect(SURSA, `lipsește ${camp}`).toContain(camp);
    }
  });

  it('nu se poate salva o încasare care are nevoie de curs și n-are', () => {
    // Fără curs, suma n-are echivalent în cealaltă monedă. Un buton care merge
    // oricum ar scrie în bază o cifră pe jumătate — și îngheţată așa.
    expect(SURSA).toMatch(/disabled=\{[^}]*cursLipsa|cursLipsa[^}]*disabled/s);
  });

  it('eticheta sumei spune moneda aleasă, nu una fixă', () => {
    // Zicea „Sumă (RON)" peste o coloană tratată ca euro.
    expect(SURSA).not.toMatch(/Sumă \(RON\)/);
  });
});
