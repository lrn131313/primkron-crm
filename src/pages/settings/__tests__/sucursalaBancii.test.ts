import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Cele două formulare care cer sucursala băncii trebuie să ceară ACELAȘI lucru.
 *
 * # Ce se vedea pe hârtie
 *
 * Ce scrie dealerul în rubrica „sucursala" se tipărește ca atare pe contractul
 * cadru: „…deschis la Banca Transilvania, «ce a scris el»". Dar rubrica se
 * completează din două locuri, iar cele două îl învățau invers:
 *
 *     Setări → firmă:   eticheta „Sucursală",  exemplul „Cluj-Napoca"
 *     Onboarding:       eticheta „Sucursala",  exemplul „Sucursala București"
 *
 * Deci același dealer, după drumul pe care a nimerit, tipărea fie
 * „…, Cluj-Napoca", fie „…, Sucursala București". Două acte ale aceleiași case
 * arătau altfel.
 *
 * Eticheta e acum „Sucursală" în amândouă — forma folosită și de fișele de
 * citit (`CompanyInfoTab`, `AdminDealerDetail`) și de eticheta chip-ului din
 * contractul cadru. Exemplul e cel care contează: el învață dealerul ce să
 * SCRIE, iar ce scrie se tipărește ca atare.
 *
 * # Care e forma bună
 *
 * Cu cuvântul. Așa scrie draftul partenerului („Banca Transilvania, Sucursala
 * Brasov") și așa au completat 3 din cele 4 conturi din bază.
 *
 * # De ce testul citește fișierele ca text
 *
 * Nu e o purtare de verificat, ci două șiruri care trebuie să rămână identice
 * în două fișiere care n-au nicio legătură între ele. `tsc` nu leagă niciodată
 * două etichete scrise de mână; singurul lucru care le poate ține împreună e o
 * poartă care le compară.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (relativ: string) => readFileSync(path.join(RADACINA, relativ), 'utf-8');

const SETARI = citeste('src/pages/settings/CompanyEditPage.tsx');
const ONBOARDING = citeste('src/components/onboarding/OnboardingStepDocuments.tsx');

describe('rubrica „sucursala băncii"', () => {
  it('are aceeași etichetă în ambele formulare', () => {
    for (const [nume, sursa] of [
      ['setări', SETARI],
      ['onboarding', ONBOARDING],
    ] as const) {
      expect(sursa, `${nume}: eticheta nu e „Sucursală"`).toMatch(/>Sucursală</);
    }
  });

  it('dă același exemplu în ambele formulare, iar exemplul conține cuvântul', () => {
    for (const [nume, sursa] of [
      ['setări', SETARI],
      ['onboarding', ONBOARDING],
    ] as const) {
      expect(sursa, `${nume}: exemplul nu e „Sucursala București"`).toContain(
        'placeholder="Sucursala București"'
      );
    }
  });

  it('nu mai propune doar orașul — așa se tipărea „…, Cluj-Napoca"', () => {
    expect(SETARI).not.toContain('placeholder="Cluj-Napoca"');
  });
});
