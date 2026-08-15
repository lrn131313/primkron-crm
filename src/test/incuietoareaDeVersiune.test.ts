import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Încuietoarea de versiune pe vânzări.
 *
 * ## Ce păzeşte
 *
 * Doi oameni deschid aceeaşi vânzare. Unul schimbă preţul, celălalt statusul.
 * Fără încuietoare, cine salvează al doilea şterge tăcut munca primului —
 * pentru că trimite la bază TOATĂ fişa, aşa cum o ştia el de acum două minute.
 *
 * Leacul: fiecare rând poartă un număr de versiune. Cine salvează îl trimite pe
 * al lui, crescut cu unu; baza acceptă doar dacă numărul aşteptat mai e cel
 * curent. Comparaţie: numărul de ordine de la ghişeu — dacă între timp a mai
 * intrat cineva, al tău nu mai e bun şi eşti rugat să te uiţi din nou.
 *
 * ## Ce a fost aici înainte
 *
 * 🟥 `optimistic-locking.test.ts`: 8 teste care îşi scriau în ele funcţia —
 * *„Extracted logic from useSales.ts updateSale mutationFn"* — şi verificau
 * copia. Dacă cineva scotea creşterea de versiune din `useSales.ts`, toate
 * cele 8 rămâneau verzi. Foloseau şi statusuri moarte (`'delivered'`,
 * `'preparation'`, `'ready'`), semn că nu se mai uitase nimeni la ele demult.
 *
 * Aici se citeşte fişierul adevărat. Nu e o probă de comportament — nu se poate
 * fără o bază reală — dar e o probă că **regula n-a dispărut**, care e exact ce
 * lipsea.
 */

const COD = readFileSync(join(process.cwd(), 'src/hooks/useSales.ts'), 'utf8');

describe('încuietoarea de versiune pe vânzări', () => {
  it('versiunea se creşte înainte de trimitere', () => {
    expect(COD).toMatch(
      /version\s*!=\s*null\s*\?\s*\{\s*\.\.\.updates,\s*version:\s*version\s*\+\s*1/
    );
  });

  /* Fără versiune primită, NU se inventează una: un `version: 1` scos din burtă
     ar suprascrie orice, adică fix invers decât rostul încuietorii. */
  it('fără versiune primită, nu se trimite niciuna', () => {
    expect(COD).toMatch(/version\s*!=\s*null\s*\?[\s\S]*?\}\s*:\s*updates;/);
  });

  it('schimbarea de status trece prin funcţia bazei, cu versiunea aşteptată', () => {
    expect(COD).toMatch(/p_expected_version:\s*version\s*\?\?\s*null/);
  });

  /* Control negativ: dacă fişierul n-ar fi fost citit, toate cele de sus ar
     trece pe gol. */
  it('proba chiar a citit fişierul', () => {
    expect(COD.length).toBeGreaterThan(5_000);
    expect(COD).toContain('updateSale');
  });
});
