import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { reteta } from '@/lib/geometriaPaginii';

/**
 * Nicio suprafață nu rescrie rețeta foii.
 *
 * # Cum funcționează acum
 *
 * Un document trece prin trei suprafețe: editorul, fereastra de previzualizare
 * și hârtia. Rețeta lui — litera, mărimea, interlinia, spațiul dintre
 * paragrafe — se scrie o SINGURĂ dată, pe foaia albă (`.document-sheet`), și
 * se moștenește în tot ce e înăuntru. Exact ca `docDefaults` în Word.
 *
 * Asta înseamnă că regula de apărat nu mai e „aceleași valori în trei locuri",
 * ci una mai simplă și mai greu de încălcat din greșeală:
 *
 *   **nimic dinăuntrul foii nu are voie să-și scrie propria literă, mărime
 *   sau interlinie.**
 *
 * # De ce tocmai asta, măsurat
 *
 * O clasă pusă chiar pe un element bate valoarea moștenită de la părinte,
 * oricât de „mai importantă" ar părea aceasta din urmă. Așa a stat `font-serif`
 * pe elementul editorului luni de zile: foaia cerea Montserrat, iar editorul
 * scria cu Georgia. Nimeni n-a observat, fiindcă nimic nu se plânge — se
 * schimbă doar desenul literei.
 *
 * Aceeași capcană exista și în `index.css`, unde `.document-preview-body`
 * primea `font-family: Montserrat` ca regulă proprie. Cât timp toate
 * documentele erau Montserrat, nu se vedea. Din clipa în care formularul de
 * ghișeu a primit litera lui cu piciorușe, previzualizarea l-ar fi arătat tot
 * cu Montserrat — iar hârtia altfel.
 *
 * # Cifrele, și de unde vin
 *
 * Măsurate în `docDefaults` din fiecare draft:
 *
 * | draft | literă | mărime | interlinie | după fiecare ¶ |
 * |---|---|---|---|---|
 * | Anexa 1 · GDPR · PV · ofertă | Montserrat | 10pt | 1,15 | 10pt |
 * | Formular ITL 054 | Times New Roman | 10pt | 1,0 | **0** |
 *
 * ⚠️ Interlinia din tabel e cea din Word, adică un MULTIPLU al înălțimii
 * naturale a literei — nu o valoare de pus direct în CSS. `line-height: 1.15`
 * înmulțește mărimea literei, care e mai mică decât înălțimea ei; transcrisă ca
 * atare, cifra strânge fiecare rând cu ~18%. Conversia stă în `caWord` din
 * `geometriaPaginii.ts`, iar cifrele finale sunt 1,4019 și 1,1499.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (relativ: string) => readFileSync(path.join(RADACINA, relativ), 'utf-8');

const EDITORUL = citeste('src/components/contracts/DocumentEditor.tsx');
const FOAIA_DE_STIL = citeste('src/index.css');
const HARTIA = citeste('api/_pdf/utils/template-engine.ts');
const RETETA_HARTIEI = citeste('api/_pdf/utils/geometriaPaginii.ts');

/** Doar șirurile de clase Tailwind, fără comentariile din jur. */
const claseleEditorului = (EDITORUL.match(/^\s*'[^']*'/gm) ?? []).join(' ');

/**
 * Clasele care se aplică ÎNTREGULUI editor, nu unui element dinăuntru.
 *
 * Distincția contează: `[&_h2]:text-[15px]` stabilește mărimea titlurilor de
 * nivel doi, ceea ce e legitim; `text-[14px]` pe rădăcină ar rescrie rețeta
 * moștenită de la foaie pentru tot documentul.
 */
const claseleRadacinii = EDITORUL.match(/'focus:outline-none[^']*'/)?.[0] ?? '';

/** Corpurile tuturor regulilor CSS care numesc selectorul dat. */
function reguliCss(selector: string): string {
  const faraComentarii = FOAIA_DE_STIL.replace(/\/\*[\s\S]*?\*\//g, '');
  const corpuri: string[] = [];
  for (const regula of faraComentarii.split('}')) {
    const acolada = regula.indexOf('{');
    if (acolada === -1) continue;
    const selectori = regula
      .slice(0, acolada)
      .split(',')
      .map((s) => s.trim());
    if (selectori.includes(selector)) corpuri.push(regula.slice(acolada + 1));
  }
  return corpuri.join('\n');
}

describe('rețeta documentului', () => {
  it('cele cinci drafturi cu Montserrat pornesc de la 10pt, interlinie ca în Word, 10pt după paragraf', () => {
    expect(reteta('anexa_spec')).toEqual({
      familie: "'Montserrat', 'Noto Sans', sans-serif",
      pt: 10,
      // 1,4019 = 1,15 × 1,2190. Draftul cere „multiplu 1,15", iar Word înmulțește
      // ÎNĂLȚIMEA NATURALĂ a literei (1,2190 pentru Montserrat, din tabelul
      // `hhea`), nu mărimea ei. Copiat ca 1,15, `line-height` din CSS strângea
      // rândurile: măsurat pe hârtie, 4,03 mm la noi față de 4,95 la partener.
      interlinie: 1.4019,
      dupaParagrafPt: 10,
      // Bulinele nu se răresc: stilul „ListParagraph" din draft are
      // `contextualSpacing`, adică „nu adăuga spațiu între paragrafe de același
      // stil". Numărat pe documente: Anexa 1 → 6 goluri de 0 pt, procesul-verbal
      // 5, oferta 6. Foaia tipărită punea 1,5 pt din senin.
      intreBulinePt: 0,
    });
  });

  it('interlinia e multiplul din Word ÎNMULȚIT cu înălțimea naturală a literei', () => {
    // Poarta anume pentru capcana asta: cine vede „1,15" în draft și scrie 1,15
    // în CSS strânge fiecare rând din fiecare document cu ~18%.
    const INALTIMEA_MONTSERRAT = 1.219;
    const INALTIMEA_LIBERATION = 1.1499;
    expect(reteta('anexa_spec').interlinie).toBeCloseTo(1.15 * INALTIMEA_MONTSERRAT, 4);
    expect(reteta('cvc_national').interlinie).toBeCloseTo(1 * INALTIMEA_LIBERATION, 4);
    // Și niciodată multiplul brut.
    expect(reteta('anexa_spec').interlinie).not.toBeCloseTo(1.15, 2);
    expect(reteta('cvc_national').interlinie).not.toBeCloseTo(1, 2);
  });

  it('contractul cadru are litera comună dar ZERO spațiu între paragrafe', () => {
    // Măsurat paragraf cu paragraf în draft: 126 din cele 129 de paragrafe scriu
    // anume `w:after="0"`, doar TREI moștenesc cei 10 pt din rețeta de plecare.
    // Deci pentru cadru zero e regula, nu excepția. Cu 10 pt peste tot, actul
    // ieșea pe 6 pagini; la partener are 5. Măsurat pe PDF-ul tipărit după
    // reparație: 5 pagini.
    expect(reteta('cvc_cadru')).toEqual({
      familie: "'Montserrat', 'Noto Sans', sans-serif",
      pt: 10,
      interlinie: 1.4019,
      dupaParagrafPt: 0,
      intreBulinePt: 0,
    });
    // Litera și interlinia rămân ale rețetei comune — se schimbă DOAR spațiul.
    expect(reteta('cvc_cadru').familie).toBe(reteta('anexa_spec').familie);
    expect(reteta('cvc_cadru').interlinie).toBe(reteta('anexa_spec').interlinie);
    expect(reteta('cvc_cadru').dupaParagrafPt).not.toBe(reteta('anexa_spec').dupaParagrafPt);
  });

  it('celelalte patru drafturi cu Montserrat PĂSTREAZĂ cei 10pt după paragraf', () => {
    // Contrar cadrului, la ele moștenirea e majoritară: Anexa 1 35 din 51,
    // oferta 35 din 50, procesul-verbal 13 din 24.
    //
    // Acordul GDPR e în listă din alt motiv: el nu moștenește nimic, dar cel mai
    // mare grup de goluri măsurate în draftul lui (23 de perechi listă↔text) e
    // 10,8 pt, deci 10 rămâne cea mai bună aproximare. Vezi `RETETA_GDPR`.
    for (const tip of ['anexa_spec', 'gdpr', 'oferta', 'pvr']) {
      expect(reteta(tip).dupaParagrafPt).toBe(10);
    }
  });

  it('acordul GDPR are rânduri SIMPLE, restul rămâne ca la celelalte', () => {
    // Măsurat cu lanțul de stiluri rezolvat: acordul e singurul draft scris pe
    // „Compact"/„BodyText"/„FirstParagraph", care scriu ele `w:line="240"`,
    // adică multiplu 1. 86 din 110 paragrafe la simplu, 24 la 1,15 — numărate cu
    // `scripts/fidelitate/masoara-ritm-draft.py`.
    // O citire care se uită doar la paragraf, nu și la stil, spunea invers
    // („84 din 110 moștenesc rețeta de plecare") — de aceea testul ăsta există.
    expect(reteta('gdpr')).toEqual({
      familie: "'Montserrat', 'Noto Sans', sans-serif",
      pt: 10,
      interlinie: 1.219,
      dupaParagrafPt: 10,
      intreBulinePt: 0,
    });
    // Și nu e rețeta comună: exact asta e abaterea.
    expect(reteta('gdpr').interlinie).toBeLessThan(reteta('anexa_spec').interlinie);
    expect(reteta('gdpr').interlinie).toBeCloseTo(1 * 1.219, 4);
    // Bulinele rămân lipite pe TOATE documentele. Stilul „Compact" al acordului
    // scrie 1,8 pt înainte + 1,8 pt după, dar pe hârtia draftului pasul dintre
    // două buline e de UN RÂND (4,45 mm măsurat, față de 5,57 dacă s-ar aduna).
    // Word adună cele două valori, LibreOffice ia maximul — verificat pe același
    // draft, pe perechile de 9 pt + 9 pt: pe hârtie e rând + 9 pt, nu + 18.
    for (const tip of ['anexa_spec', 'oferta', 'pvr', 'cvc_cadru', 'cvc_national', 'gdpr']) {
      expect(reteta(tip).intreBulinePt, tip).toBe(0);
    }
  });

  it('formularul de ghișeu are litera lui, mărimea lui și ZERO spațiu', () => {
    // 97 din cele 101 de paragrafe ale draftului n-au niciun spațiu. Cu 10pt
    // moșteniți, formularul n-ar mai încăpea pe o foaie.
    expect(reteta('cvc_national')).toEqual({
      familie: "'Liberation Serif', 'Times New Roman', serif",
      pt: 10,
      // Draftul nu spune nimic despre interlinie -> Word tipărește „simplu",
      // adică multiplu 1 din înălțimea naturală a Liberation Serif (1,1499).
      interlinie: 1.1499,
      dupaParagrafPt: 0,
      intreBulinePt: 0,
    });
  });

  it('copia din api are aceleași cifre ca cea din src', () => {
    for (const bucata of [
      "familie: \"'Montserrat', 'Noto Sans', sans-serif\"",
      "familie: \"'Liberation Serif', 'Times New Roman', serif\"",
      'pt: 10',
      'INALTIMEA_NATURALA',
      'caWord(1.15, INALTIMEA_NATURALA.montserrat)',
      'caWord(1, INALTIMEA_NATURALA.liberationSerif)',
      'dupaParagrafPt: 10',
      'dupaParagrafPt: 0',
      'intreBulinePt: 0',
      'cvc_national: RETETA_FORMULAR',
    ]) {
      expect(RETETA_HARTIEI).toContain(bucata);
    }
  });

  it('copia din api leagă FIECARE tip cu rețetă proprie, nu doar formularul', () => {
    // Gaura pe care a găsit-o un control negativ: ștergeam `cvc_cadru` DOAR din
    // copia de pe hârtie și niciun test nu se plângea. Pe ecran documentul ar fi
    // arătat strâns, iar la imprimantă ar fi ieșit răsfirat, pe 6 pagini în loc
    // de 5 — adică exact bug-ul reparat, întors pe furiș și doar pe hârtie.
    //
    // Fișierele sunt copii deliberate (`api/` nu are voie să importe din `src/`,
    // din pricina limitei de funcții de pe Vercel), deci singurul lucru care le
    // ține în acord e verificarea asta.
    for (const legatura of [
      'cvc_national: RETETA_FORMULAR',
      'cvc_cadru: RETETA_CADRU',
      'gdpr: RETETA_GDPR',
    ]) {
      expect(RETETA_HARTIEI).toContain(legatura);
    }
    // Și rețeta acordului trebuie să fie chiar rânduri simple.
    expect(RETETA_HARTIEI).toContain('interlinie: caWord(1, INALTIMEA_NATURALA.montserrat)');
    // Și rețeta cadrului trebuie să fie chiar cea comună cu spațiul stins.
    expect(RETETA_HARTIEI).toMatch(
      /RETETA_CADRU: Reteta = \{ \.\.\.RETETA_COMUNA, dupaParagrafPt: 0 \}/
    );
  });
});

describe('nimic dinăuntrul foii nu-și rescrie rețeta', () => {
  it('editorul nu-și scrie litera, mărimea sau interlinia', () => {
    expect(claseleRadacinii).not.toMatch(/\bfont-(serif|sans|mono)\b/);
    expect(claseleRadacinii).not.toMatch(/\btext-\[/);
    expect(claseleRadacinii).not.toMatch(/\bleading-/);
    // Control pozitiv: extragerea chiar a găsit clasele rădăcinii.
    expect(claseleRadacinii).toContain('focus:outline-none');
  });

  it('previzualizarea nu-și scrie litera sau mărimea', () => {
    for (const selector of ['.document-preview-body', '.document-sheet']) {
      expect(reguliCss(selector)).not.toContain('font-family');
      expect(reguliCss(selector)).not.toContain('font-size');
      expect(reguliCss(selector)).not.toContain('line-height');
    }
  });
});

describe('ce nu se poate moșteni călătorește prin variabilă', () => {
  it('spațiul dintre paragrafe vine din variabila pusă de foaie, pe ambele ecrane', () => {
    // Marginile nu se moștenesc, deci valoarea trebuie dusă explicit.
    expect(reguliCss('.document-preview-body p')).toContain('var(--spatiu-paragraf');
    expect(reguliCss('.document-sheet .ProseMirror p')).toContain('var(--spatiu-paragraf');
  });

  it('hârtia scrie aceeași valoare, din rețeta documentului', () => {
    expect(HARTIA).toMatch(/body p \{\s*margin: 0 0 \$\{r\.dupaParagrafPt\}pt;/);
    expect(HARTIA).toMatch(/font-family: \$\{r\.familie\}/);
    expect(HARTIA).toMatch(/font-size: \$\{r\.pt\}pt/);
    expect(HARTIA).toMatch(/line-height: \$\{r\.interlinie\}/);
  });

  it('golul dintre buline vine din rețetă, pe hârtie ȘI pe ecran', () => {
    // Ce se vedea: foaia tipărită punea `margin: 0.15em` pe fiecare rând de
    // listă (≈1,5 pt), ecranul nu punea nimic — același document, două ritmuri.
    // Nicio suprafață n-are voie să scrie cifra de mână.
    expect(HARTIA).toMatch(/body li \+ li \{\s*margin-top: \$\{r\.intreBulinePt\}pt;/);
    // Și rândul de listă în sine nu mai poartă nicio cifră scrisă de mână.
    expect(HARTIA).toMatch(/body li \{\s*margin: 0;\s*\}/);
    expect(reguliCss('.document-preview-body li + li')).toContain('var(--intre-buline');
    expect(reguliCss('.document-sheet .ProseMirror li + li')).toContain('var(--intre-buline');
    // Și foaia chiar duce valoarea mai departe.
    expect(citeste('src/lib/geometriaPaginii.ts')).toContain("'--intre-buline'");
  });

  it('listele sunt retrase cu 1,27 cm pe toate trei suprafețele', () => {
    // Măsurat în `numbering.xml`: TOATE listele din TOATE drafturile au aceeași
    // geometrie, deci aici valoarea chiar e una singură.
    expect(claseleEditorului).toContain('[&_ul]:pl-[1.27cm]');
    expect(claseleEditorului).toContain('[&_ol]:pl-[1.27cm]');
    expect(reguliCss('.document-preview-body ul')).toContain('padding-left: 1.27cm');
    // ⚠️ `[^}]*` NU merge aici: corpul regulii conține `${r.dupaParagrafPt}`,
    // deci are o acoladă închisă în mijloc și căutarea s-ar opri înainte.
    expect(HARTIA).toMatch(/body ul, body ol \{[\s\S]{0,120}?padding-left: 1\.27cm;/);
  });
});
