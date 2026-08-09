import type { Tables } from '@/integrations/supabase/types';

/**
 * Ce lipseşte de pe o vânzare ca să poţi lucra cu ea.
 *
 * ## De ce există fişierul ăsta
 *
 * O vânzare născută dintr-un deal câştigat în Pipeline vine fără **mod de
 * plată** — pentru că în Pipeline nu se scrie nicăieri cum plăteşte omul.
 * Măsurat 8 aug 2026: 6 din 6 vânzări venite din Pipeline erau aşa.
 *
 * Rubrica goală e corectă: în clipa în care dai „Câştigat", chiar nu se ştie.
 * O rubrică completată cu prima variantă din listă ar fi o minciună, şi ar
 * ajunge tipărită pe contract.
 *
 * Ce nu era corect: **nimic nu-ţi spunea**. Vânzarea arăta întreagă, iar gaura
 * o descopereai când voiai să faci actele. Aici se calculează semnul.
 *
 * ## Un singur loc, dinadins
 *
 * Lista trăieşte AICI, nu în fiecare ecran. Când doi consumatori îşi scriu
 * fiecare varianta lui, se despart la primul câmp nou — s-a întâmplat deja de
 * şapte ori în proiectul ăsta într-o săptămână.
 */

type Sale = Tables<'sales'>;

/** Un câmp lipsă, cu numele pe româneşte, gata de arătat omului. */
export interface CampLipsa {
  camp: string;
  eticheta: string;
}

/**
 * Câmpurile fără de care vânzarea nu se poate duce până la capăt.
 *
 * Deocamdată unul singur. E scris ca listă pentru că următorul o să vină —
 * iar când vine, se adaugă într-un singur loc şi apare pe toate ecranele.
 */
const OBLIGATORII: ReadonlyArray<{
  camp: keyof Sale;
  eticheta: string;
  lipseste: (s: Sale) => boolean;
}> = [
  {
    camp: 'payment_method',
    eticheta: 'mod de plată',
    // `?? ''` ar ascunde diferenţa dintre „nescris" şi „scris gol"; aici
    // amândouă înseamnă acelaşi lucru — omul n-a ales încă.
    lipseste: (s) => s.payment_method === null || s.payment_method === '',
  },
];

/** Ce lipseşte, în ordinea în care se arată. Listă goală = totul e completat. */
export function dateLipsaPeVanzare(sale: Sale): CampLipsa[] {
  return OBLIGATORII.filter((r) => r.lipseste(sale)).map((r) => ({
    camp: String(r.camp),
    eticheta: r.eticheta,
  }));
}

/**
 * Textul de pe semn: „Lipsesc date: mod de plată".
 *
 * Întoarce `null` când nu lipseşte nimic, ca să poţi scrie direct
 * `{text && <span>{text}</span>}` fără să mai numeri.
 */
export function textDateLipsa(sale: Sale): string | null {
  const lipsa = dateLipsaPeVanzare(sale);
  if (lipsa.length === 0) return null;
  return `Lipsesc date: ${lipsa.map((c) => c.eticheta).join(', ')}`;
}
