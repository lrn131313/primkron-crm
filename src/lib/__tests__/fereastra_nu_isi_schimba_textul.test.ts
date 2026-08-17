import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * O fereastră nu-și schimbă textul în timp ce dispare.
 *
 * ## Ce se vedea
 *
 * 🟥 Măsurat în browser pe 17 aug 2026, în panoul de administrare, pe tipul de
 * document „Ofertă Autorulat". Apeși coșul, apoi „Anulează", și citești titlul
 * din 15 în 15 milisecunde:
 *
 *     ms=0    „Șterge tipul «Ofertă Autorulat»?"
 *     ms=15   „Șterge tipul «»?"
 *
 * Numele dispare din întrebare în timp ce fereastra se stinge. Pe pagina de
 * echipă, aceeași zi, aceeași măsurătoare, era mai rău: „Șterge definitiv
 * agentul? … agentului Elena Marinescu" devenea „Dezactivează agentul? Agentul
 * **undefined** nu va mai putea accesa platforma", iar butonul roșu se stingea.
 * Titlu, explicație, numele omului, eticheta butonului și culoarea — toate
 * cinci, într-o cincisprezecime de secundă.
 *
 * ## De ce
 *
 * Ferestrele se deschid după `open={!!tinta}` și se închid cu `setTinta(null)`.
 * Dar Radix (biblioteca de ferestre) le ține montate încă vreo 150 de
 * milisecunde, cât ține animația de dispariție. În milisecundele alea ținta e
 * deja goală, deci tot ce se desena din ea se desenează din nimic.
 *
 * Comparație: un afiș care, în timp ce cade de pe perete, își schimbă textul.
 * Nimeni nu apucă să-l citească întreg, dar toată lumea vede că a clipit ceva.
 *
 * ## Cele două forme în regulă
 *
 * 1. **Învelit** — `{tinta && (…)}`, pe dinăuntru sau pe dinafară. Conținutul
 *    se demontează, deci n-are ce să se răstoarne.
 * 2. **Înghețat** — se desenează din `useTintaFerestrei(tinta)`, care ține
 *    minte ultima țintă adevărată.
 *
 * Regula, într-o propoziție: **ce se DESENEAZĂ are voie să supraviețuiască
 * închiderii; ce se EXECUTĂ, nu.** De-aia proba sare peste valorile mânerelor
 * (`onClick={…}`, `onOpenChange={…}`) — acolo ținta vie e obligatorie, altfel
 * butonul ar apuca să lucreze pe cine era selectat înainte.
 */

const RADACINA = join(process.cwd(), 'src');
const EU_INSAMI = fileURLToPath(import.meta.url);

/**
 * Locuri unde ținta vie se desenează pe bună dreptate, cu motivul scris.
 *
 * Lista e goală și trebuie să rămână așa. Dacă apare ceva aici, întreabă întâi:
 * chiar nu se poate îngheța, sau doar e mai comod așa?
 */
const IERTATE: Array<{ fisier: string; deCe: string }> = [];

function fisiereSursa(dir: string, gasite: string[] = []): string[] {
  for (const nume of readdirSync(dir)) {
    const cale = join(dir, nume);
    if (statSync(cale).isDirectory()) {
      fisiereSursa(cale, gasite);
    } else if (nume.endsWith('.tsx') && !cale.includes('__tests__')) {
      gasite.push(cale);
    }
  }
  return gasite;
}

/**
 * Scoate valoarea fiecărei proprietăți-mâner: `onClick={…}`, `onOpenChange={…}`.
 *
 * ⚠️ Fără asta, proba ar cere înghețarea și în `onClick` — exact pe dos. Acolo
 * ținta vie e obligatorie: un buton care lucrează pe ultima țintă ținută minte
 * ar șterge, la a doua deschidere, rândul de la prima.
 */
function taieManerele(text: string): string {
  const bucati: string[] = [];
  const cautator = /\bon[A-Z]\w*=\{/g;
  let i = 0;
  let m = cautator.exec(text);
  while (m) {
    bucati.push(text.slice(i, m.index));
    let adancime = 0;
    let k = m.index + m[0].length - 1;
    for (; k < text.length; k++) {
      if (text[k] === '{') adancime++;
      else if (text[k] === '}') {
        adancime--;
        if (adancime === 0) break;
      }
    }
    i = k + 1;
    cautator.lastIndex = i;
    m = cautator.exec(text);
  }
  bucati.push(text.slice(i));
  return bucati.join('');
}

/** Elementul JSX care poartă `open={!!X}` — de la `<Tag` până la închiderea lui. */
function elementul(randuri: string[], iOpen: number): { tag: string; corp: string } | null {
  let start = iOpen;
  while (start >= 0 && !/<[A-Z]\w*/.test(randuri[start])) start--;
  if (start < 0) return null;
  const tag = /<([A-Z]\w*)/.exec(randuri[start])?.[1];
  if (!tag) return null;

  const corp: string[] = [];
  for (let j = start; j < Math.min(start + 400, randuri.length); j++) {
    corp.push(randuri[j]);
    if (new RegExp(`</${tag}>`).test(randuri[j])) break;
    if (j > start && /^\s*\/>/.test(randuri[j])) break;
  }
  return { tag, corp: corp.join('\n') };
}

describe('fereastra nu-și schimbă textul în timp ce dispare', () => {
  it('🟥 nicio fereastră nu se desenează din ținta care tocmai s-a golit', () => {
    const iertate = new Set(IERTATE.map((i) => i.fisier));
    const vinovati: string[] = [];

    for (const cale of fisiereSursa(RADACINA)) {
      if (cale === EU_INSAMI) continue;
      const relativa = cale.slice(cale.indexOf('src/'));
      if (iertate.has(relativa)) continue;

      // Comentariile CITEAZĂ tiparul — chiar fișierele reparate explică ce
      // scria înainte. Un paznic care se sperie de descrierea hoțului nu e
      // paznic. (Vezi `un_esec_un_anunt.test.ts`, unde a pățit-o de trei ori.)
      const randuri = readFileSync(cale, 'utf8')
        .split('\n')
        .map((r) => (/^\s*(\/\/|\*|\/\*)/.test(r) ? '' : r));

      for (const [i, rand] of randuri.entries()) {
        const m = /open=\{!!(\w+)\}/.exec(rand);
        if (!m) continue;
        const tinta = m[1];

        const gasit = elementul(randuri, i);
        if (!gasit) continue;
        const desen = taieManerele(gasit.corp);

        // Învelit pe dinăuntru: `<Dialog open={!!X}>{X && (…)}</Dialog>`
        if (new RegExp(`\\{${tinta}\\s*&&`).test(desen)) continue;
        // Învelit pe dinafară: `{X && (<Dialog open={!!X} … />)}`
        const inainte = randuri.slice(Math.max(0, i - 6), i).join('\n');
        if (new RegExp(`\\{${tinta}\\s*&&\\s*\\(\\s*$`, 'm').test(inainte)) continue;

        // Prima potrivire e chiar `open={!!X}`; orice alta e desen.
        const pomeniri = desen.match(new RegExp(`\\b${tinta}\\b`, 'g')) ?? [];
        if (pomeniri.length > 1) {
          vinovati.push(
            `${relativa}:${i + 1} — <${gasit.tag}> se desenează din \`${tinta}\` (${pomeniri.length - 1}×)`
          );
        }
      }
    }

    expect(
      vinovati,
      'Îngheață ce se DESENEAZĂ cu `useTintaFerestrei(ținta)`, sau învelește ' +
        'conținutul în `{ținta && (…)}`. Butoanele rămân pe ținta vie.\n' +
        vinovati.join('\n')
    ).toEqual([]);
  });

  it('lista de iertați rămâne goală', () => {
    expect(IERTATE.length).toBeLessThanOrEqual(1);
    for (const i of IERTATE) {
      expect(i.deCe.length, `iertarea pentru ${i.fisier} n-are motiv scris`).toBeGreaterThan(30);
    }
  });
});
