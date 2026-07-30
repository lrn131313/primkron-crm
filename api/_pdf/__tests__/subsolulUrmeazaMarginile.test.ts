import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { marginile } from '../utils/geometriaPaginii.js';

/**
 * Antetul ȘI subsolul trebuie să stea pe marginile documentului lor.
 *
 * # Ce se vedea
 *
 * „Pagina 1 din 3" nu era pe linie cu marginea din dreapta a textului, iar
 * blocul cu datele firmei din subsol era descentrat față de coloană. Pe fiecare
 * document tipărit, fiindcă numerotarea e mereu pornită.
 *
 * # De ce
 *
 * Subsolul avea 15 mm bătuți în cuie de fiecare parte — cifra de dinainte ca
 * fiecare document să-și capete marginile din draftul lui. Cât timp toate
 * documentele aveau 15 mm, se potrivea din întâmplare. De când Anexa 1, GDPR,
 * oferta, cadrul și procesul-verbal au 25,4 mm stânga și ~10 mm dreapta,
 * subsolul a rămas singur pe cifra veche: cutia lui ținea de la 15 la 195 mm
 * (mijloc 105), coloana de text de la 25,4 la 200 (mijloc 112,7).
 *
 * Se verifică citind fișierul ca TEXT, nu chemând funcția: `buildFooterTemplate`
 * nu e exportată, iar ce contează e chiar că nicio cifră nu mai e scrisă de mână
 * acolo. Aceeași metodă ca la `geometriaPaginii.test.ts`.
 */
const SURSA = readFileSync(path.resolve(__dirname, '../renderer.ts'), 'utf-8');

/** Bucata dintre semnătura funcției de subsol și sfârșitul ei. */
function corpulSubsolului(): string {
  const start = SURSA.indexOf('function buildFooterTemplate(');
  expect(start).toBeGreaterThan(-1);
  const urmatoarea = SURSA.indexOf('\nexport async function renderHtmlToPdf', start);
  return SURSA.slice(start, urmatoarea > -1 ? urmatoarea : undefined);
}

describe('subsolul urmează marginile documentului', () => {
  it('primește marginea din stânga și din dreapta ca parametri', () => {
    expect(SURSA).toMatch(
      /function buildFooterTemplate\(\s*chrome: PdfRenderChrome,\s*stangaMm: number,\s*dreaptaMm: number\s*\)/
    );
  });

  it('nu mai are nicio margine scrisă de mână în subsol', () => {
    const corp = corpulSubsolului();
    // Cele două locuri care erau bătute în cuie: umplutura cutiei și poziția
    // numărului de pagină. `22mm` rămâne — e distanța de ciocnire dintre blocul
    // de identitate și numărul de pagină, nu o margine de pagină.
    expect(corp).not.toMatch(/padding:0 15mm/);
    expect(corp).not.toMatch(/right:15mm/);
    expect(corp).toMatch(/right:\$\{dreaptaMm\}mm/);
    expect(corp).toMatch(/padding:0 \$\{dreaptaMm\}mm 2mm \$\{stangaMm\}mm/);
  });

  it('locul de chemare îi dă chiar marginile documentului', () => {
    expect(SURSA).toMatch(
      /buildFooterTemplate\(\s*chrome,\s*marginile\(documentType \?\? ''\)\.stanga,\s*marginile\(documentType \?\? ''\)\.dreapta\s*\)/
    );
  });

  it('antetul folosea deja marginea documentului — rămâne așa', () => {
    expect(SURSA).toMatch(
      /buildHeaderTemplate\(chrome, marginile\(documentType \?\? ''\)\.stanga\)/
    );
  });

  it('cifra veche de 15 mm chiar NU s-ar fi potrivit pe niciun document cu subsol', () => {
    // Fondul problemei, în cifre: cutia subsolului cu 15 mm de fiecare parte are
    // mijlocul la 105 mm și marginea dreaptă la 195 mm. Testul arată cât de
    // departe cădea de coloana fiecărui document — dacă vreodată o rețetă ar
    // ajunge chiar la 15/15, aici s-ar vedea că verificarea nu mai spune nimic.
    const VECHI = 15;
    let celMaiMicDecalaj = Number.POSITIVE_INFINITY;

    for (const tip of ['anexa_spec', 'gdpr', 'oferta', 'cvc_cadru', 'pvr']) {
      const m = marginile(tip);
      // Descentrarea blocului „centrat" cu datele firmei.
      const mijloculColoanei = m.stanga + (210 - m.stanga - m.dreapta) / 2;
      const mijloculCutieiVechi = VECHI + (210 - 2 * VECHI) / 2;
      const descentrare = Math.abs(mijloculColoanei - mijloculCutieiVechi);
      // Cât rata „Pagina X din Y" marginea dreaptă a textului.
      const ratareNumar = Math.abs(VECHI - m.dreapta);

      expect(descentrare).toBeGreaterThan(1);
      expect(ratareNumar).toBeGreaterThan(1);
      celMaiMicDecalaj = Math.min(celMaiMicDecalaj, descentrare, ratareNumar);
    }

    // Cel mai mic decalaj pe care îl repară schimbarea e 2,95 mm — descentrarea
    // procesului-verbal, singurul cu marginile egale (25,4 / 19,5), deci cel mai
    // aproape de vechea cutie simetrică. Restul sunt mai mari: pe celelalte
    // patru, „Pagina X din Y" rata marginea dreaptă cu ~5 mm.
    expect(celMaiMicDecalaj).toBeGreaterThan(2.5);
    expect(celMaiMicDecalaj).toBeLessThan(3.5);
  });
});
