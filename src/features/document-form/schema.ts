import { z } from 'zod';
import { CONTRACT_TYPES } from '@/hooks/useContracts';
import { isFinancialDocType, requiresSalePrice } from '@/lib/documentTypeGroups';

// "Note" tab removed — notes are added separately from the document
// detail page (Note tab on the sidebar). Keeping it on the create/edit
// form duplicated the surface and confused the lifecycle.
export type TabValue = 'tip' | 'parti' | 'date';

export const STEPS: { value: TabValue; label: string }[] = [
  { value: 'tip', label: 'Tip Document' },
  { value: 'parti', label: 'Părți' },
  { value: 'date', label: 'Date' },
];

export const documentFormSchema = z
  .object({
    // Free string, NOT an enum of the 7 defaults: the document_types
    // registry can serve per-dealer custom slugs and those must pass
    // form validation end-to-end. Unknown/inactive slugs are rejected
    // server-side by useCreateContract's registry lookup.
    document_type: z.string().min(1, 'Tipul documentului este obligatoriu'),

    // Părți
    /**
     * Din ce vânzare vine documentul. OPȚIONAL cu bună știință: contractul cadru
     * trebuie să se poată face și fără vânzare, fiindcă semnarea lui e ceea ce
     * NAȘTE vânzarea (`trg_contractul_semnat_isi_face_vanzarea`). Dacă ar fi
     * obligatoriu, lanțul s-ar mușca de coadă.
     *
     * Când e completat, clientul și mașina vin din vânzare, iar baza verifică
     * să se potrivească (`_contracts_documentul_se_potriveste_cu_vanzarea`).
     */
    sale_id: z.string().optional(),
    /**
     * Din ce PROGRAMARE de test drive vine acordul. Spre deosebire de
     * `sale_id`, ăsta e o POARTĂ, nu o scurtătură: pe `document_type ===
     * 'test_drive'` e obligatoriu (vezi `superRefine` mai jos), fiindcă hârtia
     * e tipăritura unei plimbări din agendă, nu un act de sine stătător.
     *
     * Ownerul, 22 aug 2026: „nu poţi genera acord test drive fără să ai intrare
     * de test drive". Regula stă şi în bază — `contracts_acordul_nou_are_programare`
     * pe hârtiile noi, plus `uq_un_acord_viu_pe_test_drive` pentru „unul singur".
     */
    test_drive_id: z.string().optional(),
    customer_id: z.string().optional(),
    car_id: z.string().optional(),
    assigned_agent_id: z.string().optional(),

    // Date — financial (conditionally required for sales documents)
    /**
     * Prețul de listă TIPĂRIT pe acest document → `contracts.list_price_at_signing`.
     * Moștenit de pe mașină la deschiderea formularului, editabil (o mașină se
     * poate vinde peste listă — extraopțiuni montate; măsurat: 66 din 287 de
     * documente au prețul final peste cel de listă).
     */
    list_price: z.coerce.number().min(0).optional(),
    /**
     * Prețul final = listă − reducere. NU se tastează: se calculează în DateTab
     * și se scrie aici, ca restul schemei (avans, conversie în lei, cerința de
     * preț pe tipurile de vânzare) să continue să lucreze cu un singur câmp.
     */
    sale_price: z.coerce.number().min(0).optional(),
    down_payment: z.coerce.number().min(0).optional(),
    discount: z.coerce.number().min(0).optional(),
    payment_method: z.string().optional(),
    signed_date: z.string().optional(),

    // Lei conversion (national form only — UI gated on cvc_national)
    lei_rate_mode: z.enum(['bnr', 'bnr_plus1', 'manual']).optional(),
    lei_manual_rate: z.coerce.number().min(0).optional(),

    // Date — test drive (conditionally required for test_drive)
    test_drive_date: z.string().optional(),
    test_drive_route: z.string().optional(),
    test_drive_duration: z.coerce.number().min(0).optional(),
    test_drive_km_start: z.coerce.number().min(0).optional(),
    test_drive_km_end: z.coerce.number().min(0).optional(),

    // Task 17 — „Generează și:" package checkboxes, rendered only when
    // document_type === 'cvc_cadru' in CREATE mode. Stripped by
    // formValuesToInsert (UI-only flags, not contract columns).
    generate_anexa_spec: z.boolean().optional(),
    generate_gdpr: z.boolean().optional(),
    generate_pvr: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    // Skip-on-unknown: requires-flags for custom/legacy slugs aren't in
    // the static map — those are enforced by the registry lookup in
    // useCreateContract instead.
    const typeInfo = CONTRACT_TYPES.find((t) => t.value === data.document_type);
    if (!typeInfo) return;

    if (typeInfo.requiresCustomer && !data.customer_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customer_id'],
        message: 'Clientul este obligatoriu pentru acest tip de document',
      });
    }
    if (typeInfo.requiresCar && !data.car_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['car_id'],
        message: 'Mașina este obligatorie pentru acest tip de document',
      });
    }

    // A price of 0 (or left empty) used to pass and then print „0 EUR" on a
    // document the client receives — a real defect, not a formality (user
    // 2026-07-25). Enforced only for the types whose template actually prints
    // the sale price; see PRICE_REQUIRED_DOC_TYPES for why `anexa_spec` is out.
    // Avans and Reducere legitimately stay 0 and are NOT covered here.
    //
    // 2026-07-28 — se verifică SURSELE, nu rezultatul.
    //
    // Verificarea stătea pe `sale_price`, dar de pe 27 iulie preţul final nu mai
    // e un câmp: se CALCULEAZĂ (`listă − reducere`) în `DateTab` şi se scrie cu
    // `form.setValue`. Nu există niciun `<input name="sale_price">`, deci o
    // eroare pusă acolo n-avea unde să apară — formularul se muta pe pasul
    // „Date", nu evidenţia nimic, iar butonul „Creează Document" părea mort.
    // Se declanşa exact când maşina n-are preţ de listă (`finalPrice` rămâne
    // `null`, `sale_price` nu se scrie niciodată): 16 din 78 de maşini,
    // măsurat.
    //
    // Acum eroarea aterizează pe câmpul pe care omul îl poate CORECTA şi spune
    // ce să facă. Efect secundar intenţionat: cele 3 ciorne cu preţ dar fără
    // listă (măsurate) sunt blocate până se completează — ele ar tipări un bloc
    // de preţuri care nu se adună.
    if (requiresSalePrice(data.document_type)) {
      const listaCeruta = Number(data.list_price);
      const reducereCeruta = Number(data.discount ?? 0);
      if (!(listaCeruta > 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['list_price'],
          message:
            'Completează prețul de listă — fără el documentul ar tipări „0 EUR" pe hârtia primită de client.',
        });
      } else if (reducereCeruta === listaCeruta) {
        // O reducere MAI MARE decât lista are regula ei, mai jos, pe acelaşi
        // câmp; aici prindem doar egalitatea, care lasă finalul exact la 0.
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['discount'],
          message: 'Reducerea lasă prețul final la 0. Micșoreaz-o sau mărește prețul de listă.',
        });
      }
    }

    // Aritmetica dintre cele trei sume (user 2026-07-26). În draftul
    // partenerului se închide: preț listă 21.900 − reducere 300 = valoare plată
    // 21.600. La noi prețul de vânzare e câmp independent, deci se putea emite
    // o ofertă în care cele trei cifre tipărite nu se adună — clientul o vede
    // pe hârtie, noi nu.
    //
    // Un avans mai mare decât prețul producea „Rest de plată: −5.000 EUR", iar
    // cele două câmpuri stau unul lângă altul, deci o cifră în plus e banal de
    // tastat. Zero rămâne valid la ambele: sunt opționale.
    const pret = Number(data.sale_price);
    if (pret > 0) {
      const avans = Number(data.down_payment ?? 0);
      if (avans > pret) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['down_payment'],
          message: 'Avansul nu poate depăși prețul de vânzare',
        });
      }
    }

    // Reducerea se măsoară față de prețul de LISTĂ, nu de cel final: finalul e
    // acum rezultatul scăderii (listă − reducere), deci a-l compara cu reducerea
    // ar fi circular și ar lăsa să treacă o reducere mai mare decât lista, care
    // dă preț final negativ.
    const listaPret = Number(data.list_price);
    const reducere = Number(data.discount ?? 0);
    if (listaPret > 0 && reducere > listaPret) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discount'],
        message: 'Reducerea nu poate depăși prețul de listă',
      });
    }

    // Curs manual ales, dar fără cifră: art. 4.1 ieșea „cursul convenit de
    // Părți." — fără să spună CARE curs, adică exact ce trebuia să precizeze.
    if (data.lei_rate_mode === 'manual' && !(Number(data.lei_manual_rate) > 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lei_manual_rate'],
        message: 'Introdu cursul manual, altfel documentul nu spune la ce curs se facturează',
      });
    }

    // Test drive: acordul se naşte dintr-o programare, nu din client + mașină.
    //
    // 🟥 Măsurat 22 aug 2026: 33 de programări în bază, 49 de acorduri, ZERO
    // legături între ele — nu se putea spune care hârtie e a cărei plimbări.
    // Ownerul: „nu poţi genera acord test drive fără să ai intrare de test
    // drive". Aceeaşi regulă e şi în bază (`contracts_acordul_nou_are_programare`),
    // ca s-o simtă şi cine nu intră pe uşa din faţă.
    if (data.document_type === 'test_drive') {
      if (!data.test_drive_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['test_drive_id'],
          message:
            'Alege programarea de test drive — acordul se tipărește din ea, nu din client și mașină separat.',
        });
      }
      if (!data.test_drive_date) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['test_drive_date'],
          message: 'Data și ora test drive sunt obligatorii',
        });
      }
    }
  });

export type DocumentFormData = z.infer<typeof documentFormSchema>;

/** Financial-section visibility (price entry) — NOT "counts as a sale contract". */
export function isFinancialDocument(type: string | undefined): boolean {
  return !!type && isFinancialDocType(type);
}

export function isTestDriveDocument(type: string | undefined): boolean {
  return type === 'test_drive';
}

/** Tab order required for "Continuă" / "Înapoi" navigation. */
export const TAB_ORDER: TabValue[] = STEPS.map((s) => s.value);

/**
 * Which step owns each field. Typed as `Record<keyof DocumentFormData, …>` on
 * purpose: TypeScript then refuses to compile a new schema field that nobody
 * assigned to a step, so error routing can't silently go stale.
 */
export const TAB_BY_FIELD: Record<keyof DocumentFormData, TabValue> = {
  document_type: 'tip',
  sale_id: 'parti',
  test_drive_id: 'parti',
  customer_id: 'parti',
  car_id: 'parti',
  assigned_agent_id: 'parti',
  list_price: 'date',
  sale_price: 'date',
  down_payment: 'date',
  discount: 'date',
  payment_method: 'date',
  signed_date: 'date',
  lei_rate_mode: 'date',
  lei_manual_rate: 'date',
  test_drive_date: 'date',
  test_drive_route: 'date',
  test_drive_duration: 'date',
  test_drive_km_start: 'date',
  test_drive_km_end: 'date',
  generate_anexa_spec: 'date',
  generate_gdpr: 'date',
  generate_pvr: 'date',
};

export const fieldsForTab = (tab: TabValue): (keyof DocumentFormData)[] =>
  (Object.keys(TAB_BY_FIELD) as (keyof DocumentFormData)[]).filter(
    (field) => TAB_BY_FIELD[field] === tab
  );

/**
 * Step holding the first validation error, so a failed submit can jump there
 * instead of doing nothing visible — the wizard's submit lives on the last step,
 * and an error on „Părți" left the button looking inert (2026-07-25). Same shape
 * as the deal / car / service forms.
 */
export const getTabWithFirstError = (errors: Record<string, unknown>): TabValue | null => {
  const errored = Object.keys(errors);
  for (const tab of TAB_ORDER) {
    if (fieldsForTab(tab).some((field) => errored.includes(field))) return tab;
  }
  return null;
};

export function nextTab(current: TabValue): TabValue | null {
  const idx = TAB_ORDER.indexOf(current);
  return idx < TAB_ORDER.length - 1 ? TAB_ORDER[idx + 1] : null;
}

export function prevTab(current: TabValue): TabValue | null {
  const idx = TAB_ORDER.indexOf(current);
  return idx > 0 ? TAB_ORDER[idx - 1] : null;
}
