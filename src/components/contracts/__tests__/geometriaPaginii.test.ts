import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { inaltimeaTextului, marginile } from '@/lib/geometriaPaginii';

/**
 * Marginile paginii sunt aceleași pe ecran și pe hârtie.
 *
 * # Ce se apără
 *
 * Fișierul `src/lib/geometriaPaginii.ts` (foaia albă din editor și din
 * previzualizare) e o COPIE a lui `api/_pdf/utils/geometriaPaginii.ts`
 * (hârtia). Copia e deliberată: `api/` n-are voie să importe din `src/`,
 * fiindcă pe Vercel fiecare fișier de acolo devine o funcție și planul are
 * limită de 12. Dar două copii o iau, mai devreme sau mai târziu, în direcții
 * diferite — iar când o fac, agentul vede rândurile rupându-se pe ecran
 * altundeva decât ies la imprimantă, fără nicio eroare nicăieri.
 *
 * # Cifrele, și de unde vin
 *
 * Măsurate în `sectPr` din fiecare draft:
 *
 * | draft | hârtie | sus | jos | stânga | dreapta | coloană |
 * |---|---|---|---|---|---|---|
 * | Anexa 1 · GDPR · ofertă · cadru | US Letter | 25,4 | 25,4 | 25,4 | 15,9 | 174,6 |
 * | Proces-verbal | US Letter | 25,4 | 25,4 | 25,4 | 25,4 | 165,1 |
 * | Formular ITL 054 | A4 | 7,5 | 1,0 | **15,0** | 10,0 | **185,0** |
 *
 * Totul se tipărește pe A4 (decizia utilizatorului, 29 iulie 2026). A4 e cu
 * 5,9 mm mai îngustă decât Letter, deci păstrăm marginea din STÂNGA și
 * LĂȚIMEA COLOANEI — adică textul începe la fel și rândurile se rup la aceeași
 * vorbă — iar diferența o ia marginea din dreapta.
 *
 * ⚠️ **Cifrele formularului ITL 054 au fost greșite până pe 30 iulie 2026**, și
 * testul le încuraja: scria 6 mm stânga / 194 mm coloană. În fișierul Word
 * scrie `w:left="340"` (6 mm), dar și `w:gutter="510"` (9 mm) — marginea de
 * legătorie, spațiul pentru cusătura unui dosar, pe care Word o ADUNĂ la
 * stânga. Pe hârtie: 6 + 9 = 15 mm, coloană 210 − 15 − 10 = 185 mm.
 *
 * Cu 6 mm, tot formularul se tipărea mutat 9 mm spre stânga, într-o coloană cu
 * 9 mm mai lată, deci rândurile se rupeau la alte vorbe decât la partener.
 * Testul n-a prins-o fiindcă repeta aceeași citire greșită a draftului — de
 * aceea acum se verifică ANUME că legătoria e adunată, nu doar cifra finală.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const HARTIA = readFileSync(path.join(RADACINA, 'api/_pdf/utils/geometriaPaginii.ts'), 'utf-8');

/** Lățimea coloanei de text pe A4, cu marginile calculate de noi. */
const coloana = (documentType: string) => {
  const m = marginile(documentType);
  return Number((210 - m.stanga - m.dreapta).toFixed(1));
};

describe('geometria paginii', () => {
  it('păstrează lățimea coloanei din draft, ca rândurile să se rupă la fel', () => {
    // Anexa 1, GDPR, oferta și cadrul: 215,9 − 25,4 − 15,9 = 174,6 mm.
    expect(coloana('anexa_spec')).toBe(174.6);
    expect(coloana('gdpr')).toBe(174.6);
    expect(coloana('oferta')).toBe(174.6);
    expect(coloana('cvc_cadru')).toBe(174.6);
    // Procesul-verbal are marginile egale: 215,9 − 25,4 − 25,4 = 165,1 mm.
    expect(coloana('pvr')).toBe(165.1);
    // Formularul național e deja pe A4: 210 − 15 − 10 = 185 mm.
    expect(coloana('cvc_national')).toBe(185);
  });

  it('păstrează marginea din stânga, ca textul să înceapă la fel', () => {
    expect(marginile('anexa_spec').stanga).toBe(25.4);
    expect(marginile('pvr').stanga).toBe(25.4);
    expect(marginile('cvc_national').stanga).toBe(15);
  });

  it('adună marginea de legătorie a formularului la cea din stânga', () => {
    // Poarta anume pentru greșeala de pe 29 iulie. Draftul are `w:left="340"`
    // (6 mm) ȘI `w:gutter="510"` (9 mm); Word le adună. Cine transcrie doar
    // `w:left` mută tot formularul cu 9 mm spre stânga și lățește coloana, deci
    // rândurile se rup la alte vorbe.
    const STANGA_SCRISA_IN_DRAFT = 6;
    const LEGATORIA = 9;
    expect(marginile('cvc_national').stanga).toBe(STANGA_SCRISA_IN_DRAFT + LEGATORIA);
    // Și niciodată cifra brută singură.
    expect(marginile('cvc_national').stanga).not.toBe(STANGA_SCRISA_IN_DRAFT);
  });

  it('formularul de ghișeu își păstrează marginile de milimetri', () => {
    // E singurul draft deja pe A4 — un tipizat făcut să intre pe o foaie.
    // Marginea lui de jos e de UN milimetru; a le rotunji „ca să arate normal"
    // ar însemna să nu mai încapă.
    expect(marginile('cvc_national')).toEqual({ sus: 7.5, jos: 1, stanga: 15, dreapta: 10 });
  });

  it('un tip necunoscut primește rețeta comună, nu una goală', () => {
    expect(marginile('test_drive')).toEqual(marginile('anexa_spec'));
    expect(marginile(null)).toEqual(marginile('anexa_spec'));
  });

  it('înălțimea de text ține cont de marginile documentului', () => {
    expect(inaltimeaTextului('anexa_spec')).toBeCloseTo(297 - 25.4 - 25.4, 5);
    expect(inaltimeaTextului('cvc_national')).toBeCloseTo(297 - 7.5 - 1, 5);
  });

  it('copia din api are aceleași cifre ca cea din src', () => {
    // Citit ca text, nu importat: un import din `api/` în teste ar fi mers,
    // dar ar fi ascuns tocmai riscul — că cineva schimbă o cifră într-un
    // singur fișier.
    for (const cifra of ['25.4', '15.9', '7.5', '6', '10', '215.9', '210']) {
      expect(HARTIA).toContain(cifra);
    }
    expect(HARTIA).toContain('cvc_national: FORMULARUL_NATIONAL');
    expect(HARTIA).toContain('pvr: PROCESUL_VERBAL');
    // Formula de trecere de la Letter la A4 trebuie să fie aceeași în amândouă.
    expect(HARTIA).toMatch(/A4_LATIME_MM - stanga - coloana\(LETTER_LATIME_MM, stanga, dreapta\)/);
  });
});
