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
 * Fiecare status răspunde la o singură întrebare: **s-a terminat afacerea?**
 *
 * 🟥 De ce un tabel şi nu două liste scrise separat: cererea ownerului,
 * 15 aug 2026 — „vânzările fără status disponibil pentru a proceda mai departe
 * spre finalizarea vânzării nu trebuie să apară în opțiuni de selectare".
 * Regula trăia într-un şir bătut la maşină, `'("livrat","pierdut")'`, adică o
 * listă cu cine NU are voie. Diferenţa se vede abia când cineva adaugă o stare
 * nouă — owner-ul a pomenit „anulat": cu o listă de excluderi, ea intră peste
 * tot fiindcă „nu e printre cele interzise", şi nimeni nu observă.
 *
 * `satisfies Record<SaleStatus, …>` face din asta o eroare de compilare:
 * o stare nouă în `SALE_STATUSES` fără un rând aici **nu trece de `tsc`**.
 * Comparaţie: nu mai ţinem la uşă o listă cu cine n-are voie, ci scriem pe
 * fiecare invitaţie dacă e validă.
 */
const S_A_TERMINAT = {
  prospect: false,
  calificat: false,
  oferta: false,
  negociere: false,
  castigat: false,
  contract_semnat: false,
  pregatire_livrare: false,
  livrat: true,
  pierdut: true,
} as const satisfies Record<SaleStatus, boolean>;

/**
 * Stările terminale. O vânzare de aici nu mai așteaptă o livrare.
 *
 * ⚠️ „Terminată" NU înseamnă „fără bani". O vânzare `livrat` e închisă ca
 * etapă, dar e fix aceea care poate avea rest de plată — 43.000 € în bază la
 * 15 aug 2026. Pentru bani se scoate doar `SALE_STATUS_LOST`, nu lista asta.
 */
export const CLOSED_SALE_STATUSES: readonly SaleStatus[] = SALE_STATUSES.filter(
  (s) => S_A_TERMINAT[s]
);

/**
 * Stările din care afacerea mai poate înainta spre finalizare.
 *
 * Se folosesc acolo unde omul ALEGE o vânzare ca punct de plecare — de exemplu
 * „Pornește de la o vânzare" din asistentul de documente. Pe o afacere livrată
 * (s-a terminat) sau pierdută (nu mai există) nu se mai fac hârtii noi.
 */
export const OPEN_SALE_STATUSES: readonly SaleStatus[] = SALE_STATUSES.filter(
  (s) => !S_A_TERMINAT[s]
);

export function isSaleStatus(value: string): value is SaleStatus {
  return (SALE_STATUSES as readonly string[]).includes(value);
}
