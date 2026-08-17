import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Un lucru, un cuvânt.
 *
 * ## Ce se vedea
 *
 * În meniul din stânga scria **„Lead-uri"**. Pe ecranele din spatele lui —
 * ferestre de ștergere, mesaje de eroare, jurnal — scria **„Oportunitate"**.
 * Același lucru, două nume, în același produs.
 *
 * Ownerul a întrebat direct, în timpul lucrului: *„ce înseamnă oportunitate?"*
 * Dacă omul care a comandat produsul nu recunoaște cuvântul, un agent angajat
 * luni dimineață n-are nicio șansă — o să creadă că sunt două module diferite și
 * o să caute unul care nu există.
 *
 * ## Ce păzește testul
 *
 * Că nu se mai întoarce. Nu printr-o listă de fișiere scrisă de mână (aia
 * rămâne în urmă la primul fișier nou), ci umblând prin TOT `src/` și cerând să
 * nu găsească nimic.
 *
 * Comentariile se taie înainte de căutare: acolo cuvântul are voie să apară, ca
 * să se poată povesti exact ce s-a schimbat și de ce — inclusiv în antetul ăsta.
 * Ce se caută e doar ce ajunge pe ecran.
 *
 * ## Singura excepție: ruta
 *
 * `/pipeline/oportunitati/:id` rămâne așa cum e. O rută nu e un cuvânt de pe
 * ecran, e o adresă — și adresele au fost deja trimise pe mail clienților. O
 * adresă redenumită nu-și ia mailurile trimise cu ea: cine dă clic pe unul vechi
 * ajunge în gol. Vezi [[project_routes_romanian]].
 *
 * Partea din bază e păzită separat, de poarta din migrarea
 * `20260817170908_un_singur_cuvant_lead.sql`, care pică dacă rămâne o funcție
 * care spune „oportunitate".
 */

/** Toate fișierele `.ts`/`.tsx` de sub un folder, la orice adâncime. */
const fisiereleDin = (folder: string): string[] => {
  const iesire: string[] = [];
  for (const intrare of readdirSync(folder, { withFileTypes: true })) {
    const cale = join(folder, intrare.name);
    if (intrare.isDirectory()) iesire.push(...fisiereleDin(cale));
    else if (/\.(ts|tsx)$/.test(intrare.name)) iesire.push(cale);
  }
  return iesire;
};

/** Sursa fără comentarii — doar ce ajunge la om. */
const faraComentarii = (cale: string) =>
  readFileSync(cale, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

/** Ruta, singura care are voie să păstreze cuvântul vechi. */
const RUTA = /\/oportunitati/;

describe('un lucru, un cuvânt: „lead"', () => {
  it('niciun text de pe ecran nu mai spune „oportunitate"', () => {
    const vinovati: string[] = [];

    for (const cale of fisiereleDin(join(process.cwd(), 'src'))) {
      // Fișierul ăsta se caută pe sine: numele testului și tiparul de căutare
      // conțin chiar cuvântul vânat. E dovada că scanerul chiar vede ceva —
      // rulat fără linia asta, singurele două potriviri din tot `src/` erau ale
      // lui. Se sare pe cale, nu pe conținut, ca să nu se poată face o portiță.
      if (cale === fileURLToPath(import.meta.url)) continue;

      const linii = faraComentarii(cale).split('\n');
      linii.forEach((linie, i) => {
        if (!/oportunit/i.test(linie)) return;
        if (RUTA.test(linie)) return;
        vinovati.push(`${cale.replace(process.cwd(), '.')}:${i + 1}  ${linie.trim()}`);
      });
    }

    // Dacă pică: cuvântul s-a întors. Nu adăuga o excepție — schimbă textul în
    // „lead". Meniul spune deja asta, iar produsul trebuie să spună la fel.
    expect(vinovati).toEqual([]);
  });
});
