import { z } from 'zod';

// ─── Zod Schema ──────────────────────────────────────────────────────────────

export const carFormSchema = z
  .object({
    // Tab 1 - Basic Info
    vin: z
      .string()
      .length(17, 'VIN trebuie să aibă exact 17 caractere')
      .regex(/^[A-HJ-NPR-Z0-9]+$/i, 'VIN conține caractere invalide'),
    stock_number: z.string().min(1, 'Numărul de stoc este obligatoriu'),
    make: z.string().min(1, 'Marca este obligatorie'),
    model: z.string().min(1, 'Modelul este obligatoriu'),
    year: z.coerce
      .number()
      .min(1900, 'Anul minim este 1900')
      .max(new Date().getFullYear() + 2, 'Anul este invalid'),
    vehicle_condition: z.enum(['new', 'used']),
    status: z.string().default('available'),
    trim: z.string().optional(),

    // Tab 2 - Technical specs
    body_type: z.string().optional(),
    engine: z.string().optional(),
    horsepower: z.coerce.number().optional().nullable(),
    transmission: z.string().optional(),
    drivetrain: z.string().optional(),
    fuel_type: z.string().optional(),
    fuel_economy: z.string().optional(),
    battery: z.string().optional(),
    mileage: z.coerce.number().optional().nullable(),
    engine_serial: z.string().optional(),
    engine_capacity_cc: z.coerce.number().optional().nullable(),
    // Masa maximă autorizată (rubrica F.1 din talon). NU e `net_weight_kg`,
    // care e masa PROPRIE, cerută de Intrastat/e-Transport.
    masa_maxima_kg: z.coerce.number().optional().nullable(),
    emission_standard: z.string().optional(),
    co2_emissions: z.coerce.number().optional().nullable(),
    doors: z.coerce.number().optional().nullable(),
    generation: z.string().optional(),
    first_registration_date: z.string().optional().nullable(),
    right_hand_drive: z.boolean().default(false),
    color_type: z.string().optional(),

    // Tab 3 - Pricing (all values in RON)
    // price_ron is the legal RON display price — required. The input still
    // renders empty until typed (INV money-input convention): the empty/null
    // form state coerces to 0 / NaN and fails validation with the RO message.
    price_ron: z.coerce
      .number({ invalid_type_error: 'Prețul în RON este obligatoriu' })
      .min(1, 'Prețul în RON este obligatoriu')
      .max(99999999, 'Maximum 100,000,000 RON'),
    cost_transport: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_reconditioning: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_detailing: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_tires: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_maintenance: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_other: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_buyer_commission: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_ad_platform: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_tv: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_rar: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_temp_plates: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_rca: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_warranty: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_sale_commission: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_other_2: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_other_3: z.coerce.number().max(10000000, 'Valoare prea mare').default(0),
    cost_other_label: z.string().optional().nullable(),
    cost_other_2_label: z.string().optional().nullable(),
    cost_other_3_label: z.string().optional().nullable(),
    total_cost: z.coerce.number().optional().nullable(),
    // Prețul de VÂNZARE, în euro — obligatoriu, ca și cel de achiziție.
    //
    // Era opțional de la migrația `make_list_price_optional` (9 feb 2026), care
    // n-a notat de ce. Măsurat: 16 din 101 mașini n-aveau preț de vânzare, iar
    // pe ecran lipsa arăta „—" — exact ca un preț de zero. O mașină fără preț
    // de vânzare nu poate intra în niciun calcul de câștig, deci dispărea tăcut
    // din rapoarte.
    //
    // Cele 16 vechi rămân cum sunt (constrângerea din bază e legată de
    // `created_at`). Formularul o cere însă mereu: dacă omul e deja pe fila de
    // prețuri, un câmp în plus e ieftin și fișa iese întreagă.
    list_price: z.coerce
      .number({ invalid_type_error: 'Prețul de vânzare este obligatoriu' })
      .min(1, 'Prețul de vânzare este obligatoriu')
      .max(10000000, 'Maximum 10,000,000'),
    msrp: z.coerce.number().max(10000000, 'Maximum 10,000,000').optional().nullable(),
    vat_deductible: z.boolean().default(false),
    negotiable: z.boolean().default(false),
    leasing_takeover: z.boolean().default(false),
    tva_la_marja: z.boolean().default(false),

    // Purchaser info
    purchaser: z.string().optional(),

    // Authenticity certificate
    certificat_autenticitate_seria: z.string().optional(),
    certificat_autenticitate_numar: z.string().optional(),

    // Inspection
    inspection_passed: z.boolean().default(false),
    inspection_date: z.string().optional().nullable(),
    inspection_notes: z.string().optional(),

    // Accident details
    accident_details: z.string().optional(),
    flood_damaged: z.boolean().default(false),
    frame_damage: z.boolean().default(false),

    // Financing
    financing_available: z.boolean().default(false),

    // Market intelligence
    market_value_estimated: z.coerce
      .number()
      .max(10000000, 'Valoare prea mare')
      .optional()
      .nullable(),

    // Featured / promoted
    featured: z.boolean().default(false),
    featured_until: z.string().optional().nullable(),

    // ITP / RCA
    itp_expiry_date: z.string().optional().nullable(),
    itp_certificate_number: z.string().optional(),
    rca_expiry_date: z.string().optional().nullable(),
    rca_insurer: z.string().optional(),
    rca_policy_number: z.string().optional(),

    // Notes / Observații
    notes: z.string().optional(),

    // Tab 4 - Additional details
    color_exterior: z.string().optional(),
    color_interior: z.string().optional(),
    country_of_origin: z.string().optional(),
    supplier: z.string().optional(),
    invoice_number: z.string().optional(),
    // Data de pe factura de ACHIZIȚIE — ziua în care mașina a intrat în curte.
    // Obligatorie: din ea se socotește vechimea în stoc, iar o mașină fără ea
    // dispare din jumătate din rapoarte fără să spună nimic.
    //
    // Tipul rămâne larg (`string | null | undefined`) ANUME. Golul vine în trei
    // forme — `null` de la `DatePicker`, `''` de la un câmp șters, `undefined`
    // de la o cheie lipsă — iar dacă schema ar refuza vreuna la nivel de TIP,
    // Zod ar răspunde cu „Required", în engleză, peste mesajul nostru. Așa,
    // toate trei ajung la `refine` și primesc același mesaj românesc.
    invoice_date: z
      .string()
      .nullable()
      .optional()
      .refine((v) => !!v && v.length > 0, {
        message: 'Data facturii de achiziție este obligatorie',
      }),
    location_spot: z.string().optional(),

    // Intrastat fields
    nc8_code: z.string().optional(),
    net_weight_kg: z.coerce.number().optional().nullable(),
    transport_mode: z.string().optional(),
    delivery_conditions: z.string().optional(),
    transaction_nature: z.string().optional(),
    registered_in_romania: z.boolean().default(false),
    civ_series: z.string().optional(),
    registration_number: z.string().optional(),
    num_keys: z.coerce.number().default(2),
    seats: z.coerce.number().optional().nullable(),
    fabrication_date: z.string().optional(),
    first_owner: z.boolean().default(false),
    no_accident: z.boolean().default(false),
    service_book: z.boolean().default(false),
    vintage_car: z.boolean().default(false),
    tuning: z.boolean().default(false),
    warranty_date: z.string().optional().nullable(),
    warranty_km: z.coerce.number().optional().nullable(),
    features: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.cost_other && data.cost_other > 0 && !data.cost_other_label?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Introdu un nume pentru costul suplimentar',
        path: ['cost_other_label'],
      });
    }
    if (data.cost_other_2 && data.cost_other_2 > 0 && !data.cost_other_2_label?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Introdu un nume pentru costul suplimentar',
        path: ['cost_other_2_label'],
      });
    }
    if (data.cost_other_3 && data.cost_other_3 > 0 && !data.cost_other_3_label?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Introdu un nume pentru costul suplimentar',
        path: ['cost_other_3_label'],
      });
    }
  });

export type CarFormValues = z.infer<typeof carFormSchema>;

// ─── Constants ───────────────────────────────────────────────────────────────

export const CONDITIONS = [
  { value: 'new', label: 'Nou' },
  { value: 'used', label: 'Second-hand' },
];

export const STATUSES = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'in_compliance', label: 'Conformizare' },
  { value: 'sold_pending', label: 'Vânzare în curs' },
  { value: 'sold', label: 'Vândut' },
];

export const BODY_TYPES = [
  'Sedan',
  'SUV',
  'Hatchback',
  'Coupe',
  'Cabrio',
  'Break',
  'Monovolum',
  'Pickup',
];

export const TRANSMISSIONS = [
  { value: 'manual', label: 'Manuală' },
  { value: 'automatic', label: 'Automată' },
];

export const DRIVETRAINS = [
  { value: 'fwd', label: 'Tracțiune față (FWD)' },
  { value: 'rwd', label: 'Tracțiune spate (RWD)' },
  { value: 'awd', label: 'Integral (AWD/4WD)' },
];

export const FUEL_TYPES = ['Benzină', 'Diesel', 'Hybrid', 'Electric', 'Plug-in Hybrid', 'GPL'];

export const DOORS = ['2', '3', '4', '5'];

export const COLOR_TYPES = [
  { value: 'metallic', label: 'Metallic' },
  { value: 'pearl', label: 'Perlat' },
  { value: 'matt', label: 'Mat' },
  { value: 'solid', label: 'Uni/Solid' },
];

export const TABS = ['general', 'tehnic', 'detalii', 'pret', 'echipament', 'imagini'] as const;
export type TabValue = (typeof TABS)[number];

// INV-37 / CARS-F1: STEPS hold only `value` + `label`. FormStepper renders the
// label only; any `sublabel` field is dead data that drifts over time.
export const STEPS: { value: TabValue; label: string }[] = [
  { value: 'general', label: 'Bază' },
  { value: 'tehnic', label: 'Tehnic' },
  { value: 'detalii', label: 'Detalii' },
  { value: 'pret', label: 'Prețuri' },
  { value: 'echipament', label: 'Dotări și acte' },
  { value: 'imagini', label: 'Imagini' },
];

// Map form fields to their respective tabs for error navigation
export const TAB_FIELDS: Record<string, string[]> = {
  general: ['vin', 'stock_number', 'make', 'model', 'year', 'vehicle_condition', 'status', 'trim'],
  tehnic: [
    'body_type',
    'engine',
    'horsepower',
    'transmission',
    'drivetrain',
    'fuel_type',
    'fuel_economy',
    'mileage',
    'engine_serial',
    'engine_capacity_cc',
    'emission_standard',
    'co2_emissions',
    'doors',
    'generation',
    'first_registration_date',
    'right_hand_drive',
    'color_type',
  ],
  pret: [
    'price_ron',
    'cost_transport',
    'cost_reconditioning',
    'cost_detailing',
    'cost_tires',
    'cost_maintenance',
    'cost_other',
    'cost_other_label',
    'cost_buyer_commission',
    'cost_ad_platform',
    'cost_tv',
    'cost_rar',
    'cost_temp_plates',
    'cost_rca',
    'cost_warranty',
    'cost_sale_commission',
    'cost_other_2',
    'cost_other_2_label',
    'cost_other_3',
    'cost_other_3_label',
    'list_price',
    'msrp',
    'vat_deductible',
    'negotiable',
    'leasing_takeover',
    'tva_la_marja',
    'financing_available',
    'market_value_estimated',
    'featured',
    'featured_until',
  ],
  detalii: [
    'color_exterior',
    'color_interior',
    'country_of_origin',
    'supplier',
    'purchaser',
    'invoice_number',
    'invoice_date',
    'location_spot',
    'registered_in_romania',
    'civ_series',
    'registration_number',
    'certificat_autenticitate_seria',
    'certificat_autenticitate_numar',
    'num_keys',
    'seats',
    'fabrication_date',
    'first_owner',
    'no_accident',
    'accident_details',
    'flood_damaged',
    'frame_damage',
    'service_book',
    'vintage_car',
    'tuning',
    'inspection_passed',
    'inspection_date',
    'inspection_notes',
    'warranty_date',
    'warranty_km',
    'itp_expiry_date',
    'itp_certificate_number',
    'rca_expiry_date',
    'rca_insurer',
    'rca_policy_number',
  ],
  echipament: ['features'],
  imagini: [],
};

/** Helper to find which tab has the first error (for navigation on submit) */
export const getTabWithFirstError = (errors: Record<string, unknown>): TabValue | null => {
  const errorFields = Object.keys(errors);
  for (const tab of TABS) {
    if (TAB_FIELDS[tab]?.some((field) => errorFields.includes(field))) {
      return tab;
    }
  }
  return null;
};
