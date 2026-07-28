import { describe, expect, it } from 'vitest';
import { seAfiseazaVanzarea } from '@/hooks/useCarSaleSummary';
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';

/**
 * Când are voie să apară cardul „Vânzare" de pe fişa maşinii.
 *
 * Regula, cerută de proprietar 2026-07-28: răspunsul la „cu cât s-a vândut" îl
 * dă CONTRACTUL, nu marcajul de pe maşină.
 *
 * Înainte, `useCarSaleSummary` cerea maşina marcată `sold`/`sold_pending` ca să
 * interogheze măcar. Măsurat în baza reală în aceeaşi zi: toate cele 9 maşini
 * marcate vândute n-aveau NICIUN contract de vânzare (doar oferte — care,
 * corect, nu sunt contracte de vânzare), iar toate maşinile care aveau unul erau
 * `available`. Cele două condiţii nu se suprapuneau niciodată ⇒ cardul era
 * invizibil structural, la toată lumea.
 *
 * Se testează `seAfiseazaVanzarea` din hook — implementarea REALĂ, nu o copie a
 * ei aici. O a doua copie ar putea diverge tăcut de prima.
 */
describe('vizibilitatea cardului „Vânzare" de pe maşină', () => {
  it('contract SEMNAT ⇒ se afişează, orice ar scrie pe maşină', () => {
    for (const statusMasina of ['available', 'sold', 'sold_pending', 'reserved', undefined]) {
      expect(
        seAfiseazaVanzarea({ statusContract: 'signed', statusMasina }),
        `status maşină: ${statusMasina}`
      ).toBe(true);
    }
  });

  it('contract doar generat/trimis ⇒ doar dacă maşina e marcată vândută', () => {
    for (const statusContract of ['generated', 'trimis']) {
      expect(seAfiseazaVanzarea({ statusContract, statusMasina: 'sold' })).toBe(true);
      expect(seAfiseazaVanzarea({ statusContract, statusMasina: 'sold_pending' })).toBe(true);
      // Un contract încă în negociere nu se prezintă drept vânzare încheiată.
      expect(seAfiseazaVanzarea({ statusContract, statusMasina: 'available' })).toBe(false);
    }
  });

  it('regresie: cazul măsurat care făcea cardul invizibil', () => {
    // Hyundai IONIQ 6, CC-2026-000008 (listă 45.000 − reducere 10.003 = 34.997):
    // contract avansat, maşină `available`. Sub regula veche nici măcar nu se
    // interoga. Rămâne ascuns cât timp contractul nu e semnat — corect — dar
    // devine vizibil în clipa semnării, fără să depindă de marcajul maşinii.
    expect(seAfiseazaVanzarea({ statusContract: 'generated', statusMasina: 'available' })).toBe(
      false
    );
    expect(seAfiseazaVanzarea({ statusContract: 'signed', statusMasina: 'available' })).toBe(true);
  });

  it('o ofertă nu e contract de vânzare — de aceea nu intră în interogare', () => {
    // Măsurat: Skoda Kodiaq RS e marcată `sold` dar are DOAR o ofertă
    // (OFR-2026-000008). Cardul nu trebuie s-o prezinte drept vânzare.
    expect(SALES_CONTRACT_TYPES).toEqual(['cvc_cadru', 'cvc_national']);
    expect(SALES_CONTRACT_TYPES).not.toContain('oferta');
  });
});
