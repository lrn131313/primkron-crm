import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Un singur ceas, și niciun ecran nu-și mai numără zilele singur.
 *
 * Erau patru ceasuri. Aceeași mașină — VW Tiguan, cu ITP-ul pe 16 august —
 * apărea roșie pe etichetă, portocalie pe tabloul de bord și numărată ca
 * expirată în cardurile de sus. Două dintre ele socoteau pe ora Greenwich,
 * două pe fusul laptopului.
 *
 * Ceasul adevărat e acum în bază (vederea `v_alerte_itp_rca`). Unde nu se
 * poate citi vederea — eticheta de pe fișa mașinii, filtrele din Stoc — se
 * folosește ajutorul comun din `src/lib/documenteMasinii/expirare.ts`, care e
 * probat că dă exact același răspuns ca SQL-ul.
 *
 * ⚠️ Comentariile se taie înainte de căutare — altfel explicațiile de mai sus
 * ar aprinde singure alarma. Greșeală făcută de două ori în acest depozit.
 *
 * ⚠️ Se caută DOUĂ forme, nu una. `toISOString()` era vinovatul de pe ecranul
 * de alerte, dar în Stoc vinovatul era `new Date('2026-08-16')`, care
 * parsează la miezul nopții GREENWICH. Un test scris doar după prima formă ar
 * trece cu bugul înăuntru.
 */

const RADACINA = join(__dirname, '..', '..');

function doarCodul(sursa: string): string {
  return sursa.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const FISIERE_CARE_NU_MAI_SOCOTESC = [
  'src/components/alerts/AlertsKpiCards.tsx',
  'src/components/alerts/AlertsList.tsx',
  'src/components/dashboard/AlertsItpRcaCard.tsx',
  'src/components/dashboard/InventoryAgeCard.tsx',
  'src/hooks/useAlertsPaginated.ts',
  'src/pages/cars/CarsIndex.tsx',
  'src/components/cars/ItpRcaBadge.tsx',
  // Adăugate pe 16 aug 2026, după ce s-a dovedit că socoteau singure:
  'src/components/cars/carListHelpers.ts',
  'src/components/cars/detail/CarStatusCard.tsx',
  'src/lib/reportUtils.ts',
];

describe('un singur ceas', () => {
  for (const cale of FISIERE_CARE_NU_MAI_SOCOTESC) {
    const cod = doarCodul(readFileSync(join(RADACINA, cale), 'utf8'));

    it(`${cale} nu întreabă ora Greenwich ce zi e azi`, () => {
      expect(cod).not.toContain('toISOString()');
    });

    it(`${cale} nu parsează o dată ca miez de noapte Greenwich`, () => {
      expect(cod).not.toMatch(/new Date\(\s*[a-zA-Z_$][\w.$?]*\s*\)/);
      expect(cod).not.toMatch(/new Date\(\s*['"`]\d{4}-\d{2}-\d{2}/);
    });
  }

  /**
   * ⚠️ Pragul se verifică DOAR pe ecranele de acte, nu pe toate.
   *
   * Prima variantă îl căuta peste tot şi a picat pe `getAgeColorClass` —
   * semaforul care colorează câte zile stă marfa în curte (verde sub 30,
   * galben sub 60, portocaliu sub 90). Se nimereşte acelaşi număr, dar e alt
   * lucru: unul e un termen legal, celălalt o părere despre stoc. O pază care
   * nu ştie diferenţa cere să se strice ceva ce e în regulă.
   */
  const FISIERE_DESPRE_ACTE = [
    'src/components/alerts/AlertsKpiCards.tsx',
    'src/components/alerts/AlertsList.tsx',
    'src/components/dashboard/AlertsItpRcaCard.tsx',
    'src/hooks/useAlertsPaginated.ts',
    'src/components/cars/ItpRcaBadge.tsx',
  ];

  it('pragul de 30 de zile al actelor e scris o singură dată', () => {
    const ajutor = doarCodul(
      readFileSync(join(RADACINA, 'src/lib/documenteMasinii/expirare.ts'), 'utf8')
    );
    expect(ajutor).toContain('ZILE_PRAG_ALERTA = 30');

    for (const cale of FISIERE_DESPRE_ACTE) {
      const cod = doarCodul(readFileSync(join(RADACINA, cale), 'utf8'));
      expect(cod, `${cale} își scrie singur pragul`).not.toMatch(/<=\s*30\b/);
      expect(cod, `${cale} mai are banda de 60`).not.toMatch(/<=\s*60\b/);
    }
  });

  it('semaforul de vechime în stoc e scris tot o singură dată', () => {
    const ramaPeFisa = doarCodul(
      readFileSync(join(RADACINA, 'src/components/cars/detail/CarStatusCard.tsx'), 'utf8')
    );
    /* Erau două rampe de culori pentru acelaşi lucru, şi deja se despărţiseră:
       lista scria `orange-500` fără culori de mod întunecat, fişa maşinii
       scria `orange-600` şi le avea. */
    expect(ramaPeFisa, 'fişa maşinii şi-a făcut iar rampa ei').not.toMatch(/<=\s*60\b/);
    expect(ramaPeFisa).toContain('getAgeColorClass');
  });
});
