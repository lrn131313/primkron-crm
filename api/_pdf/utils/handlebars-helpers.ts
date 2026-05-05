import Handlebars from 'handlebars';

const MONTHS_RO = [
  'ianuarie',
  'februarie',
  'martie',
  'aprilie',
  'mai',
  'iunie',
  'iulie',
  'august',
  'septembrie',
  'octombrie',
  'noiembrie',
  'decembrie',
];

export function registerHelpers() {
  Handlebars.registerHelper('formatDate', (dateStr: string | null) => {
    if (!dateStr) return '_______________';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return `${d.getDate().toString().padStart(2, '0')} ${MONTHS_RO[d.getMonth()]} ${d.getFullYear()}`;
  });

  Handlebars.registerHelper('formatDateShort', (dateStr: string | null) => {
    if (!dateStr) return '__.__.____';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;
  });

  Handlebars.registerHelper('formatCurrency', (amount: number | null) => {
    if (amount == null) return '0';
    return new Intl.NumberFormat('ro-RO', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  });

  Handlebars.registerHelper('or', (value: unknown, fallback: string) => {
    if (value == null || value === '') return typeof fallback === 'string' ? fallback : '-';
    return String(value);
  });

  Handlebars.registerHelper(
    'ifEq',
    function (this: unknown, a: unknown, b: unknown, options: Handlebars.HelperOptions) {
      return a === b ? options.fn(this) : options.inverse(this);
    }
  );

  Handlebars.registerHelper('translateFuel', (fuel: string | null) => {
    const map: Record<string, string> = {
      diesel: 'Diesel',
      petrol: 'Benzină',
      electric: 'Electric',
      hybrid: 'Hibrid',
      lpg: 'GPL',
      cng: 'GNC',
    };
    return fuel ? map[fuel] || fuel : '-';
  });

  Handlebars.registerHelper('translateTransmission', (t: string | null) => {
    const map: Record<string, string> = { manual: 'Manuală', automatic: 'Automată' };
    return t ? map[t] || t : '-';
  });

  Handlebars.registerHelper('translateDrivetrain', (d: string | null) => {
    const map: Record<string, string> = { fwd: 'Față', rwd: 'Spate', awd: '4x4', '4wd': '4x4' };
    return d ? map[d] || d : '-';
  });

  Handlebars.registerHelper('checked', (value: boolean) => (value ? 'checked' : ''));

  Handlebars.registerHelper('add', (a: number | null, b: number | null) => {
    return (a ?? 0) + (b ?? 0);
  });

  Handlebars.registerHelper('translatePaymentMethod', (p: string | null) => {
    const map: Record<string, string> = {
      cash: 'Numerar',
      bank_transfer: 'Transfer bancar',
      financing: 'Finanțare',
      leasing: 'Leasing',
    };
    return p ? map[p.toLowerCase()] || p : '_______________';
  });

  Handlebars.registerHelper('customerPrefix', (customer: Record<string, string | null>) => {
    if (!customer) return 'Dl./Dna. ';
    if (customer.customer_type === 'business') return 'firma ';
    const cnp = customer.cnp;
    if (cnp && (cnp.startsWith('1') || cnp.startsWith('5'))) return 'Dl. ';
    if (cnp && (cnp.startsWith('2') || cnp.startsWith('6') || cnp.startsWith('8'))) return 'Dna. ';
    return 'Dl./Dna. ';
  });

  Handlebars.registerHelper('customerSuffix', (customer: Record<string, string | null>) => {
    if (!customer) return '';
    if (customer.customer_type === 'business') return 'a';
    const cnp = customer.cnp;
    if (cnp && (cnp.startsWith('2') || cnp.startsWith('6') || cnp.startsWith('8'))) return 'a';
    return '';
  });

  Handlebars.registerHelper('customerDisplayName', (customer: Record<string, string | null>) => {
    if (!customer) return '_______________';
    if (customer.customer_type === 'business') return customer.company_name || '_______________';
    const name = [customer.last_name, customer.first_name].filter(Boolean).join(' ');
    return name || '_______________';
  });

  Handlebars.registerHelper('formatAddress', (data: Record<string, string | null>) => {
    if (!data) return '_______________';
    const parts: string[] = [];
    if (data.street) {
      let streetPart = `Str. ${data.street}`;
      if (data.street_number) streetPart += `, Nr. ${data.street_number}`;
      if (data.building) streetPart += `, Bl. ${data.building}`;
      if (data.staircase) streetPart += `, Sc. ${data.staircase}`;
      if (data.floor) streetPart += `, Et. ${data.floor}`;
      if (data.apartment) streetPart += `, Ap. ${data.apartment}`;
      parts.push(streetPart);
    }
    if (data.city) parts.push(data.city);
    if (data.county) parts.push(`Jud. ${data.county}`);
    if (data.postal_code) parts.push(`Cod poștal ${data.postal_code}`);
    return parts.join(', ') || '_______________';
  });
}
