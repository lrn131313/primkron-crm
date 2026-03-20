import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Loader2, Pencil, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { CarMakeCombobox } from '@/components/ui/car-make-combobox';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { mergeFeatures, parseFeatures } from '@/constants/carEquipment';
import { useAuth } from '@/hooks/useAuth';
import { useCarImages } from '@/hooks/useCarImages';
import { useCarNotes } from '@/hooks/useCarNotes';
import type { Car } from '@/hooks/useCars';
import { useGenerateStockNumber } from '@/hooks/useDocumentSeries';
import { supabase } from '@/integrations/supabase/client';
import { CarEquipmentTab } from './CarEquipmentTab';
import { ImageGalleryUploader } from './ImageGalleryUploader';

// Zod schema for validation
const carFormSchema = z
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

type CarFormValues = z.infer<typeof carFormSchema>;

// Select options
const CONDITIONS = [
  { value: 'new', label: 'Nou' },
  { value: 'used', label: 'Second-hand' },
];

const STATUSES = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'in_compliance', label: 'Conformizare' },
  { value: 'sold', label: 'Vândut' },
];

const BODY_TYPES = ['Sedan', 'SUV', 'Hatchback', 'Coupe', 'Cabrio', 'Break', 'Monovolum', 'Pickup'];

const TRANSMISSIONS = [
  { value: 'manual', label: 'Manuală' },
  { value: 'automatic', label: 'Automată' },
];

const DRIVETRAINS = [
  { value: 'fwd', label: 'Tracțiune față (FWD)' },
  { value: 'rwd', label: 'Tracțiune spate (RWD)' },
  { value: 'awd', label: 'Integral (AWD/4WD)' },
];

const FUEL_TYPES = ['Benzină', 'Diesel', 'Hybrid', 'Electric', 'Plug-in Hybrid', 'GPL'];

const DOORS = ['2', '3', '4', '5'];

const COLOR_TYPES = [
  { value: 'metallic', label: 'Metallic' },
  { value: 'pearl', label: 'Perlat' },
  { value: 'matt', label: 'Mat' },
  { value: 'solid', label: 'Uni/Solid' },
];

const TABS = ['basic', 'technical', 'details', 'pricing', 'equipment', 'images'] as const;

// Map form fields to their respective tabs for error navigation
const TAB_FIELDS: Record<string, string[]> = {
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
const getTabWithFirstError = (errors: Record<string, unknown>): (typeof TABS)[number] | null => {
  const errorFields = Object.keys(errors);
  for (const tab of TABS) {
    if (TAB_FIELDS[tab]?.some((field) => errorFields.includes(field))) {
      return tab;
    }
  }
  return null;
};

interface CarFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  car: Car | null;
  onSubmit: (data: CarFormValues) => Promise<string | null>;
  isSubmitting: boolean;
  mode?: 'dialog' | 'page';
  defaultTab?: string;
  onTabChange?: (tab: string) => void;
}

export function CarFormDialog({
  open,
  onOpenChange,
  car,
  onSubmit,
  isSubmitting,
  mode = 'dialog',
  defaultTab,
  onTabChange,
}: CarFormDialogProps) {
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>(
    defaultTab && (TABS as readonly string[]).includes(defaultTab)
      ? (defaultTab as (typeof TABS)[number])
      : 'basic'
  );
  const [costCurrency, setCostCurrency] = useState<'RON' | 'EUR'>('RON');
  const [visibleOtherCosts, setVisibleOtherCosts] = useState(0);
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>([]);
  const [customFeaturesText, setCustomFeaturesText] = useState('');
  const isEditMode = !!car;
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id || null;
  const queryClient = useQueryClient();
  const generateStock = useGenerateStockNumber();

  // Image management
  const {
    existingImages,
    pendingImages,
    addPendingImages,
    removePendingImage,
    setPrimaryPending,
    clearPendingPrimary,
    clearPendingImages,
    uploadImages,
    isUploading,
    deleteImage,
    setPrimary,
    isDeleting,
  } = useCarImages({ carId: car?.id || null, dealershipId });

  // Car notes (only in edit mode)
  const {
    notes: carNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useCarNotes(car?.id || null);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  const form = useForm<CarFormValues>({
    resolver: zodResolver(carFormSchema),
    defaultValues: {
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
      cost_transport: undefined,
      cost_reconditioning: undefined,
      cost_detailing: undefined,
      cost_tires: undefined,
      cost_maintenance: undefined,
      cost_other: undefined,
      cost_buyer_commission: undefined,
      cost_ad_platform: undefined,
      cost_tv: undefined,
      cost_rar: undefined,
      cost_temp_plates: undefined,
      cost_rca: undefined,
      cost_warranty: undefined,
      cost_sale_commission: undefined,
      cost_other_2: undefined,
      cost_other_3: undefined,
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
    },
  });

  // Reset form when dialog opens/closes or car changes
  useEffect(() => {
    if (!open) return;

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
      form.reset();
      setSelectedEquipment([]);
      setCustomFeaturesText('');
      setVisibleOtherCosts(0);
    }
    setActiveTab('basic');
    setCostCurrency('RON');
    clearPendingImages();
  }, [open, car, clearPendingImages, form.reset]);

  // Watch for price calculations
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

  // Auto-calculate price_ron - sync with deletion
  useEffect(() => {
    if (!priceEur || priceEur === 0) {
      // When price_eur is cleared, reset price_ron
      form.setValue('price_ron', null);
    } else if (exchangeRate && exchangeRate > 0) {
      const priceRon = priceEur * exchangeRate;
      form.setValue('price_ron', priceRon);
    }
  }, [priceEur, exchangeRate, form]);

  // Sync: when exchange_rate is cleared, reset price_ron
  useEffect(() => {
    if (!exchangeRate || exchangeRate === 0) {
      form.setValue('price_ron', null);
    }
  }, [exchangeRate, form]);

  // Auto-calculate total_cost - always in RON
  useEffect(() => {
    const priceRonVal = Number(priceRon) || 0;
    const rate = Number(exchangeRate) || 5.0;

    // Convert ALL costs to numbers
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

  const handleSubmit = async (data: CarFormValues) => {
    const rate = data.exchange_rate || 5.0;

    // If costs/prices are entered in EUR, convert them to RON before saving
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
      costFields.forEach((field) => {
        const key = field as keyof typeof data;
        (data[key] as number) = Math.round(((data[key] as number) || 0) * rate * 100) / 100;
      });
      // Also convert sale fields
      data.list_price = data.list_price ? Math.round(data.list_price * rate * 100) / 100 : 0;
      if (data.msrp) data.msrp = Math.round(data.msrp * rate * 100) / 100;
    }

    // IMPORTANT: Do NOT set total_cost - it's a GENERATED ALWAYS column in PostgreSQL
    // The database calculates it automatically from: price_ron + all costs
    delete (data as Record<string, unknown>).total_cost;

    // Convert empty date strings to null (PostgreSQL rejects '' on date columns)
    if (!data.itp_expiry_date) data.itp_expiry_date = null;
    if (!data.rca_expiry_date) data.rca_expiry_date = null;
    if (!data.invoice_date) data.invoice_date = null;
    if (!data.warranty_date) data.warranty_date = null;
    if (!data.fabrication_date) data.fabrication_date = null;
    if (!data.first_registration_date) data.first_registration_date = null;

    // Merge equipment checkboxes/selects with custom features text into a single array
    const featuresArray = mergeFeatures(selectedEquipment, customFeaturesText);

    // Prepare data for submission
    const submitData = {
      ...data,
      features: featuresArray.length > 0 ? featuresArray : null,
    };

    // 1. Save the car and get the ID
    const carId = await onSubmit(submitData as Parameters<typeof onSubmit>[0]);

    // If car save failed, don't proceed
    if (!carId) return;

    // 2. If we have pending images and a valid carId, upload them
    if (pendingImages.length > 0) {
      try {
        const primaryImageUrl = await uploadImages(carId);

        // 3. Update the car's primary_image_url
        if (primaryImageUrl) {
          await supabase
            .from('cars')
            .update({ primary_image_url: primaryImageUrl })
            .eq('id', carId);

          // Refresh cars list to show the new image
          queryClient.invalidateQueries({ queryKey: ['cars'] });
        }
      } catch (error) {
        console.error('Upload images error:', error);
        toast.error('Mașina a fost salvată, dar imaginile nu au fost încărcate.');
      }
    }

    // 4. Navigate away AFTER images are uploaded (prevents component unmount during upload)
    onOpenChange(false);
  };

  const goToNextTab = () => {
    const currentIndex = TABS.indexOf(activeTab);
    if (currentIndex < TABS.length - 1) {
      setActiveTab(TABS[currentIndex + 1]);
    }
  };

  const goToPrevTab = () => {
    const currentIndex = TABS.indexOf(activeTab);
    if (currentIndex > 0) {
      setActiveTab(TABS[currentIndex - 1]);
    }
  };

  const isLastTab = activeTab === 'images';
  const isFirstTab = activeTab === 'basic';

  const formContent = (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit, (errors) => {
          const tabWithError = getTabWithFirstError(errors);
          if (tabWithError) {
            setActiveTab(tabWithError);
          }
          // Get first error message to show
          const errorMessages = Object.entries(errors).map(([field, error]) => {
            const fieldLabels: Record<string, string> = {
              vin: 'VIN',
              stock_number: 'Număr Stoc',
              make: 'Marcă',
              model: 'Model',
              year: 'An',
              list_price: 'Preț Vânzare',
              vehicle_condition: 'Condiție',
            };
            return `${fieldLabels[field] || field}: ${(error as { message?: string })?.message || 'obligatoriu'}`;
          });
          toast.error(
            errorMessages.slice(0, 3).join('. ') +
              (errorMessages.length > 3 ? ` ...și încă ${errorMessages.length - 3} erori` : '')
          );
        })}
        className="space-y-4"
      >
        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v as typeof activeTab);
            onTabChange?.(v);
          }}
        >
          <TabsList className="flex w-full overflow-x-auto md:grid md:grid-cols-6 scrollbar-none">
            <TabsTrigger value="basic" className="shrink-0">
              De Bază
            </TabsTrigger>
            <TabsTrigger value="technical" className="shrink-0">
              Tehnice
            </TabsTrigger>
            <TabsTrigger value="details" className="shrink-0">
              Detalii
            </TabsTrigger>
            <TabsTrigger value="pricing" className="shrink-0">
              Prețuri
            </TabsTrigger>
            <TabsTrigger value="equipment" className="shrink-0">
              Dotări
            </TabsTrigger>
            <TabsTrigger value="images" className="shrink-0">
              Imagini
            </TabsTrigger>
          </TabsList>

          {/* Tab 1 - Basic Info */}
          <TabsContent value="basic" className="space-y-4 mt-4">
            <FormField
              control={form.control}
              name="vin"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>VIN *</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="WVWZZZ3CZWE123456"
                      className="uppercase"
                      maxLength={17}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="stock_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Număr Stoc *</FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input {...field} placeholder="STK00001" />
                      </FormControl>
                      {!isEditMode && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="shrink-0"
                          title="Generează automat din setări"
                          disabled={generateStock.isPending}
                          onClick={async () => {
                            try {
                              const nr = await generateStock.mutateAsync();
                              field.onChange(nr);
                            } catch {
                              toast.error('Eroare la generarea numărului de stoc');
                            }
                          }}
                        >
                          {generateStock.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCw className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="vehicle_condition"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Condiție *</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CONDITIONS.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="make"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Marcă *</FormLabel>
                    <FormControl>
                      <CarMakeCombobox
                        value={field.value}
                        onValueChange={field.onChange}
                        placeholder="Selectează marca..."
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="model"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Model *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Golf" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="year"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>An *</FormLabel>
                    <FormControl>
                      <Input {...field} type="number" min={1900} max={2030} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {STATUSES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="trim"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Versiune (Trim)</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="R-Line, Sport, etc." />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </TabsContent>

          {/* Tab 2 - Technical Specs */}
          <TabsContent value="technical" className="space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="body_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tip Caroserie</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {BODY_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>
                            {type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="engine"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Motor</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="2.0 TDI, 1.5 TSI, etc." />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="horsepower"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cai Putere (CP)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        min={0}
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : null)
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="mileage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Kilometraj</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        min={0}
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : null)
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="transmission"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Transmisie</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {TRANSMISSIONS.map((t) => (
                          <SelectItem key={t.value} value={t.value}>
                            {t.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="drivetrain"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tracțiune</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DRIVETRAINS.map((d) => (
                          <SelectItem key={d.value} value={d.value}>
                            {d.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="fuel_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Combustibil</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {FUEL_TYPES.map((fuel) => (
                          <SelectItem key={fuel} value={fuel}>
                            {fuel}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="fuel_economy"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Consum</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="5.5L/100km" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
              DATE IDENTIFICARE MOTOR
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="engine_serial"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Serie Motor</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="BA11011" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="engine_capacity_cc"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Capacitate (cmc)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        min={0}
                        placeholder="2487"
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : null)
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="emission_standard"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Norma Poluare</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Euro 6D" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="co2_emissions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Emisii CO2 (g/km)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        min={0}
                        placeholder="g/km"
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : null)
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
              ALTE DATE TEHNICE
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="doors"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nr. Portiere</FormLabel>
                    <Select
                      onValueChange={(v) => field.onChange(v ? Number(v) : null)}
                      value={field.value?.toString() || ''}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DOORS.map((d) => (
                          <SelectItem key={d} value={d}>
                            {d}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="color_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tip Culoare</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {COLOR_TYPES.map((ct) => (
                          <SelectItem key={ct.value} value={ct.value}>
                            {ct.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="generation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Generație</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Mk7, F30, W205, etc." />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="first_registration_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prima Înmatriculare</FormLabel>
                    <FormControl>
                      <Input type="date" value={field.value || ''} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="right_hand_drive"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel className="font-medium leading-none cursor-pointer select-none">
                    Volan pe dreapta
                  </FormLabel>
                </FormItem>
              )}
            />
          </TabsContent>

          {/* Tab 3 - Pricing */}
          <TabsContent value="pricing" className="space-y-6 mt-4">
            {/* Section 1: Preț Achiziție */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                PREȚ ACHIZIȚIE
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="price_eur"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Preț EUR</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          min={0}
                          step={0.01}
                          value={field.value ?? ''}
                          onChange={(e) =>
                            field.onChange(e.target.value ? Number(e.target.value) : null)
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="exchange_rate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Curs Valutar</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          step={0.0001}
                          min={0}
                          max={99}
                          placeholder="4.95"
                          value={field.value ?? ''}
                          onChange={(e) =>
                            field.onChange(e.target.value ? Number(e.target.value) : null)
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="price_ron"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>= Preț RON (auto)</FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          readOnly
                          className="bg-muted"
                          value={
                            field.value
                              ? new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 2 }).format(
                                  field.value
                                )
                              : ''
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Section 2: Costuri Suplimentare */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                  COSTURI SUPLIMENTARE
                </h4>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Valută:</span>
                  <ToggleGroup
                    type="single"
                    value={costCurrency}
                    onValueChange={(value) => {
                      if (!value || value === costCurrency) return;
                      const newCurrency = value as 'RON' | 'EUR';
                      const rate = form.getValues('exchange_rate') || 5.0;

                      const fields = [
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
                      fields.forEach((fieldName) => {
                        const current = Number(form.getValues(fieldName)) || 0;
                        const converted =
                          newCurrency === 'EUR'
                            ? current / rate // RON → EUR
                            : current * rate; // EUR → RON
                        form.setValue(fieldName, Math.round(converted * 100) / 100);
                      });
                      // Also convert sale fields
                      const listPrice = Number(form.getValues('list_price')) || 0;
                      const msrp = Number(form.getValues('msrp')) || 0;
                      if (listPrice > 0) {
                        form.setValue(
                          'list_price',
                          Math.round(
                            (newCurrency === 'EUR' ? listPrice / rate : listPrice * rate) * 100
                          ) / 100
                        );
                      }
                      if (msrp > 0) {
                        form.setValue(
                          'msrp',
                          Math.round((newCurrency === 'EUR' ? msrp / rate : msrp * rate) * 100) /
                            100
                        );
                      }
                      setCostCurrency(newCurrency);
                    }}
                    className="border rounded-md"
                  >
                    <ToggleGroupItem
                      value="RON"
                      className="text-xs px-3 h-7 gap-1.5 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                    >
                      {costCurrency === 'RON' && (
                        <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                      )}
                      RON
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="EUR"
                      className="text-xs px-3 h-7 gap-1.5 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                    >
                      {costCurrency === 'EUR' && (
                        <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                      )}
                      EUR
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>
              </div>
              {/* Subcategory A: Pregătire Auto */}
              <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
                Pregătire Auto
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="cost_reconditioning"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Recondiționare</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_detailing"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Detailing</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_tires"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Anvelope</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_maintenance"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Mentenanță</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Subcategory B: Logistică & Acte */}
              <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
                Logistică & Acte
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="cost_transport"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Transport</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_rar"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Activități RAR</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_temp_plates"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Numere Provizorii</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_tv"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cost T/V</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Subcategory C: Vânzare & Comisioane */}
              <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
                Vânzare & Comisioane
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="cost_buyer_commission"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Comision Achizitor</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_sale_commission"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Comision Vânzare</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_ad_platform"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Publicare Anunț</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="cost_rca"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Asigurare RCA</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cost_warranty"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Garanție Autoturism</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Subcategory D: Alte Costuri (dynamic repeater with labels) */}
              <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
                Alte Costuri
              </p>
              <div className="space-y-3">
                {/* Cost suplimentar 1 */}
                {visibleOtherCosts >= 1 && (
                  <div className="flex items-end gap-2">
                    <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                      <FormField
                        control={form.control}
                        name="cost_other_label"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Denumire cost suplimentar 1</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                value={field.value || ''}
                                placeholder="ex: Polișare, Folie, etc."
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="cost_other"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Sumă</FormLabel>
                            <div className="relative">
                              <FormControl>
                                <Input
                                  {...field}
                                  type="number"
                                  min={0}
                                  step={0.01}
                                  className="pr-14"
                                  value={field.value || ''}
                                  onChange={(e) =>
                                    field.onChange(
                                      e.target.value === '' ? 0 : Number(e.target.value)
                                    )
                                  }
                                />
                              </FormControl>
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                                {costCurrency === 'EUR' ? '€' : 'RON'}
                              </span>
                            </div>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="mb-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        if (visibleOtherCosts === 3) {
                          form.setValue('cost_other', form.getValues('cost_other_2'));
                          form.setValue('cost_other_label', form.getValues('cost_other_2_label'));
                          form.setValue('cost_other_2', form.getValues('cost_other_3'));
                          form.setValue('cost_other_2_label', form.getValues('cost_other_3_label'));
                          form.setValue('cost_other_3', 0);
                          form.setValue('cost_other_3_label', null);
                          setVisibleOtherCosts(2);
                        } else if (visibleOtherCosts === 2) {
                          form.setValue('cost_other', form.getValues('cost_other_2'));
                          form.setValue('cost_other_label', form.getValues('cost_other_2_label'));
                          form.setValue('cost_other_2', 0);
                          form.setValue('cost_other_2_label', null);
                          setVisibleOtherCosts(1);
                        } else {
                          form.setValue('cost_other', 0);
                          form.setValue('cost_other_label', null);
                          setVisibleOtherCosts(0);
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}

                {/* Cost suplimentar 2 */}
                {visibleOtherCosts >= 2 && (
                  <div className="flex items-end gap-2">
                    <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                      <FormField
                        control={form.control}
                        name="cost_other_2_label"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Denumire cost suplimentar 2</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                value={field.value || ''}
                                placeholder="ex: Inscripționare, etc."
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="cost_other_2"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Sumă</FormLabel>
                            <div className="relative">
                              <FormControl>
                                <Input
                                  {...field}
                                  type="number"
                                  min={0}
                                  step={0.01}
                                  className="pr-14"
                                  value={field.value || ''}
                                  onChange={(e) =>
                                    field.onChange(
                                      e.target.value === '' ? 0 : Number(e.target.value)
                                    )
                                  }
                                />
                              </FormControl>
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                                {costCurrency === 'EUR' ? '€' : 'RON'}
                              </span>
                            </div>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="mb-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        if (visibleOtherCosts === 3) {
                          // Shift cost 3 into cost 2
                          form.setValue('cost_other_2', form.getValues('cost_other_3'));
                          form.setValue('cost_other_2_label', form.getValues('cost_other_3_label'));
                          form.setValue('cost_other_3', 0);
                          form.setValue('cost_other_3_label', null);
                          setVisibleOtherCosts(2);
                        } else {
                          form.setValue('cost_other_2', 0);
                          form.setValue('cost_other_2_label', null);
                          setVisibleOtherCosts(1);
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}

                {/* Cost suplimentar 3 */}
                {visibleOtherCosts >= 3 && (
                  <div className="flex items-end gap-2">
                    <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                      <FormField
                        control={form.control}
                        name="cost_other_3_label"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Denumire cost suplimentar 3</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                value={field.value || ''}
                                placeholder="ex: Altele"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="cost_other_3"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Sumă</FormLabel>
                            <div className="relative">
                              <FormControl>
                                <Input
                                  {...field}
                                  type="number"
                                  min={0}
                                  step={0.01}
                                  className="pr-14"
                                  value={field.value || ''}
                                  onChange={(e) =>
                                    field.onChange(
                                      e.target.value === '' ? 0 : Number(e.target.value)
                                    )
                                  }
                                />
                              </FormControl>
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                                {costCurrency === 'EUR' ? '€' : 'RON'}
                              </span>
                            </div>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="mb-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        form.setValue('cost_other_3', 0);
                        form.setValue('cost_other_3_label', null);
                        setVisibleOtherCosts(2);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}

                {visibleOtherCosts < 3 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    onClick={() => setVisibleOtherCosts((v) => v + 1)}
                  >
                    <Plus className="h-3 w-3 mr-1" /> Adaugă cost
                  </Button>
                )}
              </div>

              {costCurrency === 'EUR' && (
                <p className="text-xs text-muted-foreground">
                  ⓘ Costurile în EUR vor fi convertite în RON la salvare folosind cursul valutar
                  setat mai sus
                </p>
              )}
            </div>

            {/* Section 3: Total & Vânzare */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                TOTAL & VÂNZARE
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="total_cost"
                  render={({ field }) => {
                    // Calculate displayed total based on selected currency
                    const totalRon = field.value || 0;
                    const rate = form.getValues('exchange_rate') || 5.0;
                    const displayValue = costCurrency === 'EUR' ? totalRon / rate : totalRon;

                    return (
                      <FormItem>
                        <FormLabel>Cost Total</FormLabel>
                        <div className="relative">
                          <FormControl>
                            <Input
                              type="text"
                              readOnly
                              className="bg-muted font-semibold pr-14"
                              value={
                                displayValue > 0
                                  ? new Intl.NumberFormat('ro-RO', {
                                      maximumFractionDigits: 2,
                                    }).format(displayValue)
                                  : ''
                              }
                            />
                          </FormControl>
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                            {costCurrency === 'EUR' ? '€' : 'RON'}
                          </span>
                        </div>
                        <FormMessage />
                      </FormItem>
                    );
                  }}
                />

                <FormField
                  control={form.control}
                  name="list_price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-primary font-semibold">Preț Vânzare</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="border-primary/30 ring-1 ring-primary/20 font-semibold pr-14"
                            value={field.value || ''}
                            onChange={(e) =>
                              field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="msrp"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>MSRP</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            step={0.01}
                            className="pr-14"
                            value={field.value ?? ''}
                            onChange={(e) =>
                              field.onChange(e.target.value ? Number(e.target.value) : null)
                            }
                          />
                        </FormControl>
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                          {costCurrency === 'EUR' ? '€' : 'RON'}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="vat_deductible"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <FormLabel className="font-medium leading-none cursor-pointer select-none">
                        TVA Deductibil
                      </FormLabel>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="negotiable"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <FormLabel className="font-medium leading-none cursor-pointer select-none">
                        Negociabil
                      </FormLabel>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="leasing_takeover"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <FormLabel className="font-medium leading-none cursor-pointer select-none">
                        Predare leasing
                      </FormLabel>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="tva_la_marja"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <FormLabel className="font-medium leading-none cursor-pointer select-none">
                        TVA la marjă
                      </FormLabel>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="financing_available"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <FormLabel className="font-medium leading-none cursor-pointer select-none">
                        Finanțare disponibilă
                      </FormLabel>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="featured"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <FormLabel className="font-medium leading-none cursor-pointer select-none">
                        Mașină promovată
                      </FormLabel>
                    </FormItem>
                  )}
                />
              </div>

              <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
                VALOARE & PIAȚĂ
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="trade_in_value"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Valoare la Schimb (EUR)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={0}
                          placeholder="0"
                          value={field.value ?? ''}
                          onChange={(e) =>
                            field.onChange(e.target.value ? Number(e.target.value) : null)
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="market_value_estimated"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Valoare Estimată Piață (EUR)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={0}
                          placeholder="0"
                          value={field.value ?? ''}
                          onChange={(e) =>
                            field.onChange(e.target.value ? Number(e.target.value) : null)
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="featured_until"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Promovat Până La</FormLabel>
                      <FormControl>
                        <Input type="date" value={field.value || ''} onChange={field.onChange} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
          </TabsContent>

          {/* Tab 4 - Additional Details */}
          <TabsContent value="details" className="space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="color_exterior"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Culoare Exterior</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Negru Metalic" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="color_interior"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Culoare Interior</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Piele Neagră" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="country_of_origin"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Țară Origine</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Germania" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="supplier"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Furnizor</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Nume furnizor" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="purchaser"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cumpărător</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Nume cumpărător / firmă" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="invoice_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Număr Factură</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="FA-2024-001" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="invoice_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Factură</FormLabel>
                    <FormControl>
                      <Input type="date" value={field.value || ''} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="location_spot"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Locație Parcare</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="A1, B2, etc." />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Intrastat section */}
            <div className="pt-2">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                Intrastat
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="nc8_code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cod NC8</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="87032290" maxLength={8} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="net_weight_kg"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Masa Netă (kg)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          placeholder="1500"
                          value={field.value ?? ''}
                          onChange={(e) =>
                            field.onChange(e.target.value ? Number(e.target.value) : null)
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="transport_mode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Mod Transport</FormLabel>
                      <Select value={field.value || ''} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selectează" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="1">1 — Maritim</SelectItem>
                          <SelectItem value="2">2 — Feroviar</SelectItem>
                          <SelectItem value="3">3 — Rutier</SelectItem>
                          <SelectItem value="4">4 — Aerian</SelectItem>
                          <SelectItem value="5">5 — Poștal</SelectItem>
                          <SelectItem value="7">7 — Instalații fixe</SelectItem>
                          <SelectItem value="8">8 — Naval interior</SelectItem>
                          <SelectItem value="9">9 — Autopropulsie</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="delivery_conditions"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Condiții Livrare</FormLabel>
                      <Select value={field.value || ''} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Incoterms" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="EXW">EXW — Franco fabrică</SelectItem>
                          <SelectItem value="FCA">FCA — Franco transportator</SelectItem>
                          <SelectItem value="CPT">CPT — Transport plătit până la</SelectItem>
                          <SelectItem value="CIP">CIP — Transport și asigurare plătite</SelectItem>
                          <SelectItem value="DAP">DAP — Livrat la destinație</SelectItem>
                          <SelectItem value="DPU">DPU — Livrat la destinație descărcat</SelectItem>
                          <SelectItem value="DDP">DDP — Livrat cu taxe vamale plătite</SelectItem>
                          <SelectItem value="FAS">FAS — Franco de-a lungul navei</SelectItem>
                          <SelectItem value="FOB">FOB — Franco la bord</SelectItem>
                          <SelectItem value="CFR">CFR — Cost și navlu</SelectItem>
                          <SelectItem value="CIF">CIF — Cost, asigurare, navlu</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="transaction_nature"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Natura Tranzacției</FormLabel>
                      <Select value={field.value || ''} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selectează" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="11">11 — Vânzare/cumpărare definitivă</SelectItem>
                          <SelectItem value="12">
                            12 — Vânzare/cumpărare directă de la/la persoane fizice
                          </SelectItem>
                          <SelectItem value="21">21 — Retur de bunuri</SelectItem>
                          <SelectItem value="22">22 — Înlocuire bunuri returnate</SelectItem>
                          <SelectItem value="31">31 — Leasing financiar</SelectItem>
                          <SelectItem value="91">91 — Alte tranzacții</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <FormField
              control={form.control}
              name="registered_in_romania"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel className="font-medium leading-none cursor-pointer select-none">
                    Înmatriculat în România
                  </FormLabel>
                </FormItem>
              )}
            />

            <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
              DOCUMENTE VEHICUL
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="civ_series"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Seria CIV</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="T228977" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="registration_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nr. Înmatriculare</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="BV-99-ABC" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="certificat_autenticitate_seria"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Seria Certificat Autenticitate</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="ex: AA" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="certificat_autenticitate_numar"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nr. Certificat Autenticitate</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="ex: 123456" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="num_keys"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nr. Chei</FormLabel>
                    <FormControl>
                      <Input {...field} type="number" min={0} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="seats"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nr. Locuri</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        max={99}
                        placeholder="5"
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : null)
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="fabrication_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Fabricației</FormLabel>
                    <FormControl>
                      <Input type="date" value={field.value || ''} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
              ITP
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="itp_expiry_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Expirare ITP</FormLabel>
                    <FormControl>
                      <Input type="date" value={field.value || ''} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="itp_certificate_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nr. Certificat ITP</FormLabel>
                    <FormControl>
                      <Input placeholder="ex: A-1234567" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
              RCA
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="rca_expiry_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Expirare RCA</FormLabel>
                    <FormControl>
                      <Input type="date" value={field.value || ''} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="rca_insurer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Asigurător</FormLabel>
                    <FormControl>
                      <Input placeholder="ex: Euroins, Allianz" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="rca_policy_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nr. Poliță RCA</FormLabel>
                    <FormControl>
                      <Input placeholder="ex: RO/12/345678" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
              STAREA VEHICULULUI
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="first_owner"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="font-medium leading-none cursor-pointer select-none">
                      Primul proprietar (de nou)
                    </FormLabel>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="no_accident"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="font-medium leading-none cursor-pointer select-none">
                      Fără accident în istoric
                    </FormLabel>
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="flood_damaged"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="font-medium leading-none cursor-pointer select-none">
                      Daune inundație
                    </FormLabel>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="frame_damage"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="font-medium leading-none cursor-pointer select-none">
                      Daune șasiu / cadru
                    </FormLabel>
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="accident_details"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Detalii Accidente / Daune</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Descriere accidente, reparații efectuate..."
                      rows={2}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="service_book"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="font-medium leading-none cursor-pointer select-none">
                      Carte de service
                    </FormLabel>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="vintage_car"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="font-medium leading-none cursor-pointer select-none">
                      Mașină de epocă
                    </FormLabel>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="tuning"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="font-medium leading-none cursor-pointer select-none">
                      Tuning
                    </FormLabel>
                  </FormItem>
                )}
              />
            </div>

            <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
              INSPECȚIE INTERNĂ
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <FormField
                control={form.control}
                name="inspection_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Inspecție</FormLabel>
                    <FormControl>
                      <Input type="date" value={field.value || ''} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="inspection_passed"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex flex-row items-center space-x-3 rounded-md border px-3 h-10 bg-background">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <span
                        className="font-medium text-sm leading-none cursor-pointer select-none"
                        onClick={() => field.onChange(!field.value)}
                      >
                        Inspecție trecută
                      </span>
                    </div>
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="inspection_notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observații Inspecție</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Observații din inspecția internă..."
                      rows={2}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
              GARANȚIE PRODUCĂTOR
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="warranty_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Expirare Garanție</FormLabel>
                    <FormControl>
                      <Input type="date" value={field.value || ''} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="warranty_km"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Garanție km</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        placeholder="km"
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : null)
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </TabsContent>

          {/* Tab 5 - Equipment */}
          <TabsContent value="equipment" className="space-y-4 mt-4">
            <CarEquipmentTab
              selectedFeatures={selectedEquipment}
              customFeatures={customFeaturesText}
              onFeaturesChange={setSelectedEquipment}
              onCustomFeaturesChange={setCustomFeaturesText}
            />
          </TabsContent>

          {/* Tab 6 - Images */}
          <TabsContent value="images" className="space-y-4 mt-4">
            <ImageGalleryUploader
              existingImages={existingImages}
              pendingImages={pendingImages}
              onAddFiles={addPendingImages}
              onRemovePending={removePendingImage}
              onSetPrimaryPending={setPrimaryPending}
              onDeleteExisting={async (image) => {
                try {
                  await deleteImage(image);
                  toast.success('Imagine ștearsă cu succes!');
                } catch {
                  toast.error('Eroare la ștergerea imaginii');
                }
              }}
              onSetPrimaryExisting={async (imageId) => {
                try {
                  await setPrimary(imageId);
                  // Clear pending images' primary status to ensure only one cover
                  clearPendingPrimary();
                  toast.success('Imagine principală actualizată!');
                } catch {
                  toast.error('Eroare la setarea imaginii principale');
                }
              }}
              isUploading={isUploading}
              isDeleting={isDeleting}
              disabled={isSubmitting}
            />
            {!isEditMode && pendingImages.length > 0 && (
              <p className="text-sm text-muted-foreground">
                💡 Imaginile vor fi încărcate după salvarea mașinii.
              </p>
            )}

            <Separator />

            {/* Observații / Note interne */}
            <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
              OBSERVAȚII
            </h4>

            {isEditMode ? (
              <>
                {/* Add note form */}
                <div className="space-y-2">
                  <Textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Scrie o observație..."
                    rows={3}
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      disabled={!newNote.trim() || addNote.isPending}
                      onClick={() => {
                        if (!newNote.trim()) return;
                        addNote.mutate(newNote.trim(), {
                          onSuccess: () => setNewNote(''),
                        });
                      }}
                    >
                      {addNote.isPending ? 'Se adaugă...' : 'Adaugă observație'}
                    </Button>
                  </div>
                </div>

                {/* Existing notes as cards */}
                {notesLoading ? (
                  <div className="space-y-2">
                    <div className="h-12 rounded-md bg-muted animate-pulse" />
                    <div className="h-12 rounded-md bg-muted animate-pulse" />
                  </div>
                ) : carNotes.length > 0 ? (
                  <div className="space-y-3">
                    {carNotes.map((note) => (
                      <div
                        key={note.id}
                        className="rounded-md border p-3 space-y-2 bg-white dark:bg-background"
                      >
                        {editingNoteId === note.id ? (
                          <div className="space-y-2">
                            <Textarea
                              value={editingNoteContent}
                              onChange={(e) => setEditingNoteContent(e.target.value)}
                              rows={3}
                            />
                            <div className="flex gap-2 justify-end">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7"
                                onClick={() => setEditingNoteId(null)}
                              >
                                <X className="h-3 w-3 mr-1" />
                                Anulează
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                className="h-7"
                                disabled={!editingNoteContent.trim() || updateNote.isPending}
                                onClick={() => {
                                  updateNote.mutate(
                                    { noteId: note.id, content: editingNoteContent.trim() },
                                    { onSuccess: () => setEditingNoteId(null) }
                                  );
                                }}
                              >
                                <Check className="h-3 w-3 mr-1" />
                                {updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm whitespace-pre-line">{note.content}</p>
                        )}
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            {note.author?.full_name || 'Necunoscut'} &middot;{' '}
                            {note.created_at
                              ? new Date(note.created_at).toLocaleDateString('ro-RO', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                            {note.updated_at && note.updated_at !== note.created_at && ' (editat)'}
                          </span>
                          {note.created_by === profile?.id && editingNoteId !== note.id && (
                            <div className="flex gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2"
                                onClick={() => {
                                  setEditingNoteId(note.id);
                                  setEditingNoteContent(note.content);
                                }}
                              >
                                <Pencil className="h-3 w-3 mr-1" />
                                Editează
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-destructive hover:text-destructive"
                                onClick={() => deleteNote.mutate(note.id)}
                                disabled={deleteNote.isPending}
                              >
                                <Trash2 className="h-3 w-3 mr-1" />
                                Șterge
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Note interne</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Observații despre mașină (vizibile doar intern)..."
                        rows={3}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
          </TabsContent>
        </Tabs>

        {/* Navigation buttons */}
        <div className="flex justify-between pt-4 border-t">
          <div>
            {!isFirstTab && (
              <Button type="button" variant="outline" onClick={goToPrevTab}>
                Înapoi
              </Button>
            )}
          </div>
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Anulează
            </Button>
            {isLastTab ? (
              <Button key="submit-btn" type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Se salvează...' : isEditMode ? 'Salvează' : 'Adaugă Mașină'}
              </Button>
            ) : (
              <>
                {isEditMode && (
                  <Button key="update-btn" type="submit" variant="default" disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : 'Actualizează'}
                  </Button>
                )}
                <Button key="continue-btn" type="button" onClick={goToNextTab}>
                  Continuă
                </Button>
              </>
            )}
          </div>
        </div>
      </form>
    </Form>
  );

  if (mode === 'page') {
    if (!open) return null;
    return (
      <div className="space-y-6">
        <Button variant="default" size="sm" onClick={() => onOpenChange(false)}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Înapoi la inventar
        </Button>
        <div className="max-w-3xl mx-auto space-y-6">
          <div>
            <h1 className="text-xl font-bold">
              {isEditMode ? 'Editează Mașina' : 'Adaugă Mașină Nouă'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {isEditMode
                ? `${car?.make} ${car?.model} (${car?.year}) — #${car?.stock_number}`
                : 'Completează datele pentru a adăuga o mașină nouă în inventar.'}
            </p>
          </div>
          {formContent}
        </div>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditMode ? 'Editează Mașina' : 'Adaugă Mașină Nouă'}</DialogTitle>
        </DialogHeader>
        {formContent}
      </DialogContent>
    </Dialog>
  );
}
