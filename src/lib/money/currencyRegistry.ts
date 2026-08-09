/**
 * REGISTRUL DE MONEDĂ — ce unitate are fiecare coloană de bani din bază.
 *
 * ## De ce există fișierul ăsta
 *
 * Baza de date nu spune nicăieri în ce monedă e o sumă. Măsurat pe 2026-07-27:
 * din 62 de coloane numerice de bani, UNA SINGURĂ (`contracts.lei_manual_rate`)
 * își numea moneda într-un comentariu. Restul erau `numeric`, gol. „Preț" nu are
 * unitate; 15.500 nu are unitate. Așa că fiecare raport, fiecare formulă și
 * fiecare recenzent a trebuit să GHICEASCĂ — iar ghicitul a produs scăderi de
 * lei din euro, fără ca `tsc`, testele sau ochiul liber să poată semnala ceva.
 *
 * Dovada cea mai clară e că ambiguitatea trăiește în ACELAȘI formular. În
 * `PricingTab`, omul completează unul sub altul:
 *
 *   Preț Achiziție (RON)  →  cars.price_ron
 *   Preț Vânzare (EUR)    →  cars.list_price
 *   Valoare la Schimb (RON)
 *
 * iar `cars.total_cost` (coloană GENERATED) e `price_ron + toate cost_*`, deci
 * integral LEI. `list_price − total_cost` arată ca o marjă și e o scădere între
 * două unități diferite.
 *
 * ## Ce garantează registrul
 *
 * Un singur loc care declară unitatea, și un test care refuză să treacă dacă
 * apare o coloană de bani nedeclarată (`__tests__/currencyRegistry.test.ts`).
 * O coloană nouă nu mai poate intra tăcut cu unitatea neștiută.
 *
 * ## Moneda canonică de calcul: RON
 *
 * Orice agregare — marjă, venit, valoare de stoc — se face în LEI, pentru că:
 *  1. toate costurile se introduc în lei (formularul o scrie pe ecran);
 *  2. facturile sunt în lei — e-Factura ANAF cere lei pentru intern;
 *  3. pragurile legale sunt în lei (Legea 70/2015, e-Transport);
 *  4. doar prețul de vânzare și MSRP sunt în euro.
 *
 * Euro se convertește în lei ÎNAINTE de orice adunare sau scădere, cu un curs
 * dat explicit. Vezi `convertMoney` din `./index`.
 */

export type Currency = 'RON' | 'EUR';

/**
 * `'depinde'` = rândul își poartă propria monedă într-o coloană alăturată.
 * Singurul model corect din bază, și singurul modul care l-a aplicat de la
 * început: `service_orders.currency` + `service_orders.exchange_rate`.
 */
export type CurrencyDeclaration = Currency | { readonly perRow: string };

interface ColumnDeclaration {
  readonly currency: CurrencyDeclaration;
  /** De unde ȘTIM. Eticheta din formular bate orice presupunere. */
  readonly evidence: string;
}

export const MONEY_COLUMNS: Readonly<Record<string, Readonly<Record<string, ColumnDeclaration>>>> =
  {
    cars: {
      price_ron: { currency: 'RON', evidence: 'PricingTab: „Preț Achiziție (RON) *"' },
      cost_transport: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_detailing: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_tires: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_maintenance: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_reconditioning: {
        currency: 'RON',
        evidence: 'însumat în total_cost alături de price_ron',
      },
      cost_other: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_other_2: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_other_3: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_buyer_commission: {
        currency: 'RON',
        evidence: 'însumat în total_cost alături de price_ron',
      },
      cost_ad_platform: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_tv: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_rar: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_temp_plates: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_rca: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_warranty: { currency: 'RON', evidence: 'însumat în total_cost alături de price_ron' },
      cost_sale_commission: {
        currency: 'RON',
        evidence: 'însumat în total_cost alături de price_ron',
      },
      total_cost: {
        currency: 'RON',
        evidence: 'GENERATED ALWAYS = price_ron + toate cost_* — verificat în pg_attrdef',
      },
      list_price: { currency: 'EUR', evidence: 'PricingTab: „Preț Vânzare (EUR)"' },
      msrp: { currency: 'EUR', evidence: 'PricingTab: „MSRP (EUR)"' },
      trade_in_value: { currency: 'RON', evidence: 'PricingTab: „Valoare la Schimb (RON)"' },
      market_value_estimated: {
        currency: 'RON',
        evidence: 'PricingTab: „Valoare Estimată Piață (RON)"',
      },
    },

    car_price_history: {
      old_price: { currency: 'EUR', evidence: 'istoricul lui cars.list_price' },
      new_price: { currency: 'EUR', evidence: 'istoricul lui cars.list_price' },
    },

    contracts: {
      sale_price: { currency: 'EUR', evidence: 'tipărit prin formatContractPriceEUR pe documente' },
      list_price_at_signing: {
        currency: 'EUR',
        evidence: 'poza lui cars.list_price (EUR) — comentariu pe coloană',
      },
      discount: { currency: 'EUR', evidence: 'list_price_at_signing − sale_price, ambele EUR' },
      cost_at_signing: {
        currency: 'RON',
        evidence: 'poza lui cars.total_cost (RON) — comentariu pe coloană',
      },
      down_payment: { currency: 'EUR', evidence: 'avans din sale_price, pe același contract' },
      // `lei_manual_rate` și `lei_rate_used` NU intră aici: sunt cursuri
      // (lei-pentru-un-euro), nu sume. Le declarasem greșit ca bani în lei, iar
      // testul registrului a prins-o.
    },

    sales: {
      sale_price: { currency: 'EUR', evidence: 'SaleFormPage îl trimite în contract ca EUR' },
      discount_amount: { currency: 'EUR', evidence: 'aceeași unitate cu sale_price' },
      list_price: { currency: 'EUR', evidence: 'copie a cars.list_price, care e în euro' },
      remaining_amount: { currency: 'EUR', evidence: 'sale_price − total_paid' },
      total_paid: { currency: 'EUR', evidence: 'rulaj din sale_payments.amount' },
      trade_in_value: { currency: 'EUR', evidence: 'scăzut din sale_price' },
      monthly_rate: { currency: 'EUR', evidence: 'rată din sale_price' },
    },

    sale_payments: {
      amount: { currency: 'EUR', evidence: 'se rulează în sales.total_paid' },
    },

    car_reservations: {
      /**
       * LEI, nu euro — și e o corectură, nu o declarație nouă.
       *
       * Intrarea de dinainte spunea „EUR", cu justificarea „avans din prețul de
       * vânzare (EUR)". Aia e o deducție, nu o dovadă: prețul e într-adevăr în
       * euro, dar avansul se cere în lei — scrie „Sumă avans (RON)" pe toate
       * trei formularele care îl introduc.
       *
       * Stabilit pe date, nu prin citirea codului (codul se contrazicea):
       * cele trei rezervări cu avans, puse lângă prețul mașinii lor, dau
       * 67 %, 6,5 % și **117 %** dacă avansul ar fi euro. Un avans de 117 % din
       * preț nu există — nimeni nu lasă garanție mai mult decât face mașina.
       * Citite ca lei ies 13 %, 1,2 % și 22 %, adică avansuri obișnuite.
       *
       * Declarația greșită a contaminat cinci ecrane, plus un formatter local
       * din `ReservationViewDialog` „reparat" ca să se potrivească registrului.
       * Un avans de 3.555 lei se afișa ca 18.600.
       */
      deposit_amount: {
        currency: 'RON',
        evidence: 'ReserveCarDialog + ReservationEditDialog + CarReserveDialog: „Sumă avans (RON)"',
      },
    },

    customers: {
      // Numele e în română, deci a scăpat tiparului englezesc al gărzii — exact
      // felul de coloană pentru care există registrul.
      buget: { currency: 'RON', evidence: 'VehicleInterestSection: „Buget (RON)"' },
    },

    sales_pipeline: {
      expected_price: { currency: 'EUR', evidence: 'preț de vânzare așteptat, aceeași unitate' },
    },

    // Facturile își poartă moneda pe rând, ca `service_orders` — declarasem
    // greșit „RON fix" în prima versiune a registrului. Implicitul coloanei e
    // 'RON' și toate facturile existente sunt RON, dar schema permite altceva,
    // iar `exchange_rate_used` păstrează cursul folosit la conversia din euro.
    invoices: {
      total_without_vat: { currency: { perRow: 'currency' }, evidence: 'invoices.currency' },
      vat_total: { currency: { perRow: 'currency' }, evidence: 'invoices.currency' },
      total_with_vat: { currency: { perRow: 'currency' }, evidence: 'invoices.currency' },
    },
    received_invoices: {
      total_without_vat: { currency: 'RON', evidence: 'e-Factura ANAF — facturi primite, în lei' },
      vat_total: { currency: 'RON', evidence: 'e-Factura ANAF — facturi primite, în lei' },
      total_with_vat: { currency: 'RON', evidence: 'e-Factura ANAF — facturi primite, în lei' },
    },
    invoice_lines: {
      unit_price: { currency: { perRow: 'currency' }, evidence: 'moneda facturii părinte' },
      line_total: { currency: { perRow: 'currency' }, evidence: 'moneda facturii părinte' },
      discount_amount: { currency: { perRow: 'currency' }, evidence: 'moneda facturii părinte' },
      vat_amount: { currency: { perRow: 'currency' }, evidence: 'moneda facturii părinte' },
    },

    service_orders: {
      labor_total: { currency: { perRow: 'currency' }, evidence: 'service_orders.currency' },
      parts_total: { currency: { perRow: 'currency' }, evidence: 'service_orders.currency' },
      total_amount: { currency: { perRow: 'currency' }, evidence: 'service_orders.currency' },
    },
    service_items: {
      unit_price: { currency: { perRow: 'currency' }, evidence: 'moneda comenzii de service' },
      total_price: { currency: { perRow: 'currency' }, evidence: 'moneda comenzii de service' },
    },
    service_parts: {
      unit_price: { currency: { perRow: 'currency' }, evidence: 'moneda comenzii de service' },
      total_price: { currency: { perRow: 'currency' }, evidence: 'moneda comenzii de service' },
    },

    intrastat_reports: {
      total_value: { currency: 'RON', evidence: 'raportare statistică internă' },
    },
    agent_targets: {
      target_value: {
        currency: 'EUR',
        evidence: 'țintă de vânzări, comparată cu sales.sale_price',
      },
    },
    subscription_plans: {
      price_ron: { currency: 'RON', evidence: 'numele coloanei' },
      price_eur: { currency: 'EUR', evidence: 'numele coloanei' },
    },
  } as const;

/**
 * Moneda unei coloane, sau `null` dacă rândul o poartă singur.
 * Aruncă dacă cineva întreabă de o coloană nedeclarată — o coloană de bani
 * necunoscută e exact situația care a produs bug-urile.
 */
export function columnCurrency(table: string, column: string): Currency | null {
  const declaration = MONEY_COLUMNS[table]?.[column];
  if (!declaration) {
    throw new Error(
      `Coloana „${table}.${column}" nu e declarată în MONEY_COLUMNS. ` +
        'Adaug-o în src/lib/money/currencyRegistry.ts cu dovada unității ei.'
    );
  }
  return typeof declaration.currency === 'string' ? declaration.currency : null;
}
