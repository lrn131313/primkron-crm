/**
 * Ce scrie fereastra de confirmare când ștergi ceva.
 *
 * ## De ce există
 *
 * 🟥 Aceeași operație era descrisă în trei feluri, două dintre ele false.
 * Măsurat 17 aug 2026:
 *
 * | Unde | Ce scria | Ce se întâmpla de fapt |
 * |---|---|---|
 * | Lista de documente | „Această acțiune nu poate fi anulată." | rândul rămâne în bază, ascuns |
 * | Pagina aceluiași document | „va rămâne în baza de date conform legislației contabile" | același lucru, alt înțeles |
 * | Pipeline, un lead | „Lead-ul va fi mutat în arhivă" | nu există nicio arhivă |
 * | Pipeline, zece lead-uri | „Această acțiune nu poate fi anulată." | ACEEAȘI mutație, rulată în serie |
 *
 * Efectul, documentat de Nielsen Norman Group: omul învață că textul roșu nu
 * prezice nimic și îl citește ca zgomot. Iar când apare singura fereastră care
 * spune adevărul, n-o mai crede nimeni.
 *
 * Comparație: e ca eticheta de pe o cutie de medicamente. Dacă pe trei cutii
 * identice scriu trei lucruri diferite, nu mai citești eticheta pe niciuna.
 *
 * ## Regula de aici
 *
 * O singură propoziție per fel de lucru, scrisă o singură dată, folosită în
 * toate ferestrele — pentru unul sau pentru o sută. Dacă se schimbă ce face
 * baza, se schimbă AICI, și se schimbă peste tot deodată.
 *
 * ## Adevărul de azi
 *
 * Regula ownerului (16 aug 2026): „înștiințăm clienții că orice ștergere nu
 * poate fi recuperată." Nu există niciun drum de recuperare în aplicație, și
 * asta e voit. Deci nicio propoziție de aici nu promite unul.
 *
 * Documentele fac o notă în plus: numărul lor rămâne rezervat. Altfel
 * `generate_contract_number` (care ia `MAX+1`) l-ar da din nou altui document,
 * și-ar apărea două documente diferite cu același număr în istoric — exact
 * bugul reparat la comenzile de service pe 17 aug.
 */

/**
 * Doar felurile care aveau propoziția scrisă în MAI MULTE locuri, deci puteau
 * să drifteze — și au driftat. Mașina, clientul, vânzarea și comanda de service
 * au fiecare o singură fereastră (`DeleteCarDialog` & co., montate în două
 * pagini, dar scrise o dată), iar ce spun e adevărat: se șterg de-a binelea.
 * N-au ce căuta aici până nu apare a doua copie a textului.
 */
export type FelDeStergere = 'document' | 'lead';

const PROPOZITII: Record<FelDeStergere, { unul: string; maiMulte: string }> = {
  document: {
    unul: 'Documentul, anexele și fișierele lui se șterg definitiv, din bază și din depozit. Nu pot fi aduse înapoi. Numărul lui nu se dă altui document.',
    maiMulte:
      'Documentele, anexele și fișierele lor se șterg definitiv, din bază și din depozit. Nu pot fi aduse înapoi. Numerele lor nu se dau altor documente.',
  },
  /* 🟥 Notiţele. `deal_notes.deal_id` e pe CASCADE, iar propoziţia asta nu le
     pomenea: 7 lead-uri din 21 aveau notiţe (9 cu totul) şi plecau tăcut.
     Măsurat 22 aug 2026.

     Fereastra unui SINGUR lead arată şi cifra, din `get_lead_delete_impact`.
     Aici e nevoie de regulă în cuvinte, fiindcă ştergerea în masă nu întreabă
     lead cu lead — iar o propoziţie care tace despre notiţe e chiar clasa de
     care îşi bate joc comentariul de mai sus. */
  lead: {
    unul: 'Lead-ul și notițele lui dispar din pipeline și nu pot fi aduse înapoi.',
    maiMulte: 'Lead-urile și notițele lor dispar din pipeline și nu pot fi aduse înapoi.',
  },
};

/** Propoziția care spune ce se întâmplă. `câte` decide singularul de plural. */
export function ceSeIntamplaLaStergere(fel: FelDeStergere, cate = 1): string {
  const p = PROPOZITII[fel];
  return cate === 1 ? p.unul : p.maiMulte;
}
