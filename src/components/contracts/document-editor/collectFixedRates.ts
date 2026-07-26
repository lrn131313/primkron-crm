import type { JSONContent } from '@tiptap/react';

export interface FixedRate {
  /** Numărul clauzei, ex. „9.2". Absent dacă paragraful nu începe cu unul. */
  clause: string | null;
  /** Procentul așa cum e scris în document: „5%", „0,1%/zi". */
  rate: string;
  /** Ce urmează după procent, scurtat — ca dealerul să știe despre ce e vorba. */
  context: string;
}

/**
 * Procentele fixe din corpul documentului (user 2026-07-26: „la generare
 * document ar trebui să înștiințeze utilizatorul despre asta").
 *
 * Contractul cadru impune două cifre care nu vin din niciun câmp și sunt
 * aceleași pentru orice dealer și orice client: 5% daune-interese la rezoluțiune
 * (art. 9.2) și 0,1%/zi penalități de întârziere (art. 9.4). Sunt obligații
 * financiare reale ale cumpărătorului, dar în editor arată ca text obișnuit,
 * deci trec neobservate — iar „Marchează generat" le trimite mai departe.
 *
 * CITEȘTE DIN DOCUMENT, nu dintr-o listă scrisă de mână. Trei motive:
 *   · dealerul POATE edita textul înainte de generare — dacă a schimbat 5% în
 *     3%, înștiințarea trebuie să spună 3%, altfel minte;
 *   · corpul e înghețat la creare, deci un document vechi poate avea alte cifre
 *     decât șablonul de azi;
 *   · dacă partenerul adaugă mâine o a treia clauză cu procent, apare singură.
 * (A patra oară azi când o listă scrisă de mână ar fi rămas în urmă — vezi
 * `useDocumentVariablesData`, `runPackage`, moștenirea anexelor.)
 *
 * Pură, ca `collectEmptyChips`. Deduplică pe (clauză, procent): același procent
 * repetat în aceeași clauză e un singur lucru de știut.
 */
export function collectFixedRates(json: JSONContent): FixedRate[] {
  const found: FixedRate[] = [];
  const seen = new Set<string>();

  const walk = (node: JSONContent | undefined) => {
    if (!node) return;

    // Un paragraf e unitatea care poartă și numărul clauzei, și procentul; textul
    // lui poate fi spart în mai multe noduri (bold, chip-uri), deci îl reunesc.
    if (node.type === 'paragraph' || node.type === 'heading') {
      const text = flattenText(node);
      if (text.includes('%')) {
        const clause = text.match(/^\s*(\d{1,2}\.\d{1,2})\.?\s/)?.[1] ?? null;
        // „5%", „0,1%/zi", „0.1 %" — cifra, virgulă/punct opțional, apoi %,
        // plus un eventual „/zi" lipit sau despărțit.
        const rateRe = /(\d+(?:[.,]\d+)?)\s*%(\s*\/\s*zi)?/g;
        let m = rateRe.exec(text);
        while (m !== null) {
          const rate = `${m[1]}%${m[2] ? '/zi' : ''}`;
          const key = `${clause ?? ''}|${rate}`;
          if (!seen.has(key)) {
            seen.add(key);
            found.push({ clause, rate, context: contextAfter(text, m.index + m[0].length) });
          }
          m = rateRe.exec(text);
        }
      }
    }

    for (const child of node.content ?? []) walk(child);
  };

  walk(json);
  return found;
}

/** Textul unui nod, inclusiv chip-urile îngheţate şi marcajele din interior. */
function flattenText(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  const own = typeof node.attrs?.frozenText === 'string' ? node.attrs.frozenText : '';
  const children = (node.content ?? []).map(flattenText).join('');
  return own + children;
}

/**
 * Vreo 60 de caractere după procent, tăiate la ultimul cuvânt întreg — cât să se
 * înțeleagă despre ce e vorba, fără să repete toată clauza în dialog.
 */
function contextAfter(text: string, from: number): string {
  const rest = text.slice(from).replace(/^[\s,]+/, '');
  if (rest.length <= 60) return rest.replace(/[.;]\s*$/, '');
  const cut = rest.slice(0, 60);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 30 ? cut.slice(0, lastSpace) : cut).replace(/[.,;]\s*$/, '')}…`;
}
