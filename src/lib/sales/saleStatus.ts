/**
 * Statusurile unei vânzări — o singură listă, cea pe care o acceptă baza.
 *
 * ## De ce există fișierul
 *
 * Tabloul de bord filtra pe statusuri care NU EXISTĂ. Măsurat 2026-07-28:
 *
 *   - „Vânzări recente" cerea `status = 'delivered'`. Constrângerea
 *     `sales_status_check` nu permite `delivered` — livrarea se cheamă
 *     `livrat`. Cardul nu putea afișa niciodată nimic, la niciun dealer,
 *     oricâte vânzări livrate ar fi avut.
 *   - „Livrări în așteptare" excludea `['delivered', 'cancelled']`. Niciunul
 *     nu există, deci nu excludea nimic: numărul includea și vânzările deja
 *     livrate, și pe cele pierdute.
 *
 * Amândouă tăceau: PostgREST nu se plânge de o valoare care nu se potrivește
 * cu nimic, întoarce zero rânduri. Un card gol arată exact ca un dealer fără
 * vânzări.
 *
 * `useCustomerDetailsStats.ts` scria deja `['delivered', 'cancelled', 'livrat',
 * 'pierdut']` — cineva observase driftul și l-a cârpit într-un singur loc,
 * păstrând ambele ortografii în loc să le reducă la una.
 *
 * Lista de mai jos e copiată din constrângerea din bază şi testul din
 * `__tests__/saleStatus.test.ts` o ţine sincronizată.
 */

/**
 * `sales_status_check` (interogat 2026-07-28):
 *
 *   CHECK (status = ANY (ARRAY['prospect','calificat','oferta','negociere',
 *                              'castigat','contract_semnat','pregatire_livrare',
 *                              'livrat','pierdut']))
 */
export const SALE_STATUSES = [
  'prospect',
  'calificat',
  'oferta',
  'negociere',
  'castigat',
  'contract_semnat',
  'pregatire_livrare',
  'livrat',
  'pierdut',
] as const;

export type SaleStatus = (typeof SALE_STATUSES)[number];

/** Vânzarea s-a încheiat cu mașina predată. */
export const SALE_STATUS_DELIVERED: SaleStatus = 'livrat';

/** Vânzarea s-a încheiat fără mașină predată. */
export const SALE_STATUS_LOST: SaleStatus = 'pierdut';

/**
 * Stările terminale. O vânzare de aici nu mai așteaptă o livrare și nu mai
 * are un rest de încasat care să conteze.
 */
export const CLOSED_SALE_STATUSES = [SALE_STATUS_DELIVERED, SALE_STATUS_LOST] as const;

export function isSaleStatus(value: string): value is SaleStatus {
  return (SALE_STATUSES as readonly string[]).includes(value);
}
