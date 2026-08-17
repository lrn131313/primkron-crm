import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Un eșec = UN anunț, și acela spune ce a spus baza.
 *
 * ## Ce se vedea
 *
 * 🟥 Măsurat în browser pe 17 aug 2026, pe clientul „Diana Vasile", cu cererea
 * de ștergere oprită în drum și un refuz fabricat: **o singură cerere, DOUĂ
 * anunțuri roșii**, iar cel inutil deasupra:
 *
 *     1. „Eroare la ștergerea clientului"        ← `catch`-ul paginii, text fix
 *     2. „PROBĂ: baza a refuzat ștergerea." + sfat ← `onError`, prin `aratEroarea`
 *
 * Adică omul citea primul, care nu spune nimic, și-l acoperea pe al doilea,
 * care spunea exact ce s-a întâmplat și ce să facă.
 *
 * ## De ce se scria așa
 *
 * Tiparul din pagini era `toast.error(error instanceof Error ? error.message :
 * 'text fix')`. Dar erorile Supabase **nu sunt** `Error` — sunt obiecte simple
 * `{ code, message, hint, details }`. Deci `instanceof Error` e mereu fals și
 * se ajungea MEREU pe textul fix. Ce spunea baza se pierdea de tot.
 *
 * Comparație: un translator care, ori de câte ori nu recunoaște actul care i se
 * întinde, spune „scrie ceva pe hârtia asta" și o pune în sertar.
 *
 * ## Ce păzește proba asta
 *
 * Două tipare, ambele măsurate:
 *
 * 1. `toast.error(… instanceof Error …)` — pierde ce a spus baza.
 * 2. `toast.error(x.message)` gol — sare peste traducere, peste poarta de plan
 *    („feature_not_in_plan" în engleză) și peste sfatul din `hint`.
 *
 * Amândouă se scriu cu `aratEroarea(error, 'text de rezervă')`.
 *
 * Nu păzește anunțul dublu în sine — ăla se vede doar pe ecran, nu în text.
 * Regula rămâne: **dacă mutația are `onError` care anunță, apelantul NU mai
 * anunță.** `catch`-ul lui doar oprește drumul de succes.
 */

const RADACINA = join(process.cwd(), 'src');
const EU_INSAMI = fileURLToPath(import.meta.url);

/**
 * Locuri unde mesajul brut e CORECT, cu motivul scris.
 *
 * Se adaugă aici doar erori pe care le construim NOI, cu text românesc scris de
 * mână — nu erori venite de la bază sau de la o bibliotecă.
 */
const IERTATE: Array<{ fisier: string; deCe: string }> = [
  {
    fisier: 'src/hooks/useContractMutations.ts',
    deCe: '`ContractPackageError` e clasa noastră; `message` e scris de noi, în română, și spune exact care anexe au picat.',
  },
  {
    fisier: 'src/hooks/useAcordaPlan.ts',
    deCe: 'Folosește eroarea mai bine decât cere regula: citește CODUL ei și scoate din `DE_CE_A_REFUZAT` o explicație scrisă anume. Textul nu conține numele erorii, dar vine din ea.',
  },
];

function fisiereSursa(dir: string, gasite: string[] = []): string[] {
  for (const nume of readdirSync(dir)) {
    const cale = join(dir, nume);
    if (statSync(cale).isDirectory()) {
      fisiereSursa(cale, gasite);
    } else if (/\.tsx?$/.test(nume) && !cale.includes('__tests__')) {
      gasite.push(cale);
    }
  }
  return gasite;
}

const TIPARE = [
  {
    nume: 'instanceof Error',
    regex: /toast\.error\([^)]*instanceof Error/,
    deCe: 'erorile Supabase nu sunt `Error`, deci se cade MEREU pe textul fix și se pierde ce a spus baza',
  },
  {
    nume: 'mesaj brut',
    regex: /toast\.error\(\s*[a-zA-Z_$][\w$]*(\?)?\.message\s*\)/,
    deCe: 'sare peste traducere, peste poarta de plan și peste sfatul din `hint`',
  },
];

/**
 * Corpul mâinii care începe pe rândul `i`, numărând acolade.
 *
 * ⚠️ Prima variantă tăia corpul la primul rând care începe cu aceeaşi adâncime
 * şi acoladă. Pe o mână scrisă pe UN rând (`onError: () => setStare('error'),`)
 * n-avea ce să găsească, aşa că o lua la vale prin codul de după şi raporta un
 * `toast.error` care aparţinea altcuiva. Un paznic care arată cu degetul spre
 * omul greşit e mai rău decât unul care doarme.
 */
function corpulMainii(randuri: string[], i: number): string {
  const primul = randuri[i];
  const deschide = (primul.match(/\{/g) ?? []).length;
  if (deschide === 0) return primul; // scrisă pe un rând, fără acolade

  let adancime = 0;
  const corp: string[] = [];
  for (let j = i; j < randuri.length; j++) {
    corp.push(randuri[j]);
    adancime += (randuri[j].match(/\{/g) ?? []).length;
    adancime -= (randuri[j].match(/\}/g) ?? []).length;
    if (j > i && adancime <= 0) break;
    if (j === i && adancime === 0) break;
  }
  return corp.join('\n');
}

/**
 * Argumentele fiecărui `toast.error(…)` / `toast.warning(…)` din text.
 *
 * ⚠️ ARGUMENTELE, nu apelul întreg. Prima variantă întorcea apelul cu tot cu
 * nume — iar `toast.error(` conţine el însuşi „err". Paza căuta parametrul
 * `err` şi-l găsea… în propriul cuvânt „error". A trecut controlul negativ cu
 * bugul pus înapoi în cod: un paznic care se salută pe sine şi zice că e curat.
 */
function anunturileDin(text: string): string[] {
  const gasite: string[] = [];
  const cautator = /toast\.(?:error|warning)\(/g;
  let m = cautator.exec(text);
  while (m) {
    let adancime = 0;
    let k = m.index + m[0].length - 1;
    for (; k < text.length; k++) {
      if (text[k] === '(') adancime++;
      else if (text[k] === ')') {
        adancime--;
        if (adancime === 0) break;
      }
    }
    gasite.push(text.slice(m.index + m[0].length, k));
    m = cautator.exec(text);
  }
  return gasite;
}

describe('un eșec = un anunț', () => {
  it('🟥 nicio pagină nu mai aruncă ce a spus baza', () => {
    const iertate = new Set(IERTATE.map((i) => i.fisier));
    const vinovati: string[] = [];

    for (const cale of fisiereSursa(RADACINA)) {
      if (cale === EU_INSAMI) continue;
      const relativa = cale.slice(cale.indexOf('src/'));
      if (iertate.has(relativa)) continue;
      if (relativa.endsWith('src/lib/aratEroarea.ts')) continue;

      const text = readFileSync(cale, 'utf8');
      // Comentariile CITEAZĂ tiparele — chiar fişierele reparate explică ce
      // scria înainte. Un paznic care se sperie de descrierea hoţului nu e
      // paznic. (Măsurat: primul rulaj a raportat propriul meu comentariu.)
      const randuri = text.split('\n').map((r) => (/^\s*(\/\/|\*|\/\*)/.test(r) ? '' : r));

      for (const tipar of TIPARE) {
        for (const [i, rand] of randuri.entries()) {
          if (tipar.regex.test(rand)) {
            vinovati.push(`${relativa}:${i + 1} — ${tipar.nume}: ${tipar.deCe}`);
          }
        }
      }

      // 🟥 Al treilea tipar, măsurat pe ecran de două ori: în mâna care tratează
      // necazul, un anunț cu TEXT FIX între ghilimele.
      //
      // Două feluri, aceeași pagubă:
      //   `onError: () => toast.error('Eroare la generarea linkului')`
      //        — mâna nici măcar nu PRIMEȘTE eroarea
      //   `onError: (_err, …) => { …; toast.error('Nu s-a putut adăuga nota.') }`
      //        — o primește și o ignoră, cu tot cu underscore
      //
      // Regula e simplă: în `onError`, textul fix se dă lui `aratEroarea` ca
      // REZERVĂ, nu ca răspuns. `onError: () => setCeva(null)` rămâne în regulă
      // — acolo chiar nu se anunță nimic.
      for (const [i, rand] of randuri.entries()) {
        const antet = rand.match(/onError: (?:async )?\(([^)]*)\)/);
        if (!antet) continue;
        // `(eroare: Error)` → `eroare`. Fără tăierea tipului, numele nu s-ar
        // regăsi niciodată în anunţ şi paza ar arăta cu degetul spre toată lumea.
        const numeEroare = (antet[1].split(',')[0] ?? '').split(':')[0].trim().replace(/^_/, '');
        const text = corpulMainii(randuri, i);
        if (text.includes('aratEroarea')) continue;

        // Un anunţ în care eroarea nu apare deloc e un anunţ care o aruncă.
        // `toast.error('Titlu', { description: eroare.message })` e în regulă:
        // acolo omul chiar află ce a spus baza.
        const cuvantIntreg = numeEroare ? new RegExp(`\\b${numeEroare}\\b`) : null;
        for (const anunt of anunturileDin(text)) {
          if (!cuvantIntreg || !cuvantIntreg.test(anunt)) {
            vinovati.push(`${relativa}:${i + 1} — onError cu text fix: aruncă tot ce a spus baza`);
            break;
          }
        }
      }
    }

    expect(
      vinovati,
      `Folosește \`aratEroarea(error, 'text de rezervă')\` în locurile astea:\n${vinovati.join('\n')}`
    ).toEqual([]);
  });

  it('lista de iertați rămâne mică și motivată', () => {
    // Dacă lista crește, întreabă de fiecare dată: chiar e mesajul NOSTRU, sau
    // e al bazei îmbrăcat în `Error`? Al bazei se traduce.
    expect(IERTATE.length).toBeLessThanOrEqual(3);
    for (const i of IERTATE) {
      expect(i.deCe.length, `iertarea pentru ${i.fisier} n-are motiv scris`).toBeGreaterThan(30);
    }
  });
});
