/**
 * Fereastra de plată de după perioada plătită. UN singur număr, un singur loc.
 *
 * ## La ce foloseşte
 *
 * Dealerului îi pică plata reînnoirii — i-a expirat cardul, sau banca a cerut o
 * confirmare pe care n-a apucat s-o dea. Stripe îl trece `past_due`, CRM-ul îl
 * scrie `suspended`. Owner, 20 aug 2026: *„Accesul continuă cu +5 zile după
 * expirarea abonamentului ca și cum, scadența tot 5 zile."*
 *
 * Cele cinci zile NU sunt un cadou: în aceeaşi clipă i se emite factura pe luna
 * respectivă, cu scadenţa fix în ziua în care se închide uşa. Plăteşte → rămâne
 * înăuntru. Nu plăteşte → stornăm factura şi se închide. E un termen de plată,
 * nu o favoare.
 *
 * ## De ce DOAR pentru „suspended"
 *
 * Pe 12 aug 2026 ownerul a scos o fereastră de graţie de 7 zile care se dădea
 * TUTUROR — inclusiv celui care ANULASE, adică omului care ne spusese limpede
 * că pleacă. Aia chiar era CRM nevândut. Fereastra de acum are un beneficiar şi
 * o factură în spate:
 *
 *   · `suspended`  → +5 zile. Are o factură cu scadenţă de plătit.
 *   · `cancelled`  → 0 zile. N-are ce plăti; şi-a dus luna cumpărată la capăt.
 *   · `trial`/`active` → 0 zile. Dacă Stripe nu ne-a spus încă „a picat",
 *     n-am emis nicio factură cu termen care să ţină uşa deschisă.
 *
 * ## 🟥 Acelaşi număr trăieşte şi în BAZĂ
 *
 * `public.fereastra_de_gratie()` întoarce acelaşi `interval '5 days'`, iar
 * `public.abonamentul_da_acces` îl aplică după aceeaşi regulă. Cele două nu se
 * pot lega automat — sunt limbi diferite — dar `__tests__/gratia_e_un_singur_numar.test.ts`
 * le ţine faţă în faţă şi cade dacă derivează.
 */

/** Zilele de acces peste perioada plătită, pentru un abonament SUSPENDAT. */
export const ZILE_DE_GRATIE = 5;

const ZI_MS = 24 * 60 * 60 * 1000;

/**
 * Clipa în care se închide uşa pentru rândul ăsta de abonament.
 *
 * Oglinda lui `public.abonamentul_da_acces` din bază: aceeaşi ramură, acelaşi
 * număr. Funcţie pură — se probează fără bază şi fără ceas fals.
 */
export function accesulSeInchideLa(status: string, sfarsitulPerioadei: string | Date): Date {
  const sfarsit = new Date(sfarsitulPerioadei);
  if (status !== 'suspended') return sfarsit;
  return new Date(sfarsit.getTime() + ZILE_DE_GRATIE * ZI_MS);
}
