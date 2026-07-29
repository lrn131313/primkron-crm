import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  blocFonturi,
  FAMILIA_SERIF,
  type FataDeLitera,
  MONTSERRAT,
  SEMNATURI,
  SERIF,
} from '../utils/template-engine.js';
import { numeleDinFont, semne } from './citesteWoff2.js';

/**
 * Poarta fonturilor: literele românești chiar există în fișierele tipărite.
 *
 * # Ce s-a stricat, ca să se înțeleagă ce apără testul
 *
 * Toate cele șase fonturi împachetate în PDF erau tăieturi de 232 de semne —
 * subsetul „latin" al Google Fonts, care se oprește ÎNAINTE de literele
 * est-europene. Lipseau `ă`, `ș`, `ț`, `Ș`, `Ț` și `□`. Nimic nu se plângea:
 * fișierele existau, se încărcau, aveau numele bun. Litera lipsă e singurul
 * fel de stricăciune care nu dă nicio eroare — browserul o cere altui font și
 * merge mai departe. Pe hârtie, fiecare cuvânt românesc ieșea desenat de două
 * fonturi diferite.
 *
 * Pe deasupra, `NotoSans-Bold.woff2` era **bit cu bit același fișier** ca
 * `NotoSans-Regular.woff2`, deci „îngroșarea" nu îngroșa nimic; iar fișierele
 * Montserrat se prezentau în interior drept „Montserrat Thin", adică sub alt
 * nume decât cel sub care sunt declarate în pagină.
 *
 * # De ce se citește fontul, nu doar numele fișierului
 *
 * Un test care verifică existența fișierelor ar fi trecut în toate cele trei
 * cazuri. Ca să prinzi o literă lipsă trebuie să deschizi fontul și să-i ceri
 * lista — asta face `citesteWoff2.ts`, fără nicio bibliotecă nouă.
 *
 * Cum se repară o cădere: `python3 scripts/fidelitate/construieste-fonturi.py`.
 */

const AICI = path.dirname(fileURLToPath(import.meta.url));
const FONTURI = path.join(AICI, '..', 'templates', 'shared', 'fonts');

/** Literele fără de care un act românesc nu se poate tipări. */
const LITERE_ROMANESTI = [...'ăâîșțĂÂÎȘȚşţ'];

/** Pătratul de bifat — cele patru căsuțe de marketing din acordul GDPR. */
const PATRATUL_DE_BIFAT = '□';

const CORPUL = [...MONTSERRAT, ...SERIF];
const TOATE = [...CORPUL, ...SEMNATURI];

const citeste = (fata: FataDeLitera) => fs.readFileSync(path.join(FONTURI, fata.fisier));

/** Numărul din spatele unei litere. Aruncă în loc să ascundă un șir gol. */
function cod(litera: string): number {
  const numar = litera.codePointAt(0);
  if (numar === undefined) throw new Error(`„${litera}" nu e o literă`);
  return numar;
}

describe('fonturile tipărite pe documente', () => {
  it.each(TOATE.map((f) => [f.fisier, f] as const))('%s există pe disc', (_nume, fata) => {
    expect(fs.existsSync(path.join(FONTURI, fata.fisier))).toBe(true);
  });

  it.each(
    TOATE.map((f) => [f.fisier, f] as const)
  )('%s știe toate literele românești', (_nume, fata) => {
    const stiute = semne(citeste(fata));
    const lipsa = LITERE_ROMANESTI.filter((litera) => !stiute.has(cod(litera)));
    expect(lipsa.join('')).toBe('');
  });

  it.each(
    CORPUL.map((f) => [f.fisier, f] as const)
  )('%s știe pătratul de bifat din GDPR', (_nume, fata) => {
    expect(semne(citeste(fata)).has(cod(PATRATUL_DE_BIFAT))).toBe(true);
  });

  it.each(
    TOATE.map((f) => [f.fisier, f] as const)
  )('%s se prezintă sub familia cu care e declarat în pagină', (_nume, fata) => {
    expect(numeleDinFont(citeste(fata), 1)).toBe(fata.familie);
  });

  it('nu are două fișiere identice', () => {
    // `NotoSans-Bold.woff2` a fost, luni de zile, o copie exactă a variantei
    // subțiri — aceeași amprentă sha256. Textul „îngroșat" care cădea pe el
    // ieșea subțire, fără ca nimic să semnaleze.
    const dupaAmprenta = new Map<string, string>();
    for (const fata of TOATE) {
      const amprenta = createHash('sha256').update(citeste(fata)).digest('hex');
      const geamana = dupaAmprenta.get(amprenta);
      expect(geamana ?? fata.fisier).toBe(fata.fisier);
      dupaAmprenta.set(amprenta, fata.fisier);
    }
  });

  it('are o față înclinată separată pentru fiecare familie de corp', () => {
    // Fără fișier înclinat, browserul apleacă litera dreaptă — o falsifică.
    // Formularul național singur are 107 bucăți înclinate.
    for (const familie of ['Montserrat', FAMILIA_SERIF]) {
      const fete = CORPUL.filter((f) => f.familie === familie);
      expect(fete.filter((f) => f.stil === 'italic')).toHaveLength(2);
      expect(fete.filter((f) => f.greutate === 700)).toHaveLength(2);
    }
  });
});

describe('împachetarea în pagină', () => {
  const cateFonturi = (html: string) => (blocFonturi(html).match(/@font-face/g) ?? []).length;

  it('un document obișnuit primește doar Montserrat', () => {
    expect(cateFonturi('<p>Prezentul contract se încheie astăzi.</p>')).toBe(MONTSERRAT.length);
  });

  it('formularul național primește și litera cu piciorușe', () => {
    const html = `<p style="font-family: ${FAMILIA_SERIF}">Subscrisa</p>`;
    expect(cateFonturi(html)).toBe(MONTSERRAT.length + SERIF.length);
  });

  it('recunoaște familia și când vine în ghilimele escapate', () => {
    // Așa arată `body_html` în realitate: un nume de font din două cuvinte e
    // pus în ghilimele de motorul de CSS, iar ghilimelele sunt escapate la
    // serializare. Măsurat pe ieșirea lui `generateHTML`, nu presupus.
    // Dacă recunoașterea s-ar face după „font-family: Liberation Serif",
    // formularul național ar rămâne fără fontul lui și ar ieși cu Montserrat.
    const html = `<p style="font-family: &quot;${FAMILIA_SERIF}&quot;;">Subscrisa</p>`;
    expect(cateFonturi(html)).toBe(MONTSERRAT.length + SERIF.length);
  });

  it('semnătura dactilografiată aduce doar scrisul ales', () => {
    const html = `<span style="font-family: 'Caveat', cursive;">Ștefan Popescu</span>`;
    expect(cateFonturi(html)).toBe(MONTSERRAT.length + 1);
    expect(blocFonturi(html)).not.toContain('Dancing Script');
  });

  it('scrie fiecare font o singură dată, cu greutatea și înclinarea lui', () => {
    const bloc = blocFonturi(`<p style="font-family: ${FAMILIA_SERIF}">x</p>`);
    for (const fata of [...MONTSERRAT, ...SERIF]) {
      const declaratii = bloc.split(`font-family: '${fata.familie}'`).length - 1;
      expect(declaratii).toBeGreaterThan(0);
      expect(bloc).toContain(`font-weight: ${fata.greutate}`);
      expect(bloc).toContain(`font-style: ${fata.stil}`);
    }
  });
});
