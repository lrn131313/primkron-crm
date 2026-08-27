/**
 * Textele mesajelor de inactivitate — partea care se poate proba.
 *
 * 🟥 De ce stă separat de `index.ts`: funcțiile de margine nu intră nici în
 * `tsc`, nici în Vitest (măsurat, e o gaură cunoscută a proiectului). Fișierul
 * ăsta n-are NICIUN import din Deno, deci suita obișnuită îl poate încărca și
 * verifica. `index.ts` doar îl cheamă.
 *
 * Ce se probează aici sunt exact lucrurile care dor dacă ies greșit: data
 * ștergerii, ce scrie despre arhivă, și care mesaje pleacă indiferent de
 * dezabonare.
 */

/** Pragurile la care se scrie, în zile de la pierderea abonamentului. */
export const PRAGURI = [14, 30, 60, 83, 89, 90] as const;

/** Planurile au două nume: în bază `basic|premium|enterprise`, pe site altele. */
export const PLAN_CRM_LA_SITE: Record<string, string> = {
  basic: 'silver',
  premium: 'gold',
  enterprise: 'platinum',
};

export interface RandDeScris {
  dealership_id: string;
  nume_firma: string;
  ciclu_din: string;
  zile_inactiv: number;
  ziua: number;
  sarite: number[];
  email_patron: string;
  nume_patron: string | null;
  plan_code: string | null;
  masini: number;
  clienti: number;
  contracte: number;
  facturi: number;
}

export interface Mesaj {
  subiect: string;
  titlu: string;
  paragrafe: string[];
  buton: string;
  /** Anunț contractual: pleacă întotdeauna, fără dezabonare. */
  contractual: boolean;
}

export function scapaHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** „12 august 2026" — data pe care o citește un om, nu una de calculator. */
export function dataRomaneste(d: Date): string {
  return d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Ziua în care se șterge tot: exact 90 de zile de la pornirea numărătorii. */
export function ziuaStergerii(cicluDin: string): Date {
  return new Date(new Date(cicluDin).getTime() + 90 * 86400000);
}

/**
 * Enumeră ce are omul, fără să înșire zerouri.
 *
 * „7 clienți și 2 contracte" e mai convingător decât „7 clienți, 0 mașini,
 * 2 contracte, 0 facturi" — un zero într-o listă de valoare lucrează împotriva
 * ta.
 */
export function inventarul(r: {
  masini: number;
  clienti: number;
  contracte: number;
  facturi: number;
}): string {
  const bucati: string[] = [];
  const adauga = (n: number, unu: string, multe: string) => {
    if (n > 0) bucati.push(`${n} ${n === 1 ? unu : multe}`);
  };
  adauga(r.masini, 'mașină', 'mașini');
  adauga(r.clienti, 'client', 'clienți');
  adauga(r.contracte, 'contract', 'contracte');
  adauga(r.facturi, 'factură', 'facturi');
  if (bucati.length === 0) return '';
  if (bucati.length === 1) return bucati[0];
  return `${bucati.slice(0, -1).join(', ')} și ${bucati[bucati.length - 1]}`;
}

/**
 * Mesajul potrivit pentru ziua atinsă. `null` = nu se trimite de aici.
 *
 * 🟥 Ziua 90 întoarce `null` intenționat: mesajul ei spune „datele s-au șters",
 * deci îl trimite cine chiar le șterge. Un calendar n-are voie să anunțe o
 * ștergere care poate nu s-a întâmplat.
 */
export function compuneMesajul(r: RandDeScris): Mesaj | null {
  const prenume = (r.nume_patron ?? '').trim().split(/\s+/)[0] || null;
  const salut = prenume ? `Bună, ${scapaHtml(prenume)},` : 'Bună,';
  const stergerea = dataRomaneste(ziuaStergerii(r.ciclu_din));
  const ce = inventarul(r);

  switch (r.ziua) {
    case 14:
      // 🟥 Arhiva NU se pomenește aici. La 14 zile omul e cel mai ușor de
      // recâștigat, iar un mesaj despre arhivă concurează cu cel despre
      // reactivare. Decizia ownerului, 12 aug 2026.
      return {
        subiect: 'Datele tale te așteaptă în Primkron',
        titlu: 'Te așteptăm înapoi',
        paragrafe: [
          salut,
          ce
            ? `Tot ce ai construit e neatins: <strong>${ce}</strong>. Nimic nu s-a pierdut.`
            : 'Contul tău e neatins, exact cum l-ai lăsat.',
          'Un singur clic și continui de unde ai rămas — nu trebuie să introduci parola.',
        ],
        buton: 'Reia abonamentul',
        contractual: false,
      };

    case 30:
      return {
        subiect: ce ? `${ce} — încă acolo` : 'Contul tău Primkron e încă acolo',
        titlu: 'Nimic nu s-a pierdut',
        paragrafe: [
          salut,
          ce
            ? `Au trecut 30 de zile de când n-ai mai intrat. În contul tău sunt în continuare <strong>${ce}</strong>.`
            : 'Au trecut 30 de zile de când n-ai mai intrat. Contul tău e în continuare acolo.',
          'Reiei abonamentul și găsești totul exact cum l-ai lăsat, în aceeași secundă.',
        ],
        buton: 'Reia abonamentul',
        contractual: false,
      };

    case 60:
      // Prima oară când pomenim arhiva, cu data până la care e valabilă.
      return {
        subiect: `Datele tale se șterg pe ${stergerea}`,
        titlu: 'Mai ai 30 de zile',
        paragrafe: [
          salut,
          `Pe <strong>${stergerea}</strong> se șterg definitiv toate datele firmei tale, inclusiv conturile echipei. Ștergerea nu se poate anula.`,
          `Dacă nu vrei să reiei abonamentul acum, găsești o <strong>arhivă completă a datelor</strong> în contul tău de pe primkron.ro. E disponibilă până pe ${stergerea}.`,
        ],
        buton: 'Reia abonamentul',
        contractual: false,
      };

    case 83:
      return {
        subiect: `7 zile până la ștergerea datelor (${stergerea})`,
        titlu: 'Mai ai 7 zile',
        paragrafe: [
          salut,
          `Pe <strong>${stergerea}</strong> se șterg definitiv datele firmei tale${ce ? ` — ${ce}` : ''}, conturile echipei <strong>și arhiva</strong>.`,
          `Arhiva din contul tău de pe primkron.ro e valabilă tot până pe ${stergerea}. După acea dată nu mai există nicăieri.`,
        ],
        buton: 'Reia abonamentul',
        contractual: true,
      };

    case 89:
      return {
        subiect: `Mâine se șterg datele tale (${stergerea})`,
        titlu: 'Mâine',
        paragrafe: [
          salut,
          `<strong>Mâine, ${stergerea}</strong>, se șterg datele firmei tale, conturile echipei și arhiva. Definitiv.`,
          // Ultima zi în care mai poate lua ceva: îi spunem și UNDE, nu doar că
          // expiră. Testul a prins lipsa asta — spunea „expiră" fără adresă.
          'Arhiva din contul tău de pe primkron.ro poate fi descărcată doar până azi.',
        ],
        buton: 'Reia abonamentul',
        contractual: true,
      };

    default:
      return null;
  }
}

/** Unde îl trimitem înapoi: direct la plata planului pe care îl avea. */
export function intoarcerea(planCodCrm: string | null, siteUrl: string): string {
  const cheie = planCodCrm ? PLAN_CRM_LA_SITE[planCodCrm] : undefined;
  return cheie ? `${siteUrl}/plata?plan=${cheie}` : `${siteUrl}/planuri`;
}

export function html(m: Mesaj, link: string): string {
  const p = m.paragrafe.map((t) => `<p style="margin:0 0 14px">${t}</p>`).join('');
  const subsol = m.contractual
    ? 'Acest mesaj face parte din condițiile serviciului și se trimite indiferent de preferințele de comunicare.'
    : 'Dacă nu mai vrei mesaje de genul ăsta, răspunde la acest e-mail cu „stop".';

  return `<!doctype html><html lang="ro"><body style="margin:0;background:#f6f6f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border-radius:12px;padding:32px">
<tr><td>
<p style="margin:0 0 24px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#71717a">Primkron</p>
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3">${scapaHtml(m.titlu)}</h1>
<div style="font-size:15px;line-height:1.6">${p}</div>
<p style="margin:28px 0 0">
  <a href="${link}" style="display:inline-block;background:#f26522;color:#fff;text-decoration:none;padding:13px 24px;border-radius:8px;font-weight:600;font-size:15px">${scapaHtml(m.buton)}</a>
</p>
<p style="margin:16px 0 0;font-size:13px;color:#71717a">Linkul te conectează direct, fără parolă. Este valabil 24 de ore și poate fi folosit o singură dată.</p>
<hr style="border:0;border-top:1px solid #e4e4e7;margin:28px 0 16px">
<p style="margin:0;font-size:12px;color:#a1a1aa">${subsol}</p>
</td></tr></table></td></tr></table></body></html>`;
}
