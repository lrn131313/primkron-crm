import { differenceInDays, isValid, parseISO } from 'date-fns';
import type { Car } from '@/hooks/useCars';
import { toRon } from '@/lib/money';

export interface ComparisonRow {
  key: string;
  label: string;
  format?:
    | 'currency'
    | 'currency_ron'
    | 'km'
    | 'hp'
    | 'year'
    | 'cc'
    | 'boolean'
    | 'date'
    | 'days'
    | 'percent';
  highlight?: 'max' | 'min';
  agentOnly?: boolean;
  /**
   * Pentru un rând cu sumă, zero înseamnă implicit „nu s-a completat" și se
   * afișează „—" — la fel ca în restul modulului mașini (vezi
   * `lib/cars/pretVanzare.ts`). Excepția o marchezi aici: la un rezultat
   * CALCULAT, zero e un răspuns, nu o lipsă. Un profit de exact zero înseamnă
   * „ieși pe zero" și trebuie tipărit; ascuns sub „—" ar arăta ca o eroare de
   * date.
   *
   * Marcăm excepția, nu regula: azi e un singur rând calculat şi şase de
   * intrare, iar o listă de un element se ține la zi mai uşor decât una de
   * şase.
   */
  zeroEsteRezultat?: boolean;
  /**
   * Cursul e al DOILEA parametru fiindcă unele rânduri compară o sumă în euro
   * cu una în lei (profit, marjă) și nu pot fi calculate fără el.
   */
  getValue?: (car: Car, exchangeRate: number) => string | number | boolean | null;
}

export interface ComparisonSection {
  title: string;
  agentOnly?: boolean;
  rows: ComparisonRow[];
}

const getDaysInStock = (car: Car): number | null => {
  const dateStr = car.invoice_date;
  if (!dateStr) return null;
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return null;
  return differenceInDays(new Date(), parsed);
};

export const COMPARISON_SECTIONS: ComparisonSection[] = [
  {
    title: 'Preț',
    rows: [
      { key: 'list_price', label: 'Preț Vânzare', format: 'currency' },
      { key: 'price_ron', label: 'Preț RON', format: 'currency_ron', agentOnly: true },
      { key: 'vat_deductible', label: 'TVA Deductibil', format: 'boolean' },
      { key: 'negotiable', label: 'Negociabil', format: 'boolean' },
    ],
  },
  {
    title: 'Costuri & Profit',
    agentOnly: true,
    rows: [
      // Toate costurile mașinii sunt în LEI (`price_ron` + `cost_*` → `total_cost`),
      // dar erau formatate ca `'currency'`, adică EURO: un cost de 77.500 lei
      // se afișa „77.500 €". Doar `price_ron` folosea formatul corect.
      { key: 'total_cost', label: 'Cost Total', format: 'currency_ron' },
      { key: 'cost_transport', label: 'Transport', format: 'currency_ron' },
      { key: 'cost_reconditioning', label: 'Recondiționare', format: 'currency_ron' },
      { key: 'cost_rca', label: 'RCA', format: 'currency_ron' },
      { key: 'cost_rar', label: 'RAR', format: 'currency_ron' },
      {
        key: 'profit',
        label: 'Profit Potențial',
        // Rezultatul e în LEI: prețul (euro) se aduce în lei înainte de scădere.
        format: 'currency_ron',
        // Zero aici înseamnă „ieși pe zero", nu „nu s-a completat".
        zeroEsteRezultat: true,
        highlight: 'max',
        getValue: (car, exchangeRate) => {
          // `list_price` e în EURO, `total_cost` în LEI. Scăderea directă —
          // cum era scrisă — dădea un „profit" care nu însemna nimic.
          const listPriceRon = toRon(car.list_price, 'EUR', exchangeRate);
          if (listPriceRon == null || car.total_cost == null) return null;
          return Math.round(listPriceRon - car.total_cost);
        },
      },
      {
        key: 'margin_pct',
        label: 'Marjă',
        format: 'percent',
        getValue: (car, exchangeRate) => {
          const listPriceRon = toRon(car.list_price, 'EUR', exchangeRate);
          if (listPriceRon == null || car.total_cost == null || listPriceRon <= 0) return null;
          return Math.round(((listPriceRon - car.total_cost) / listPriceRon) * 100);
        },
        highlight: 'max',
      },
    ],
  },
  {
    title: 'Motor & Performanță',
    rows: [
      { key: 'horsepower', label: 'Putere', format: 'hp', highlight: 'max' },
      { key: 'engine_capacity_cc', label: 'Cilindree', format: 'cc' },
      { key: 'engine', label: 'Motor' },
      { key: 'fuel_type', label: 'Combustibil' },
      { key: 'fuel_economy', label: 'Consum' },
      { key: 'transmission', label: 'Transmisie' },
      { key: 'drivetrain', label: 'Tracțiune' },
      { key: 'co2_emissions', label: 'Emisii CO₂ (g/km)' },
      { key: 'emission_standard', label: 'Normă Poluare' },
    ],
  },
  {
    title: 'Caroserie & Confort',
    rows: [
      { key: 'body_type', label: 'Tip Caroserie' },
      { key: 'doors', label: 'Uși' },
      { key: 'seats', label: 'Locuri' },
      { key: 'color_exterior', label: 'Culoare Exterior' },
      { key: 'color_interior', label: 'Culoare Interior' },
      { key: 'color_type', label: 'Tip Vopsea' },
    ],
  },
  {
    title: 'Stare Vehicul',
    rows: [
      { key: 'mileage', label: 'Kilometraj', format: 'km', highlight: 'min' },
      { key: 'year', label: 'An Fabricație', format: 'year', highlight: 'max' },
      { key: 'vehicle_condition', label: 'Condiție' },
      { key: 'first_registration_date', label: 'Prima Înmatriculare', format: 'date' },
      { key: 'first_owner', label: 'Primul Proprietar', format: 'boolean' },
      { key: 'no_accident', label: 'Fără Accidente', format: 'boolean' },
      { key: 'service_book', label: 'Carte Service', format: 'boolean' },
      { key: 'right_hand_drive', label: 'Volan Dreapta', format: 'boolean' },
      { key: 'tuning', label: 'Tuning', format: 'boolean' },
    ],
  },
  {
    title: 'Garanție & Documente',
    rows: [
      { key: 'warranty_date', label: 'Garanție Până La', format: 'date' },
      { key: 'warranty_km', label: 'Garanție Km', format: 'km' },
      { key: 'itp_expiry_date', label: 'ITP Expiră', format: 'date' },
      { key: 'rca_expiry_date', label: 'RCA Expiră', format: 'date' },
      { key: 'registered_in_romania', label: 'Înmatriculat în România', format: 'boolean' },
    ],
  },
  {
    title: 'Identificare & Stoc',
    rows: [
      { key: 'stock_number', label: 'Nr. Stoc', agentOnly: true },
      { key: 'vin', label: 'VIN', agentOnly: true },
      { key: 'country_of_origin', label: 'Țară Origine' },
      { key: 'generation', label: 'Generație' },
      { key: 'trim', label: 'Versiune / Trim' },
      {
        key: 'days_in_stock',
        label: 'Zile pe Stoc',
        format: 'days',
        highlight: 'min',
        agentOnly: true,
        getValue: getDaysInStock,
      },
    ],
  },
];

// Cached formatters — avoid re-instantiation on every render
const fmtEur = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const fmtRon = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'RON',
  maximumFractionDigits: 0,
});
const fmtNum = new Intl.NumberFormat('ro-RO');

export const formatValue = (
  value: string | number | boolean | null | undefined,
  format?: ComparisonRow['format'],
  zeroEsteRezultat?: ComparisonRow['zeroEsteRezultat']
): string => {
  if (value === null || value === undefined || value === '') return '—';

  const numValue = Number(value);

  // Zero pe o SUMĂ înseamnă „necompletat", nu „costă zero" — aceeaşi regulă ca
  // în restul modulului. Se aplică doar sumelor: `0 km` (maşină nouă) şi
  // `0 zile pe stoc` (intrată azi) sunt cifre reale şi trebuie tipărite.
  const esteSuma = format === 'currency' || format === 'currency_ron';
  if (esteSuma && numValue === 0 && !zeroEsteRezultat) return '—';

  switch (format) {
    case 'currency':
      if (Number.isNaN(numValue)) return String(value);
      return fmtEur.format(numValue);
    case 'currency_ron':
      if (Number.isNaN(numValue)) return String(value);
      return fmtRon.format(numValue);
    case 'km':
      if (Number.isNaN(numValue)) return String(value);
      return `${fmtNum.format(numValue)} km`;
    case 'hp':
      return `${value} CP`;
    case 'cc':
      if (Number.isNaN(numValue)) return String(value);
      return `${fmtNum.format(numValue)} cm³`;
    case 'year':
      return String(value);
    case 'days':
      if (Number.isNaN(numValue)) return String(value);
      return `${numValue} zile`;
    case 'percent':
      if (Number.isNaN(numValue)) return String(value);
      return `${numValue}%`;
    case 'boolean':
      if (value === true || value === 'true' || value === 1) return 'Da';
      if (value === false || value === 'false' || value === 0) return 'Nu';
      return '—';
    case 'date': {
      if (typeof value !== 'string') return String(value);
      const d = parseISO(value);
      if (!isValid(d)) return String(value);
      return d.toLocaleDateString('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    default:
      return String(value);
  }
};

const TRANSLATIONS: Record<string, Record<string, string>> = {
  fuel_type: {
    diesel: 'Diesel',
    petrol: 'Benzină',
    hybrid: 'Hibrid',
    electric: 'Electric',
    lpg: 'GPL',
  },
  transmission: {
    automatic: 'Automată',
    manual: 'Manuală',
  },
  drivetrain: {
    fwd: 'Față (FWD)',
    rwd: 'Spate (RWD)',
    awd: 'Integrală (AWD)',
    '4wd': '4x4',
  },
  vehicle_condition: {
    new: 'Nou',
    used: 'Second-hand',
    certified: 'Certificat',
  },
  body_type: {
    sedan: 'Sedan',
    suv: 'SUV',
    hatchback: 'Hatchback',
    wagon: 'Break',
    coupe: 'Coupe',
    convertible: 'Cabrio',
    van: 'Van',
    pickup: 'Pickup',
  },
  color_type: {
    solid: 'Uni',
    metallic: 'Metalizat',
    matte: 'Mat',
    pearl: 'Perlat',
  },
};

export const getTranslatedValue = (key: string, value: string | null | undefined): string => {
  if (!value) return '—';
  return TRANSLATIONS[key]?.[String(value).toLowerCase()] || value;
};

export const isWinner = (
  value: number | null,
  allValues: (number | null)[],
  type: 'max' | 'min'
): boolean => {
  const validValues = allValues.filter((v): v is number => v !== null && !Number.isNaN(v));
  if (validValues.length < 2 || value === null) return false;

  if (type === 'max') return value === Math.max(...validValues);
  if (type === 'min') return value === Math.min(...validValues);
  return false;
};

/** Tooltips for technical terms */
export const JARGON_TOOLTIPS: Record<string, string> = {
  'Față (FWD)': 'Tracțiune pe punțile din față — consum mai mic, control bun pe asfalt',
  'Spate (RWD)': 'Tracțiune pe punțile din spate — dinamică sportivă, drift',
  'Integrală (AWD)': 'Tracțiune integrală permanentă — aderență pe orice suprafață',
  '4x4': 'Tracțiune integrală decuplabilă — off-road, teren accidentat',
  Automată: 'Cutie automată — schimbă vitezele fără intervenția șoferului',
  Manuală: 'Cutie manuală — schimbarea vitezelor se face cu ambreiajul',
  Diesel: 'Motor diesel — consum redus, cuplu mare, ideal distanțe lungi',
  Benzină: 'Motor pe benzină — răspuns imediat, întreținere mai ieftină',
  Hibrid: 'Combină motorul termic cu unul electric — economie în oraș',
  Electric: 'Propulsie 100% electrică — zero emisii, costuri mici de operare',
  GPL: 'Instalație GPL — cost combustibil redus la jumătate',
  Sedan: 'Caroserie clasică cu portbagaj separat',
  SUV: 'Sport Utility Vehicle — gardă mare, spațiu generos',
  Hatchback: 'Caroserie compactă cu hayon — ideal pentru oraș',
  Break: 'Variantă cu portbagaj extins — capacitate maximă de încărcare',
  Coupe: 'Caroserie sportivă cu 2 uși — design dinamic',
  Cabrio: 'Decapotabilă — plafon retractabil',
};

export const getCarValue = (
  car: Car,
  row: ComparisonRow,
  exchangeRate: number
): string | number | boolean | null => {
  if (row.getValue) {
    return row.getValue(car, exchangeRate);
  }
  return (car as Record<string, unknown>)[row.key] as string | number | boolean | null;
};

/** Filter sections/rows based on presentation mode */
export const getVisibleSections = (
  sections: ComparisonSection[],
  isClientMode: boolean
): ComparisonSection[] => {
  if (!isClientMode) return sections;

  return sections
    .filter((s) => !s.agentOnly)
    .map((s) => ({
      ...s,
      rows: s.rows.filter((r) => !r.agentOnly),
    }))
    .filter((s) => s.rows.length > 0);
};
