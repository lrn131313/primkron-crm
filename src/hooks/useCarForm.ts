import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { mergeFeatures, parseFeatures } from '@/constants/carEquipment';
import { useAuth } from '@/hooks/useAuth';
import { useCarNotes } from '@/hooks/useCarNotes';
import type { Car } from '@/hooks/useCars';
import { useGenerateStockNumber } from '@/hooks/useDocumentSeries';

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
    mileage: z.coerce.number().optional().nullable(),
    engine_serial: z.string().optional(),
    engine_capacity_cc: z.coerce.number().optional().nullable(),
    emission_standard: z.string().optional(),
    co2_emissions: z.coerce.number().optional().nullable(),
    doors: z.coerce.number().optional().nullable(),
    generation: z.string().optional(),
    first_registration_date: z.string().optional().nullable(),
    right_hand_drive: z.boolean().default(false),
    color_type: z.string().optional(),

    // Tab 3 - Pricing (max ~10 million EUR / ~100 million RON due to DB precision 10, scale 2)
    price_eur: z.coerce.number().max(10000000, 'Maximum 10,000,000 EUR').optional().nullable(),
    exchange_rate: z.coerce
      .number()
      .max(99, 'Cursul valutar nu poate fi mai mare de 99')
      .optional()
      .nullable(),
    price_ron: z.coerce.number().max(99999999, 'Maximum 100,000,000 RON').optional().nullable(),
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
    list_price: z.coerce
      .number({
        invalid_type_error: 'Introdu un preț valid',
      })
      .max(10000000, 'Maximum 10,000,000')
      .optional()
      .nullable(),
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
    trade_in_value: z.coerce.number().max(10000000, 'Valoare prea mare').optional().nullable(),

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
    invoice_date: z.string().optional().nullable(),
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

export const TABS = ['basic', 'technical', 'details', 'pricing', 'equipment', 'images'] as const;
export type TabValue = (typeof TABS)[number];

export const STEPS: { value: TabValue; label: string; sublabel: string }[] = [
  { value: 'basic', label: 'Bază', sublabel: '' },
  { value: 'technical', label: 'Tehnic', sublabel: '' },
  { value: 'details', label: 'Detalii', sublabel: '' },
  { value: 'pricing', label: 'Prețuri', sublabel: '& Costuri' },
  { value: 'equipment', label: 'Dotări', sublabel: '' },
  { value: 'images', label: 'Imagini', sublabel: '' },
];

// Map form fields to their respective tabs for error navigation
export const TAB_FIELDS: Record<string, string[]> = {
  basic: ['vin', 'stock_number', 'make', 'model', 'year', 'vehicle_condition', 'status', 'trim'],
  technical: [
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
  pricing: [
    'price_eur',
    'exchange_rate',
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
    'trade_in_value',
    'market_value_estimated',
    'featured',
    'featured_until',
  ],
  details: [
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
  equipment: ['features'],
  images: [],
};

// Helper to find which tab has the first error
export const getTabWithFirstError = (errors: Record<string, unknown>): TabValue | null => {
  const errorFields = Object.keys(errors);
  for (const tab of TABS) {
    if (TAB_FIELDS[tab]?.some((field) => errorFields.includes(field))) {
      return tab;
    }
  }
  return null;
};

// ─── Default Values ──────────────────────────────────────────────────────────

const EMPTY_FORM_VALUES: CarFormValues = {
  vin: '',
  stock_number: '',
  make: '',
  model: '',
  year: new Date().getFullYear(),
  vehicle_condition: 'used',
  status: 'available',
  trim: '',
  body_type: '',
  engine: '',
  horsepower: null,
  transmission: '',
  drivetrain: '',
  fuel_type: '',
  fuel_economy: '',
  mileage: null,
  engine_serial: '',
  engine_capacity_cc: null,
  emission_standard: '',
  co2_emissions: null,
  doors: null,
  generation: '',
  first_registration_date: null,
  right_hand_drive: false,
  color_type: '',
  price_eur: null,
  exchange_rate: 5.0,
  price_ron: null,
  cost_transport: 0,
  cost_reconditioning: 0,
  cost_detailing: 0,
  cost_tires: 0,
  cost_maintenance: 0,
  cost_other: 0,
  cost_buyer_commission: 0,
  cost_ad_platform: 0,
  cost_tv: 0,
  cost_rar: 0,
  cost_temp_plates: 0,
  cost_rca: 0,
  cost_warranty: 0,
  cost_sale_commission: 0,
  cost_other_2: 0,
  cost_other_3: 0,
  cost_other_label: null,
  cost_other_2_label: null,
  cost_other_3_label: null,
  total_cost: null,
  list_price: undefined,
  msrp: null,
  vat_deductible: false,
  negotiable: false,
  leasing_takeover: false,
  tva_la_marja: false,
  color_exterior: '',
  color_interior: '',
  country_of_origin: '',
  supplier: '',
  invoice_number: '',
  invoice_date: null,
  location_spot: '',
  nc8_code: '',
  net_weight_kg: null,
  transport_mode: '',
  delivery_conditions: '',
  transaction_nature: '',
  registered_in_romania: false,
  civ_series: '',
  registration_number: '',
  num_keys: 2,
  seats: null,
  fabrication_date: '',
  purchaser: '',
  certificat_autenticitate_seria: '',
  certificat_autenticitate_numar: '',
  inspection_passed: false,
  inspection_date: null,
  inspection_notes: '',
  accident_details: '',
  flood_damaged: false,
  frame_damage: false,
  financing_available: false,
  trade_in_value: null,
  market_value_estimated: null,
  featured: false,
  featured_until: null,
  itp_expiry_date: null,
  itp_certificate_number: '',
  rca_expiry_date: null,
  rca_insurer: '',
  rca_policy_number: '',
  notes: '',
  first_owner: false,
  no_accident: false,
  service_book: false,
  vintage_car: false,
  tuning: false,
  warranty_date: null,
  warranty_km: null,
  features: '',
};

// ─── Hook ────────────────────────────────────────────────────────────────────

interface UseCarFormParams {
  car: Car | null;
  onSubmit: (data: any) => Promise<string | null>;
  onClose: () => void;
  defaultTab?: string;
  isEditMode?: boolean;
  onTabChangeExternal?: (tab: string) => void;
}

export function useCarForm({
  car,
  onSubmit,
  onClose,
  defaultTab,
  isEditMode,
  onTabChangeExternal,
}: UseCarFormParams) {
  const { profile } = useAuth();

  // ── Tab state ──
  const getInitialTab = (): TabValue => {
    if (!defaultTab || !(TABS as readonly string[]).includes(defaultTab)) return 'basic';
    if (isEditMode || car) return defaultTab as TabValue;
    return 'basic';
  };
  const [activeTab, setActiveTab] = useState<TabValue>(getInitialTab());

  // Sync URL tab on mount
  useEffect(() => {
    if (!defaultTab) {
      onTabChangeExternal?.(activeTab);
    } else if (!isEditMode && !car && defaultTab !== 'basic' && activeTab === 'basic') {
      onTabChangeExternal?.('basic');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Cost / Equipment state ──
  const [costCurrency, setCostCurrency] = useState<'RON' | 'EUR'>('RON');
  const [visibleOtherCosts, setVisibleOtherCosts] = useState(0);
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>([]);
  const [customFeaturesText, setCustomFeaturesText] = useState('');

  // ── Close confirmation ──
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // ── Notes state (used in edit mode) ──
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // ── Stock number generation ──
  const generateStock = useGenerateStockNumber();

  // ── Car notes (only meaningful in edit mode) ──
  const {
    notes: carNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useCarNotes(car?.id || null);

  // ── Form ──
  const form = useForm<CarFormValues>({
    resolver: zodResolver(carFormSchema),
    defaultValues: { ...EMPTY_FORM_VALUES },
  });

  // ── Populate form when car changes (EDIT) ──
  useEffect(() => {
    if (car) {
      // Parse existing features into equipment checkboxes + custom text
      const parsed = car.features?.length
        ? parseFeatures(car.features)
        : { selectedEquipment: [], customFeatures: [] };
      setSelectedEquipment(parsed.selectedEquipment);
      setCustomFeaturesText(parsed.customFeatures.join(', '));

      form.reset({
        vin: car.vin || '',
        stock_number: car.stock_number || '',
        make: car.make || '',
        model: car.model || '',
        year: car.year || new Date().getFullYear(),
        vehicle_condition: (car.vehicle_condition as 'new' | 'used') || 'used',
        status: car.status || 'available',
        trim: car.trim || '',
        body_type: car.body_type || '',
        engine: car.engine || '',
        horsepower: car.horsepower ?? null,
        transmission: car.transmission || '',
        drivetrain: car.drivetrain || '',
        fuel_type: car.fuel_type || '',
        fuel_economy: car.fuel_economy || '',
        mileage: car.mileage ?? null,
        engine_serial: car.engine_serial || '',
        engine_capacity_cc: car.engine_capacity_cc ?? null,
        emission_standard: car.emission_standard || '',
        co2_emissions: car.co2_emissions ?? null,
        doors: car.doors ?? null,
        generation: car.generation || '',
        first_registration_date: car.first_registration_date || null,
        right_hand_drive: car.right_hand_drive || false,
        color_type: car.color_type || '',
        price_eur: car.price_eur ?? null,
        exchange_rate: car.exchange_rate ?? 5.0,
        price_ron: car.price_ron ?? null,
        cost_transport: car.cost_transport || undefined,
        cost_reconditioning: car.cost_reconditioning || undefined,
        cost_detailing: car.cost_detailing || undefined,
        cost_tires: car.cost_tires || undefined,
        cost_maintenance: car.cost_maintenance || undefined,
        cost_other: car.cost_other || undefined,
        cost_buyer_commission: car.cost_buyer_commission || undefined,
        cost_ad_platform: car.cost_ad_platform || undefined,
        cost_tv: car.cost_tv || undefined,
        cost_rar: car.cost_rar || undefined,
        cost_temp_plates: car.cost_temp_plates || undefined,
        cost_rca: car.cost_rca || undefined,
        cost_warranty: car.cost_warranty || undefined,
        cost_sale_commission: car.cost_sale_commission || undefined,
        cost_other_2: car.cost_other_2 || undefined,
        cost_other_3: car.cost_other_3 || undefined,
        cost_other_label: car.cost_other_label || null,
        cost_other_2_label: car.cost_other_2_label || null,
        cost_other_3_label: car.cost_other_3_label || null,
        total_cost: car.total_cost ?? null,
        list_price: car.list_price || undefined,
        msrp: car.msrp ?? null,
        vat_deductible: car.vat_deductible || false,
        negotiable: car.negotiable || false,
        leasing_takeover: car.leasing_takeover || false,
        tva_la_marja: car.tva_la_marja || false,
        color_exterior: car.color_exterior || '',
        color_interior: car.color_interior || '',
        country_of_origin: car.country_of_origin || '',
        supplier: car.supplier || '',
        invoice_number: car.invoice_number || '',
        invoice_date: car.invoice_date || null,
        location_spot: car.location_spot || '',
        nc8_code: (car as any).nc8_code || '',
        net_weight_kg: (car as any).net_weight_kg ?? null,
        transport_mode: (car as any).transport_mode || '',
        delivery_conditions: (car as any).delivery_conditions || '',
        transaction_nature: (car as any).transaction_nature || '',
        registered_in_romania: car.registered_in_romania || false,
        civ_series: car.civ_series || '',
        registration_number: car.registration_number || '',
        num_keys: car.num_keys ?? 2,
        seats: car.seats ?? null,
        fabrication_date: car.fabrication_date || '',
        purchaser: car.purchaser || '',
        certificat_autenticitate_seria: car.certificat_autenticitate_seria || '',
        certificat_autenticitate_numar: car.certificat_autenticitate_numar || '',
        inspection_passed: car.inspection_passed || false,
        inspection_date: car.inspection_date || null,
        inspection_notes: car.inspection_notes || '',
        accident_details: car.accident_details || '',
        flood_damaged: car.flood_damaged || false,
        frame_damage: car.frame_damage || false,
        financing_available: car.financing_available || false,
        trade_in_value: car.trade_in_value ?? null,
        market_value_estimated: car.market_value_estimated ?? null,
        featured: car.featured || false,
        featured_until: car.featured_until || null,
        itp_expiry_date: car.itp_expiry_date || null,
        itp_certificate_number: car.itp_certificate_number || '',
        rca_expiry_date: car.rca_expiry_date || null,
        rca_insurer: car.rca_insurer || '',
        rca_policy_number: car.rca_policy_number || '',
        notes: car.notes || '',
        first_owner: car.first_owner || false,
        no_accident: car.no_accident || false,
        service_book: car.service_book || false,
        vintage_car: car.vintage_car || false,
        tuning: car.tuning || false,
        warranty_date: car.warranty_date || null,
        warranty_km: car.warranty_km ?? null,
        features: '',
      });

      const otherCount =
        car.cost_other_3 && car.cost_other_3 > 0
          ? 3
          : car.cost_other_2 && car.cost_other_2 > 0
            ? 2
            : car.cost_other && car.cost_other > 0
              ? 1
              : 0;
      setVisibleOtherCosts(otherCount);
    } else {
      // In edit mode, customer is null while loading — don't reset to empty
      if (isEditMode) return;
      form.reset({ ...EMPTY_FORM_VALUES });
      setSelectedEquipment([]);
      setCustomFeaturesText('');
      setVisibleOtherCosts(0);
    }
    setCostCurrency('RON');
  }, [car, form, isEditMode]);

  // ── Price watchers ──
  const priceEur = form.watch('price_eur');
  const priceRon = form.watch('price_ron');
  const exchangeRate = form.watch('exchange_rate');
  const costTransport = form.watch('cost_transport');
  const costReconditioning = form.watch('cost_reconditioning');
  const costDetailing = form.watch('cost_detailing');
  const costTires = form.watch('cost_tires');
  const costMaintenance = form.watch('cost_maintenance');
  const costOther = form.watch('cost_other');
  const costBuyerCommission = form.watch('cost_buyer_commission');
  const costAdPlatform = form.watch('cost_ad_platform');
  const costTv = form.watch('cost_tv');
  const costRar = form.watch('cost_rar');
  const costTempPlates = form.watch('cost_temp_plates');
  const costRca = form.watch('cost_rca');
  const costWarranty = form.watch('cost_warranty');
  const costSaleCommission = form.watch('cost_sale_commission');
  const costOther2 = form.watch('cost_other_2');
  const costOther3 = form.watch('cost_other_3');

  // Auto-calculate price_ron from price_eur * exchange_rate
  useEffect(() => {
    if (!priceEur || priceEur === 0) {
      form.setValue('price_ron', null);
    } else if (exchangeRate && exchangeRate > 0) {
      const computed = priceEur * exchangeRate;
      form.setValue('price_ron', computed);
    }
  }, [priceEur, exchangeRate, form]);

  // Sync: when exchange_rate is cleared, reset price_ron
  useEffect(() => {
    if (!exchangeRate || exchangeRate === 0) {
      form.setValue('price_ron', null);
    }
  }, [exchangeRate, form]);

  // Auto-calculate total_cost (always in RON)
  useEffect(() => {
    const priceRonVal = Number(priceRon) || 0;
    const rate = Number(exchangeRate) || 5.0;

    let transport = Number(costTransport) || 0;
    let reconditioning = Number(costReconditioning) || 0;
    let detailing = Number(costDetailing) || 0;
    let tires = Number(costTires) || 0;
    let maintenance = Number(costMaintenance) || 0;
    let other = Number(costOther) || 0;
    let buyerComm = Number(costBuyerCommission) || 0;
    let adPlatform = Number(costAdPlatform) || 0;
    let tv = Number(costTv) || 0;
    let rar = Number(costRar) || 0;
    let tempPlates = Number(costTempPlates) || 0;
    let rca = Number(costRca) || 0;
    let warranty = Number(costWarranty) || 0;
    let saleComm = Number(costSaleCommission) || 0;
    let other2 = Number(costOther2) || 0;
    let other3 = Number(costOther3) || 0;

    // If costs are displayed in EUR, convert to RON for total calculation
    if (costCurrency === 'EUR') {
      transport *= rate;
      reconditioning *= rate;
      detailing *= rate;
      tires *= rate;
      maintenance *= rate;
      other *= rate;
      buyerComm *= rate;
      adPlatform *= rate;
      tv *= rate;
      rar *= rate;
      tempPlates *= rate;
      rca *= rate;
      warranty *= rate;
      saleComm *= rate;
      other2 *= rate;
      other3 *= rate;
    }

    const totalCost =
      priceRonVal +
      transport +
      reconditioning +
      detailing +
      tires +
      maintenance +
      other +
      buyerComm +
      adPlatform +
      tv +
      rar +
      tempPlates +
      rca +
      warranty +
      saleComm +
      other2 +
      other3;
    form.setValue('total_cost', totalCost > 0 ? totalCost : null);
  }, [
    priceRon,
    exchangeRate,
    costTransport,
    costReconditioning,
    costDetailing,
    costTires,
    costMaintenance,
    costOther,
    costBuyerCommission,
    costAdPlatform,
    costTv,
    costRar,
    costTempPlates,
    costRca,
    costWarranty,
    costSaleCommission,
    costOther2,
    costOther3,
    costCurrency,
    form,
  ]);

  // ── Tab navigation ──
  const handleTabChange = useCallback(
    (tab: string) => {
      const target = tab as TabValue;
      setActiveTab(target);
      onTabChangeExternal?.(target);
    },
    [onTabChangeExternal]
  );

  const goToNextTab = useCallback(() => {
    const currentIndex = TABS.indexOf(activeTab);
    if (currentIndex < TABS.length - 1) {
      const next = TABS[currentIndex + 1];
      setActiveTab(next);
      onTabChangeExternal?.(next);
    }
  }, [activeTab, onTabChangeExternal]);

  const goToPrevTab = useCallback(() => {
    const currentIndex = TABS.indexOf(activeTab);
    if (currentIndex > 0) {
      const prev = TABS[currentIndex - 1];
      setActiveTab(prev);
      onTabChangeExternal?.(prev);
    }
  }, [activeTab, onTabChangeExternal]);

  // ── Browser back/refresh protection ──
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (form.formState.isDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [form.formState.isDirty]);

  // ── Close handling ──
  const handleCloseAttempt = useCallback(() => {
    if (form.formState.isDirty) {
      setShowCloseConfirm(true);
    } else {
      onClose();
    }
  }, [form.formState.isDirty, onClose]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    form.reset();
    onClose();
  }, [form, onClose]);

  // ── Submit ──
  const handleFormSubmit = useCallback(
    async (data: CarFormValues): Promise<string | null> => {
      // 1. Normalize VIN to uppercase
      data.vin = data.vin.toUpperCase();

      // 2. Convert costs from EUR to RON if costCurrency === 'EUR'
      const rate = data.exchange_rate || 5.0;
      if (costCurrency === 'EUR') {
        const costFields = [
          'cost_transport',
          'cost_reconditioning',
          'cost_detailing',
          'cost_tires',
          'cost_maintenance',
          'cost_other',
          'cost_buyer_commission',
          'cost_ad_platform',
          'cost_tv',
          'cost_rar',
          'cost_temp_plates',
          'cost_rca',
          'cost_warranty',
          'cost_sale_commission',
          'cost_other_2',
          'cost_other_3',
        ] as const;
        for (const field of costFields) {
          const key = field as keyof typeof data;
          (data[key] as number) = Math.round(((data[key] as number) || 0) * rate * 100) / 100;
        }
        // Also convert sale fields
        data.list_price = data.list_price ? Math.round(data.list_price * rate * 100) / 100 : 0;
        if (data.msrp) data.msrp = Math.round(data.msrp * rate * 100) / 100;
      }

      // 3. Delete total_cost (DB generated column)
      delete (data as Record<string, unknown>).total_cost;

      // 4. Nullify empty date strings
      if (!data.itp_expiry_date) data.itp_expiry_date = null;
      if (!data.rca_expiry_date) data.rca_expiry_date = null;
      if (!data.invoice_date) data.invoice_date = null;
      if (!data.warranty_date) data.warranty_date = null;
      if (!data.fabrication_date) data.fabrication_date = null;
      if (!data.first_registration_date) data.first_registration_date = null;

      // 5. Merge equipment
      const featuresArray = mergeFeatures(selectedEquipment, customFeaturesText);

      // 6. Prepare and submit
      const submitData = {
        ...data,
        features: featuresArray.length > 0 ? featuresArray : null,
      };

      const carId = await onSubmit(submitData);
      return carId;
    },
    [costCurrency, selectedEquipment, customFeaturesText, onSubmit]
  );

  // ── Return ──
  return {
    form,
    activeTab,
    setActiveTab,
    // Price / cost
    costCurrency,
    setCostCurrency,
    visibleOtherCosts,
    setVisibleOtherCosts,
    // Equipment
    selectedEquipment,
    setSelectedEquipment,
    customFeaturesText,
    setCustomFeaturesText,
    // Stock generation
    generateStock: {
      mutateAsync: generateStock.mutateAsync,
      isPending: generateStock.isPending,
    },
    // Notes (edit mode)
    notesState: car
      ? {
          carNotes,
          notesLoading,
          newNote,
          setNewNote,
          editingNoteId,
          setEditingNoteId,
          editingNoteContent,
          setEditingNoteContent,
          addNote,
          updateNote,
          deleteNote,
        }
      : null,
    // Tab navigation
    handleTabChange,
    goToNextTab,
    goToPrevTab,
    getTabWithFirstError,
    // Close
    showCloseConfirm,
    setShowCloseConfirm,
    confirmClose,
    handleCloseAttempt,
    // Submit
    handleFormSubmit,
    // Flags
    isEditMode: !!car,
    // Auth
    profile,
    car,
  };
}
