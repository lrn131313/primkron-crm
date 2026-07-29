import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Rețeta de bază a paginii e aceeași în toate cele trei locuri unde se vede
 * un document.
 *
 * # De ce e nevoie de un test care citește fișiere ca text
 *
 * Un document trece prin trei suprafețe diferite până ajunge la client:
 *
 *   1. **editorul** — clase Tailwind în `DocumentEditor.tsx`
 *   2. **fereastra de previzualizare** — `.document-preview-body`, `index.css`
 *   3. **hârtia** — blocul de stil din `api/_pdf/utils/template-engine.ts`
 *
 * Nu pot împărți o constantă: `api/` n-are voie să importe din `src/` (fiecare
 * fișier de acolo devine o funcție pe Vercel, iar planul are limită de 12), și
 * pe deasupra Tailwind nu vede numele de clasă construite din variabile — le
 * citește din cod, literal, la compilare. Deci cele trei valori TREBUIE
 * scrise de trei ori. Testul ăsta e singurul lucru care le ține împreună.
 *
 * # Cât de rău era înainte, măsurat pe viu în browser
 *
 * | | font | mărime | interlinie | spațiu între paragrafe |
 * |---|---|---|---|---|
 * | editorul | Georgia / Times | 14px | 22,75px (1,625) | 8px |
 * | previzualizarea | Montserrat | moștenit | moștenit | 16px (implicitul browserului) |
 * | hârtia | Montserrat | 10pt | 1,4 | 0,4em |
 * | **draftul partenerului** | **Montserrat** | **10pt** | **1,15** | **10pt după, 0 înainte** |
 *
 * Trei suprafețe, trei desene de literă, trei mărimi, trei ritmuri. Agentul
 * scria într-o pagină care nu semăna nici cu previzualizarea, nici cu hârtia.
 * `font-serif` era pus chiar pe elementul editorului, deci bătea Montserratul
 * moștenit de la `.document-sheet` — o clasă rămasă de dinaintea trecerii pe
 * fontul drafturilor.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (relativ: string) => readFileSync(path.join(RADACINA, relativ), 'utf-8');

const EDITORUL = citeste('src/components/contracts/DocumentEditor.tsx');
const PREVIZUALIZAREA = citeste('src/index.css');
const HARTIA = citeste('api/_pdf/utils/template-engine.ts');

/**
 * TOT ce se aplică unui selector CSS: corpurile tuturor regulilor care îl
 * numesc, lipite cap la cap.
 *
 * ⚠️ De ce toate, nu prima găsită. Un selector apare de obicei în mai multe
 * reguli, iar o căutare care se oprește la prima nimerește după cum e scris
 * fișierul, nu după ce se aplică. Concret: `.document-preview-body` apare și
 * ca al doilea selector al regulii de familie („.document-sheet,
 * .document-preview-body { font-family: … }"), cu treizeci de rânduri
 * înaintea regulii de ritm. Căutarea „prima potrivire" raporta că lipsește
 * mărimea literei — deși era scrisă corect, mai jos. Cum se aplică amândouă,
 * uniunea lor e chiar răspunsul corect la întrebarea „ce vede elementul".
 */
function reguliCss(text: string, selector: string): string {
  const corpuri: string[] = [];
  // ⚠️ Comentariile se scot ÎNAINTE de tăiere. Un comentariu poate conține
  // acolade — chiar cel care explică regula de față citează
  // „`p { margin: 1em 0 }`" — iar tăierea după acoladă ar rupe fișierul în
  // mijlocul lui și ar lipi coada comentariului de selectorul următor.
  const faraComentarii = text.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const regula of faraComentarii.split('}')) {
    const acolada = regula.indexOf('{');
    if (acolada === -1) continue;
    const selectori = regula
      .slice(0, acolada)
      .split(',')
      .map((s) => s.trim());
    if (selectori.includes(selector)) corpuri.push(regula.slice(acolada + 1));
  }
  if (corpuri.length === 0) throw new Error(`nu găsesc nicio regulă pentru „${selector}"`);
  return corpuri.join('\n');
}

const bloculPreviewului = (selector: string) =>
  reguliCss(PREVIZUALIZAREA, `.document-preview-body${selector}`);

/**
 * Lista de clase Tailwind a editorului — doar șirurile din `cn(…)`, fără
 * comentariile din jur.
 *
 * Fără separarea asta, o căutare după „font-serif" găsește cuvântul în
 * comentariul care explică DE CE a fost scos, și testul cade pe propria lui
 * documentație.
 */
const claseleEditorului = (EDITORUL.match(/^\s*'[^']*'/gm) ?? []).join(' ');

describe('rețeta de bază a paginii', () => {
  it('mărimea literei e 10pt peste tot', () => {
    expect(EDITORUL).toContain('text-[10pt]');
    expect(bloculPreviewului('')).toContain('font-size: 10pt');
    // Hârtia o ia din `_styles.css`, care e împărțită cu drumul vechi.
    expect(citeste('api/_pdf/templates/shared/_styles.css')).toContain('font-size: 10pt');
  });

  it('interlinia e 1,15 peste tot', () => {
    expect(EDITORUL).toContain('leading-[1.15]');
    expect(bloculPreviewului('')).toContain('line-height: 1.15');
    expect(HARTIA).toMatch(/body\s*\{\s*line-height:\s*1\.15;/);
  });

  it('paragraful are 10pt DUPĂ și nimic înainte, peste tot', () => {
    expect(EDITORUL).toContain('[&_p]:mt-0');
    expect(EDITORUL).toContain('[&_p]:mb-[10pt]');
    expect(bloculPreviewului(' p')).toContain('margin: 0 0 10pt');
    expect(HARTIA).toMatch(/body p \{\s*margin: 0 0 10pt;/);
  });

  it('un paragraf gol ocupă un rând, peste tot', () => {
    // Fără regula asta, Chromium strânge `<p></p>` la înălțime zero și rândul
    // gol lăsat intenționat în șablon dispare de pe hârtie, dar nu și din
    // editor.
    expect(bloculPreviewului(' p:empty')).toContain('min-height: 1.15em');
    expect(HARTIA).toMatch(/body p:empty \{\s*min-height: 1\.15em;/);
  });

  it('listele sunt retrase cu 1,27 cm, peste tot', () => {
    expect(EDITORUL).toContain('[&_ul]:pl-[1.27cm]');
    expect(EDITORUL).toContain('[&_ol]:pl-[1.27cm]');
    expect(bloculPreviewului(' ul')).toContain('padding-left: 1.27cm');
    expect(HARTIA).toMatch(/body ul, body ol \{[^}]*padding-left: 1\.27cm;/);
  });

  it('editorul NU mai forțează o familie de litere proprie', () => {
    // `font-serif` pe elementul editorului bătea Montserratul moștenit de la
    // `.document-sheet`, fiindcă e clasă pusă chiar pe el. Rezultat măsurat în
    // browser: `ui-serif, Georgia, Cambria, "Times New Roman"`.
    expect(claseleEditorului).not.toContain('font-serif');
    expect(claseleEditorului).not.toContain('font-sans');
    // Control pozitiv: separarea claselor de comentarii chiar funcționează —
    // dacă `claseleEditorului` ar ieși gol, testul de mai sus ar trece degeaba.
    expect(claseleEditorului).toContain('text-[10pt]');
  });
});
