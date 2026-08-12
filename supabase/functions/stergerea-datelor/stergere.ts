// Ştergerea datelor — partea care se poate proba.
//
// Aici stă mesajul de ziua 90 şi socotelile din raport. `index.ts` rămâne doar
// mecanica: ce se citeşte, ce se şterge, ce se notează.
//
// Fişierul n-are NICIUN import din Deno, ca să poată fi probat de suita
// obişnuită (`npx vitest run`).
//
// ## De ce mesajul de ziua 90 stă AICI, nu cu celelalte cinci
//
// Celelalte cinci mesaje spun „datele TE AŞTEAPTĂ". Ăsta spune „datele S-AU
// ŞTERS" — o afirmaţie care e adevărată doar dacă ştergerea chiar a reuşit. Îl
// trimite deci cine şterge, după ce a şters, nu un calendar. Dacă ar pleca de
// la un calendar, ar putea anunţa o ştergere care n-a avut loc.

export interface FirmaStearsa {
  denumire: string | null;
  cui: string | null;
  emailPatron: string;
  numeleLui?: string | null;
  randuri: number;
  mese: number;
  fisiere: number;
  conturiSterse: number;
}

export interface Mesaj {
  subiect: string;
  titlu: string;
  corp: string[];
}

export function scapaHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const LUNI = [
  'ianuarie',
  'februarie',
  'martie',
  'aprilie',
  'mai',
  'iunie',
  'iulie',
  'august',
  'septembrie',
  'octombrie',
  'noiembrie',
  'decembrie',
];

/** „12 august 2026" */
export function dataRomaneste(clipa: string | Date): string {
  const d = typeof clipa === 'string' ? new Date(clipa) : clipa;
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${LUNI[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/**
 * Mesajul de ziua 90.
 *
 * E o înştiinţare, nu o ofertă. Nu are buton de plată şi nu-l îmbie înapoi:
 * omul tocmai şi-a pierdut datele, iar un „reia abonamentul" pus acolo ar suna
 * a batjocură. Îi spunem ce s-a întâmplat, ce rămâne al lui, şi atât.
 *
 * Contul lui NU dispare. Owner, 12 aug 2026: „aici nu are ce să se şteargă,
 * rămâne contul normal ca lead."
 */
export function mesajulDeZiua90(f: FirmaStearsa, acum: string | Date = new Date()): Mesaj {
  const numeFirma = f.denumire?.trim() ? f.denumire.trim() : 'firma dumneavoastră';

  return {
    subiect: `Datele ${numeFirma} au fost șterse`,
    titlu: 'Datele au fost șterse',
    corp: [
      `Astăzi, ${dataRomaneste(acum)}, am șters definitiv datele ${numeFirma}${
        f.cui ? ` (CUI ${f.cui})` : ''
      } din PrimKron. Contul au stat 90 de zile fără abonament activ.`,
      `Au fost șterse ${f.randuri} de înregistrări din ${f.mese} categorii și ${f.fisiere} fișiere încărcate. Ștergerea este definitivă — nu există copie de rezervă din care să le refacem.`,
      f.conturiSterse > 0
        ? `Conturile colegilor dumneavoastră (${f.conturiSterse}) au fost și ele șterse, fiindcă existau doar pentru această firmă.`
        : '',
      'Contul dumneavoastră de autentificare rămâne. Vă puteți conecta oricând pe primkron.ro și, dacă vreți să reluați, o luați de la început, cu date noi.',
      'Arhiva pe care ați fi putut-o descărca a fost ștearsă odată cu datele.',
    ].filter((x) => x !== ''),
  };
}

/** Mesajul, ca e-mail. Acelaşi înveliş sobru pentru toate. */
export function html(m: Mesaj): string {
  const paragrafe = m.corp
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#333">${scapaHtml(p)}</p>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="ro"><head><meta charset="utf-8"></head>
<body style="margin:0;padding:24px;background:#f6f6f4;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
    <h1 style="margin:0 0 20px;font-size:21px;line-height:1.3;color:#111">${scapaHtml(m.titlu)}</h1>
    ${paragrafe}
    <p style="margin:26px 0 0;font-size:13px;color:#888">PrimKron · contact@primkron.ro</p>
  </div>
</body></html>
`;
}

/** Câte rânduri, în total, dintr-o socoteală pe mese. */
export function cateRanduri(peMese: Record<string, number>): number {
  return Object.values(peMese ?? {}).reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
}

/**
 * Toate motivele pentru care o ştergere nu poate merge mai departe, într-o
 * singură frază.
 *
 * Se întorc TOATE, nu doar primul: altfel omul care citeşte raportul repară o
 * piedică, mai rulează o dată, şi dă peste următoarea.
 */
export function deCeNuSeSterge(opreliste: string[]): string {
  if (!opreliste || opreliste.length === 0) return '';
  return opreliste.join(' ');
}
