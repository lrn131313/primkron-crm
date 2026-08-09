import { z } from 'zod';
import { PAYMENT_METHOD_OPTIONS } from '@/lib/paymentMethods';

/**
 * Cum se plătește — ACEEAȘI listă ca pe contract (decizie owner, 7 aug 2026).
 *
 * Până atunci erau două: vânzarea oferea `financing / card / mixed`, contractul
 * `credit_bancar / rate_dealer`. Se potriveau doar trei valori din șase, așa că
 * informația nu putea trece dintr-o parte în alta — deși contractul o are
 * completată la 131 din 137 de acte, iar vânzarea la 0 din 21.
 *
 * De azi contractul semnat își dă metoda vânzării pe care o naște
 * (`fn_contractul_semnat_isi_face_vanzarea`). Ca să fie posibil, lista trebuie
 * să fie una singură — de-aia se importă, nu se rescrie.
 *
 * 🟥 Nu adăuga aici o opțiune fără migrarea care lărgește AMBELE `CHECK`-uri
 * (`sales_payment_method_check`, `contracts_payment_method_check`). Exact așa a
 * apărut bug-ul din 25 iul: formularul oferea ce baza refuza, `23514` la salvare.
 */
export const SALE_PAYMENT_METHODS = PAYMENT_METHOD_OPTIONS;

export const SALE_TYPES = [
  { value: 'retail', label: 'Retail' },
  { value: 'fleet', label: 'Fleet' },
  { value: 'trade_in', label: 'Trade-in' },
  { value: 'buy_back', label: 'Buy-back' },
  { value: 'demo', label: 'Demo' },
  { value: 'internal', label: 'Intern' },
] as const;

export const SALE_DELIVERY_TYPES = [
  { value: 'dealership', label: 'Ridicare din showroom' },
  { value: 'home_delivery', label: 'Livrare la client' },
  { value: 'transport', label: 'Transport' },
] as const;

export const SALE_FORM_TABS = ['general', 'livrare'] as const;
export type SaleFormTab = (typeof SALE_FORM_TABS)[number];

export const SALE_FORM_STEPS: Array<{ value: SaleFormTab; label: string }> = [
  { value: 'general', label: 'Bază' },
  { value: 'livrare', label: 'Livrare' },
];

export const saleFormSchema = z
  .object({
    customer_id: z.string().min(1, 'Selectează clientul'),
    car_id: z.string().optional(),
    agent_id: z.string().min(1, 'Selectează agentul'),
    // Defaults to `null` (empty input) — user must type a value. Submitting
    // an empty field would coerce NaN; the preprocess + nullable guard
    // surfaces a clean validation message instead.
    //
    // Zero NU mai e permis. Până acum scria explicit „pozitiv sau zero", iar
    // rândul cu „0,00 €" arăta în listă exact ca o vânzare adevărată: intra la
    // numărătoare, în rapoartele agentului, în cifra de afaceri. Nu era o
    // vânzare — era o rubrică necompletată deghizată în cifră. Aceeași regulă
    // stă și în bază (`sales_noi_au_pret_de_vanzare`), ca să nu depindă de ușa
    // pe care intri.
    sale_price: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : v),
      z.coerce
        .number({ invalid_type_error: 'Introduceți prețul' })
        .gt(0, 'Prețul de vânzare trebuie să fie mai mare ca zero')
        .nullable()
        .refine((v) => v !== null, 'Introduceți prețul')
    ),
    discount_amount: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? 0 : v),
      z.coerce.number().min(0, 'Reducerea trebuie să fie pozitivă sau zero')
    ),
    // Poza prețului de listă al mașinii, din clipa deschiderii vânzării. Rămâne
    // `null` pentru vânzările fără mașină — n-ar avea de unde să vină o cifră,
    // iar a inventa una ar fi o minciună.
    list_price: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : v),
      z.coerce.number().min(0, 'Prețul de listă trebuie să fie pozitiv').nullable()
    ),
    status: z.string().min(1, 'Selectează statusul'),
    // Obligatorie de pe 9 aug 2026 (decizie owner: „la noile vanzari sa se
    // ceara"). Era `optional()`, şi de-aia 21 de vânzări din 21 n-o aveau —
    // nici cele din pipeline, nici cele făcute de mână.
    //
    // Garda adevărată e în BAZĂ, pe trecerea la `contract_semnat`
    // (`trg_vanzarea_semnata_cere_metoda`) — asta de aici doar o cere devreme,
    // ca omul să n-o descopere ca eroare la salvare.
    payment_method: z.string().min(1, 'Selectează metoda de plată'),
    sale_type: z.string().optional(),
    delivery_type: z.string().optional(),
    estimated_delivery_date: z.string().optional(),
    actual_delivery_date: z.string().optional(),
    delivery_address: z.string().optional(),
    delivery_notes: z.string().optional(),
    is_financially_secured: z.boolean().default(false),
    lost_reason: z.string().optional(),
    lost_reason_detail: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    // Cele trei cifre trebuie să se închidă: listă − reducere = final.
    //
    // Formularul le ține sincronizate singur (schimbi una, celelalte se așază),
    // deci verificarea de aici e plasa de siguranță pentru hidratări vechi și
    // pentru orice cale care ocolește câmpurile. Aceeași regulă stă și în bază
    // — `sales_cele_trei_preturi_se_inchid` — ca să nu depindă de ușa pe care
    // intri.
    if (data.list_price != null) {
      if (data.discount_amount > data.list_price) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Reducerea nu poate depăși prețul de listă',
          path: ['discount_amount'],
        });
      } else if (data.list_price - data.discount_amount !== data.sale_price) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Listă − reducere trebuie să dea prețul de vânzare',
          path: ['sale_price'],
        });
      }
    } else if (data.discount_amount > data.sale_price) {
      // Fără preț de listă, singura relație care se poate verifica e că
      // reducerea nu înghite tot prețul.
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Reducerea nu poate depăși prețul de vânzare',
        path: ['discount_amount'],
      });
    }

    if (data.status === 'pierdut' && !data.lost_reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Selectează motivul pierderii',
        path: ['lost_reason'],
      });
    }

    if (data.delivery_type === 'transport' && !data.delivery_address?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Adresa de livrare este obligatorie pentru transport',
        path: ['delivery_address'],
      });
    }
  });

export type SaleFormValues = z.infer<typeof saleFormSchema>;

const FIELD_TAB_MAP: Partial<Record<keyof SaleFormValues, SaleFormTab>> = {
  customer_id: 'general',
  car_id: 'general',
  agent_id: 'general',
  sale_price: 'general',
  discount_amount: 'general',
  list_price: 'general',
  status: 'general',
  payment_method: 'general',
  sale_type: 'general',
  lost_reason: 'general',
  lost_reason_detail: 'general',
  delivery_type: 'livrare',
  estimated_delivery_date: 'livrare',
  actual_delivery_date: 'livrare',
  delivery_address: 'livrare',
  delivery_notes: 'livrare',
  is_financially_secured: 'livrare',
};

export function normalizeSaleFormTab(defaultTab?: string): SaleFormTab {
  if (defaultTab && SALE_FORM_TABS.includes(defaultTab as SaleFormTab)) {
    return defaultTab as SaleFormTab;
  }
  return 'general';
}

export function getSaleTabWithFirstError(errors: Record<string, unknown>): SaleFormTab | null {
  for (const fieldName of Object.keys(errors)) {
    const tab = FIELD_TAB_MAP[fieldName as keyof SaleFormValues];
    if (tab) return tab;
  }
  return null;
}
