import type { LucideIcon } from 'lucide-react';
import { Car, ClipboardList, Wrench } from 'lucide-react';

export interface DocumentTemplate {
  id: string;
  name: string;
  description: string;
  icon: string; // emoji
  category: DocumentCategory;
}

export type DocumentCategory = 'vanzare_auto' | 'service' | 'test_drive' | 'generale';

export interface DocumentCategoryInfo {
  id: DocumentCategory;
  label: string;
  icon: LucideIcon;
  color: string;
}

export const DOCUMENT_CATEGORIES: DocumentCategoryInfo[] = [
  {
    id: 'vanzare_auto',
    label: 'Vânzare Auto',
    icon: Car,
    color: 'text-blue-600 bg-blue-100 dark:bg-blue-950',
  },
  {
    id: 'service',
    label: 'Service & Reparații',
    icon: Wrench,
    color: 'text-amber-600 bg-amber-100 dark:bg-amber-950',
  },
  {
    id: 'test_drive',
    label: 'Test Drive',
    icon: Car,
    color: 'text-cyan-600 bg-cyan-100 dark:bg-cyan-950',
  },
  {
    id: 'generale',
    label: 'Documente Generale',
    icon: ClipboardList,
    color: 'text-gray-600 bg-gray-100 dark:bg-gray-950',
  },
];

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  // Vânzare Auto (7)
  {
    id: 'antecontract',
    name: 'Antecontract Vânzare-Cumpărare',
    description: 'Rezervare vehicul înainte de finalizarea vânzării',
    icon: '📋',
    category: 'vanzare_auto',
  },
  {
    id: 'contract_vc',
    name: 'Contract Vânzare-Cumpărare',
    description: 'Contract final cu toate clauzele legale',
    icon: '📝',
    category: 'vanzare_auto',
  },
  {
    id: 'factura',
    name: 'Factură Fiscală',
    description: 'Factură cu TVA 19% — seria VD',
    icon: '🧾',
    category: 'vanzare_auto',
  },
  {
    id: 'chitanta',
    name: 'Chitanță de Plată',
    description: 'Dovadă plăți în numerar',
    icon: '💵',
    category: 'vanzare_auto',
  },
  {
    id: 'pvr',
    name: 'Proces Verbal Predare-Primire',
    description: 'Predare chei + documentație vehicul',
    icon: '🤝',
    category: 'vanzare_auto',
  },
  {
    id: 'garantie',
    name: 'Certificat de Garanție Comercială',
    description: 'Garanție comercială 12 luni / 20.000 km',
    icon: '🛡️',
    category: 'vanzare_auto',
  },
  {
    id: 'conformitate',
    name: 'Declarație de Conformitate',
    description: 'Vehiculul corespunde specificațiilor tehnice',
    icon: '✅',
    category: 'vanzare_auto',
  },
  // Service & Reparații (5)
  {
    id: 'deviz_antecalcul',
    name: 'Deviz Antecalcul Service',
    description: 'Estimare cost reparații/service',
    icon: '📊',
    category: 'service',
  },
  {
    id: 'bon_lucru',
    name: 'Bon de Lucru / Fișă Service',
    description: 'Detalii lucrări efectuate',
    icon: '🔧',
    category: 'service',
  },
  {
    id: 'deviz_final',
    name: 'Deviz Final & Factură Service',
    description: 'Factură finală service cu TVA',
    icon: '🧾',
    category: 'service',
  },
  {
    id: 'pvr_service',
    name: 'PV Predare-Primire Service',
    description: 'Predare vehicul după service',
    icon: '🤝',
    category: 'service',
  },
  {
    id: 'garantie_service',
    name: 'Garanție Lucrare Service',
    description: 'Garanție lucrări efectuate',
    icon: '🛡️',
    category: 'service',
  },
  // Test Drive (2)
  {
    id: 'acord_test_drive',
    name: 'Acord Test Drive',
    description: 'Acord de test drive cu clauze',
    icon: '🚗',
    category: 'test_drive',
  },
  {
    id: 'buletin_verificare',
    name: 'Buletin Verificare Pre/Post',
    description: 'Verificare stare vehicul pre și post test',
    icon: '📋',
    category: 'test_drive',
  },
  // Documente Generale (3)
  {
    id: 'fisa_tehnica',
    name: 'Fișă Tehnică Vehicul',
    description: 'Specificații tehnice complete',
    icon: '📄',
    category: 'generale',
  },
  {
    id: 'cerere_finantare',
    name: 'Cerere de Finanțare',
    description: 'Formular credit/leasing',
    icon: '🏦',
    category: 'generale',
  },
  {
    id: 'procura',
    name: 'Procură pentru Înmatriculare',
    description: 'Împuternicire notarială',
    icon: '📜',
    category: 'generale',
  },
];

export const getTemplatesByCategory = (category: DocumentCategory) =>
  DOCUMENT_TEMPLATES.filter((t) => t.category === category);

export interface TemplateData {
  dealership: {
    company_name: string;
    cui: string;
    reg_commerce: string | null;
    address: string | null;
    city: string | null;
    county: string | null;
    phone: string | null;
    email: string;
    iban: string | null;
    bank_name: string | null;
  };
  customer: {
    name: string;
    type: string;
    cnp: string | null;
    cui: string | null;
    /** @deprecated kept for backward compat */
    cnp_cui?: string | null;
    id_series: string | null;
    id_number: string | null;
    address: string;
    phone: string;
    email: string;
  };
  car: {
    make: string;
    model: string;
    year: number;
    vin: string;
    engine: string | null;
    mileage: number | null;
    color: string | null;
    fuel_type: string | null;
    transmission: string | null;
  };
  contract: {
    contract_number: string;
    sale_price: number;
    payment_method: string | null;
    signed_date: string | null;
  };
  agentName: string;
}

const formatDate = (date?: string | null) => {
  if (!date) return new Date().toLocaleDateString('ro-RO');
  return new Date(date).toLocaleDateString('ro-RO');
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'EUR' }).format(value);

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Numerar',
  bank_transfer: 'Transfer Bancar',
  financing: 'Finanțare',
  leasing: 'Leasing',
  rate: 'Rate',
  credit_bancar: 'Credit Bancar',
  rate_dealer: 'Rate Dealer',
};

export function generateTemplateHtml(templateId: string, data: TemplateData): string {
  const { dealership: d, customer: c, car, contract: ct, agentName } = data;
  const today = formatDate(ct.signed_date);
  const priceWithoutVAT = ct.sale_price / 1.19;
  const vatAmount = ct.sale_price - priceWithoutVAT;

  const headerHtml = `
    <div style="text-align:center;margin-bottom:24px;">
      <h2 style="margin:0;font-size:18px;font-weight:700;">${d.company_name}</h2>
      <p style="margin:4px 0;font-size:12px;color:#666;">CUI: ${d.cui} | Reg. Com.: ${d.reg_commerce || '-'}</p>
      <p style="margin:2px 0;font-size:12px;color:#666;">${d.address || ''}, ${d.city || ''}, ${d.county || ''}</p>
      <p style="margin:2px 0;font-size:12px;color:#666;">Tel: ${d.phone || '-'} | Email: ${d.email}</p>
      ${d.iban ? `<p style="margin:2px 0;font-size:12px;color:#666;">IBAN: ${d.iban} | Banca: ${d.bank_name || '-'}</p>` : ''}
    </div>
  `;

  const sellerBuyerHtml = `
    <div style="display:flex;gap:24px;margin:16px 0;">
      <div style="flex:1;border:1px solid #e5e7eb;border-radius:6px;padding:12px;">
        <h4 style="margin:0 0 8px;font-size:13px;font-weight:600;color:#374151;">VÂNZĂTOR</h4>
        <p style="margin:2px 0;font-size:12px;">${d.company_name}</p>
        <p style="margin:2px 0;font-size:12px;">CUI: ${d.cui}</p>
        <p style="margin:2px 0;font-size:12px;">${d.address || ''}, ${d.city || ''}</p>
        <p style="margin:2px 0;font-size:12px;">Reprezentant: ${agentName}</p>
      </div>
      <div style="flex:1;border:1px solid #e5e7eb;border-radius:6px;padding:12px;">
        <h4 style="margin:0 0 8px;font-size:13px;font-weight:600;color:#374151;">CUMPĂRĂTOR</h4>
        <p style="margin:2px 0;font-size:12px;">${c.name}</p>
        <p style="margin:2px 0;font-size:12px;">${c.type === 'business' ? 'CUI' : 'CNP'}: ${(c.type === 'business' ? c.cui : c.cnp) || '-'}</p>
        ${c.type === 'individual' ? `<p style="margin:2px 0;font-size:12px;">CI: ${c.id_series || ''} ${c.id_number || ''}</p>` : ''}
        <p style="margin:2px 0;font-size:12px;">${c.address}</p>
        <p style="margin:2px 0;font-size:12px;">Tel: ${c.phone} | Email: ${c.email}</p>
      </div>
    </div>
  `;

  const carInfoHtml = `
    <div style="border:1px solid #e5e7eb;border-radius:6px;padding:12px;margin:16px 0;">
      <h4 style="margin:0 0 8px;font-size:13px;font-weight:600;color:#374151;">OBIECTUL CONTRACTULUI - VEHICUL</h4>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
        <p style="margin:2px 0;font-size:12px;">Marca/Model: <strong>${car.make} ${car.model}</strong></p>
        <p style="margin:2px 0;font-size:12px;">An fabricație: <strong>${car.year}</strong></p>
        <p style="margin:2px 0;font-size:12px;">VIN: <strong>${car.vin}</strong></p>
        <p style="margin:2px 0;font-size:12px;">Motor: <strong>${car.engine || '-'}</strong></p>
        <p style="margin:2px 0;font-size:12px;">Kilometraj: <strong>${car.mileage?.toLocaleString('ro-RO') || '-'} km</strong></p>
        <p style="margin:2px 0;font-size:12px;">Culoare: <strong>${car.color || '-'}</strong></p>
        <p style="margin:2px 0;font-size:12px;">Combustibil: <strong>${car.fuel_type || '-'}</strong></p>
        <p style="margin:2px 0;font-size:12px;">Transmisie: <strong>${car.transmission || '-'}</strong></p>
      </div>
    </div>
  `;

  const priceHtml = `
    <div style="border:1px solid #e5e7eb;border-radius:6px;padding:12px;margin:16px 0;">
      <h4 style="margin:0 0 8px;font-size:13px;font-weight:600;color:#374151;">INFORMAȚII FINANCIARE</h4>
      <p style="margin:2px 0;font-size:12px;">Preț fără TVA: <strong>${formatCurrency(priceWithoutVAT)}</strong></p>
      <p style="margin:2px 0;font-size:12px;">TVA 19%: <strong>${formatCurrency(vatAmount)}</strong></p>
      <p style="margin:4px 0;font-size:14px;font-weight:700;">TOTAL cu TVA: ${formatCurrency(ct.sale_price)}</p>
      <p style="margin:2px 0;font-size:12px;">Modalitate plată: <strong>${PAYMENT_LABELS[ct.payment_method || ''] || ct.payment_method || 'Numerar'}</strong></p>
    </div>
  `;

  const signaturesHtml = `
    <div style="display:flex;justify-content:space-between;margin-top:48px;padding-top:16px;">
      <div style="text-align:center;">
        <p style="font-size:12px;font-weight:600;">VÂNZĂTOR</p>
        <p style="font-size:12px;">${d.company_name}</p>
        <p style="font-size:12px;">prin ${agentName}</p>
        <div style="margin-top:32px;border-top:1px solid #000;width:180px;"></div>
        <p style="font-size:10px;color:#666;">(semnătura și ștampila)</p>
      </div>
      <div style="text-align:center;">
        <p style="font-size:12px;font-weight:600;">CUMPĂRĂTOR</p>
        <p style="font-size:12px;">${c.name}</p>
        <div style="margin-top:48px;border-top:1px solid #000;width:180px;"></div>
        <p style="font-size:10px;color:#666;">(semnătura)</p>
      </div>
    </div>
  `;

  switch (templateId) {
    case 'antecontract':
      return `
        ${headerHtml}
        <h3 style="text-align:center;font-size:16px;margin:24px 0;">ANTECONTRACT DE VÂNZARE-CUMPĂRARE</h3>
        <p style="text-align:center;font-size:12px;color:#666;">Nr. ${ct.contract_number} din ${today}</p>
        ${sellerBuyerHtml}
        ${carInfoHtml}
        ${priceHtml}
        <div style="margin:16px 0;">
          <h4 style="font-size:13px;font-weight:600;">Art. 1 - Obiectul antecontractului</h4>
          <p style="font-size:12px;line-height:1.6;">Prin prezentul antecontract, Vânzătorul se obligă să vândă, iar Cumpărătorul se obligă să cumpere vehiculul descris mai sus, în condițiile stabilite de comun acord.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 2 - Prețul și modalitatea de plată</h4>
          <p style="font-size:12px;line-height:1.6;">Prețul total convenit este de ${formatCurrency(ct.sale_price)} (inclusiv TVA 19%). Plata se va efectua prin ${PAYMENT_LABELS[ct.payment_method || ''] || 'numerar'}.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 3 - Termenul de finalizare</h4>
          <p style="font-size:12px;line-height:1.6;">Părțile se obligă să încheie contractul de vânzare-cumpărare în termen de 30 de zile calendaristice de la data semnării prezentului antecontract.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 4 - Clauze speciale</h4>
          <p style="font-size:12px;line-height:1.6;">Vehiculul va fi predat în starea tehnică constatată la data semnării antecontractului, cu toate documentele aferente (carte de identitate vehicul, certificat de înmatriculare, etc.).</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 5 - Penalități</h4>
          <p style="font-size:12px;line-height:1.6;">În cazul în care una dintre părți renunță la tranzacție, aceasta va datora celeilalte părți daune în cuantum de 10% din prețul vehiculului.</p>
        </div>
        ${signaturesHtml}
      `;

    case 'contract_vc':
      return `
        ${headerHtml}
        <h3 style="text-align:center;font-size:16px;margin:24px 0;">CONTRACT DE VÂNZARE-CUMPĂRARE</h3>
        <p style="text-align:center;font-size:12px;color:#666;">Nr. ${ct.contract_number} din ${today}</p>
        ${sellerBuyerHtml}
        ${carInfoHtml}
        ${priceHtml}
        <div style="margin:16px 0;">
          <h4 style="font-size:13px;font-weight:600;">Art. 1 - Obiectul contractului</h4>
          <p style="font-size:12px;line-height:1.6;">Vânzătorul vinde și transmite dreptul de proprietate, iar Cumpărătorul cumpără și primește vehiculul identificat mai sus, liber de orice sarcini.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 2 - Prețul și plata</h4>
          <p style="font-size:12px;line-height:1.6;">Prețul total al vehiculului este de ${formatCurrency(ct.sale_price)} (inclusiv TVA). Plata se efectuează prin ${PAYMENT_LABELS[ct.payment_method || ''] || 'numerar'} la data semnării prezentului contract.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 3 - Predarea vehiculului</h4>
          <p style="font-size:12px;line-height:1.6;">Predarea vehiculului se face la sediul Vânzătorului, pe baza unui Proces Verbal de Predare-Primire, care face parte integrantă din prezentul contract.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 4 - Garanția</h4>
          <p style="font-size:12px;line-height:1.6;">Vânzătorul garantează că vehiculul nu face obiectul vreunui litigiu, nu este gajat sau sechestrat. Garanția comercială acordată este de 12 luni sau 20.000 km, conform certificatului de garanție emis separat.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 5 - Obligațiile Vânzătorului</h4>
          <p style="font-size:12px;line-height:1.6;">a) Să predea vehiculul în starea tehnică descrisă;<br/>b) Să predea toate documentele aferente vehiculului;<br/>c) Să asigure asistență la înmatriculare.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 6 - Obligațiile Cumpărătorului</h4>
          <p style="font-size:12px;line-height:1.6;">a) Să achite integral prețul convenit;<br/>b) Să preia vehiculul la termenul stabilit;<br/>c) Să efectueze formalitățile de înmatriculare în termen de 30 de zile.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Art. 7 - Litigii</h4>
          <p style="font-size:12px;line-height:1.6;">Eventualele litigii se vor soluționa pe cale amiabilă, iar în caz de imposibilitate, de instanțele judecătorești competente.</p>
        </div>
        ${signaturesHtml}
      `;

    case 'factura':
      return `
        ${headerHtml}
        <h3 style="text-align:center;font-size:16px;margin:24px 0;">FACTURĂ FISCALĂ</h3>
        <p style="text-align:center;font-size:12px;color:#666;">Nr. ${ct.contract_number} din ${today}</p>
        ${sellerBuyerHtml}
        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:12px;">
          <thead>
            <tr style="background:#f3f4f6;">
              <th style="border:1px solid #d1d5db;padding:8px;text-align:left;">Nr.</th>
              <th style="border:1px solid #d1d5db;padding:8px;text-align:left;">Descriere</th>
              <th style="border:1px solid #d1d5db;padding:8px;text-align:right;">Cant.</th>
              <th style="border:1px solid #d1d5db;padding:8px;text-align:right;">Preț unit. (fără TVA)</th>
              <th style="border:1px solid #d1d5db;padding:8px;text-align:right;">TVA 19%</th>
              <th style="border:1px solid #d1d5db;padding:8px;text-align:right;">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="border:1px solid #d1d5db;padding:8px;">1</td>
              <td style="border:1px solid #d1d5db;padding:8px;">${car.make} ${car.model} ${car.year}<br/>VIN: ${car.vin}</td>
              <td style="border:1px solid #d1d5db;padding:8px;text-align:right;">1</td>
              <td style="border:1px solid #d1d5db;padding:8px;text-align:right;">${formatCurrency(priceWithoutVAT)}</td>
              <td style="border:1px solid #d1d5db;padding:8px;text-align:right;">${formatCurrency(vatAmount)}</td>
              <td style="border:1px solid #d1d5db;padding:8px;text-align:right;">${formatCurrency(ct.sale_price)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr style="font-weight:bold;">
              <td colspan="4" style="border:1px solid #d1d5db;padding:8px;text-align:right;">TOTAL</td>
              <td style="border:1px solid #d1d5db;padding:8px;text-align:right;">${formatCurrency(vatAmount)}</td>
              <td style="border:1px solid #d1d5db;padding:8px;text-align:right;">${formatCurrency(ct.sale_price)}</td>
            </tr>
          </tfoot>
        </table>
        <p style="font-size:12px;margin-top:16px;">Modalitate plată: <strong>${PAYMENT_LABELS[ct.payment_method || ''] || 'Numerar'}</strong></p>
        ${signaturesHtml}
      `;

    case 'chitanta':
      return `
        ${headerHtml}
        <h3 style="text-align:center;font-size:16px;margin:24px 0;">CHITANȚĂ DE PLATĂ</h3>
        <p style="text-align:center;font-size:12px;color:#666;">Nr. ${ct.contract_number} din ${today}</p>
        <div style="margin:24px 0;font-size:12px;line-height:1.8;">
          <p>Am primit de la <strong>${c.name}</strong>, ${c.type === 'business' ? 'CUI' : 'CNP'}: <strong>${(c.type === 'business' ? c.cui : c.cnp) || '-'}</strong>, cu domiciliul/sediul în <strong>${c.address}</strong>,</p>
          <p>suma de <strong>${formatCurrency(ct.sale_price)}</strong> (${ct.sale_price > 0 ? 'inclusiv TVA 19%' : '-'}),</p>
          <p>reprezentând contravaloarea vehiculului <strong>${car.make} ${car.model} ${car.year}</strong>, VIN: <strong>${car.vin}</strong>,</p>
          <p>conform contractului de vânzare-cumpărare nr. <strong>${ct.contract_number}</strong>.</p>
          <p style="margin-top:16px;">Plata a fost efectuată prin: <strong>${PAYMENT_LABELS[ct.payment_method || ''] || 'Numerar'}</strong>.</p>
        </div>
        ${signaturesHtml}
      `;

    case 'pvr':
      return `
        ${headerHtml}
        <h3 style="text-align:center;font-size:16px;margin:24px 0;">PROCES VERBAL DE PREDARE-PRIMIRE</h3>
        <p style="text-align:center;font-size:12px;color:#666;">Nr. ${ct.contract_number} din ${today}</p>
        ${sellerBuyerHtml}
        <div style="margin:16px 0;font-size:12px;line-height:1.6;">
          <p>Subsemnații, reprezentanți ai părților menționate mai sus, am procedat la predarea-primirea vehiculului:</p>
        </div>
        ${carInfoHtml}
        <div style="margin:16px 0;">
          <h4 style="font-size:13px;font-weight:600;">Documente predate:</h4>
          <ul style="font-size:12px;line-height:1.8;">
            <li>Cartea de identitate a vehiculului (CIV) - seria: _____________</li>
            <li>Certificat de înmatriculare</li>
            <li>Contract de vânzare-cumpărare nr. ${ct.contract_number}</li>
            <li>Factură fiscală</li>
            <li>Certificat de garanție comercială</li>
            <li>Manual utilizare</li>
            <li>Cheie principală: ☐ Da ☐ Nu</li>
            <li>Cheie rezervă: ☐ Da ☐ Nu</li>
          </ul>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Starea vehiculului la predare:</h4>
          <ul style="font-size:12px;line-height:1.8;">
            <li>Kilometraj: ${car.mileage?.toLocaleString('ro-RO') || '_______'} km</li>
            <li>Nivel combustibil: _______</li>
            <li>Stare caroserie: Conform / Observații: _______</li>
            <li>Stare interior: Conform / Observații: _______</li>
          </ul>

          <p style="font-size:12px;margin-top:16px;">Cumpărătorul declară că a verificat vehiculul și îl acceptă în starea prezentată.</p>
        </div>
        ${signaturesHtml}
      `;

    case 'garantie':
      return `
        ${headerHtml}
        <h3 style="text-align:center;font-size:16px;margin:24px 0;">CERTIFICAT DE GARANȚIE COMERCIALĂ</h3>
        <p style="text-align:center;font-size:12px;color:#666;">Nr. ${ct.contract_number} din ${today}</p>
        ${carInfoHtml}
        <div style="margin:16px 0;font-size:12px;line-height:1.6;">
          <p><strong>${d.company_name}</strong> acordă prezenta garanție comercială pentru vehiculul descris mai sus, conform următoarelor condiții:</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:16px;">Perioada de garanție</h4>
          <p>12 (douăsprezece) luni sau 20.000 km (ce survine primul), de la data predării vehiculului.</p>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Garanția acoperă:</h4>
          <ul>
            <li>Motor și componentele interne</li>
            <li>Cutie de viteze</li>
            <li>Sistem de direcție</li>
            <li>Sistem de frânare</li>
            <li>Instalație electrică principală</li>
          </ul>

          <h4 style="font-size:13px;font-weight:600;margin-top:12px;">Garanția NU acoperă:</h4>
          <ul>
            <li>Piese de uzură (plăcuțe frână, discuri, ambreiaj, curele)</li>
            <li>Defecte cauzate de utilizare necorespunzătoare</li>
            <li>Modificări neautorizate ale vehiculului</li>
            <li>Daune cauzate de accidente</li>
          </ul>

          <p style="margin-top:16px;">Beneficiar: <strong>${c.name}</strong></p>
          <p>Data predării: <strong>${today}</strong></p>
          <p>Kilometraj la predare: <strong>${car.mileage?.toLocaleString('ro-RO') || '-'} km</strong></p>
        </div>
        ${signaturesHtml}
      `;

    case 'conformitate':
      return `
        ${headerHtml}
        <h3 style="text-align:center;font-size:16px;margin:24px 0;">DECLARAȚIE DE CONFORMITATE</h3>
        <p style="text-align:center;font-size:12px;color:#666;">Nr. ${ct.contract_number} din ${today}</p>
        <div style="margin:24px 0;font-size:12px;line-height:1.8;">
          <p>Subscrisa <strong>${d.company_name}</strong>, cu sediul în ${d.address || ''}, ${d.city || ''}, ${d.county || ''}, CUI: ${d.cui}, prin reprezentant <strong>${agentName}</strong>,</p>
          <p>declarăm pe propria răspundere că vehiculul:</p>
        </div>
        ${carInfoHtml}
        <div style="margin:16px 0;font-size:12px;line-height:1.8;">
          <p>corespunde specificațiilor tehnice menționate și este liber de orice vicii ascunse cunoscute la data vânzării.</p>
          <p style="margin-top:12px;">Vehiculul a fost verificat tehnic și se află în stare de funcționare corespunzătoare.</p>
          <p style="margin-top:12px;">Prezenta declarație a fost întocmită în 2 (două) exemplare, câte unul pentru fiecare parte.</p>
        </div>
        ${signaturesHtml}
      `;

    // Stubs for remaining templates
    default:
      return `
        ${headerHtml}
        <h3 style="text-align:center;font-size:16px;margin:24px 0;">${DOCUMENT_TEMPLATES.find((t) => t.id === templateId)?.name?.toUpperCase() || 'DOCUMENT'}</h3>
        <p style="text-align:center;font-size:12px;color:#666;">Nr. ${ct.contract_number} din ${today}</p>
        ${sellerBuyerHtml}
        ${carInfoHtml}
        <div style="margin:24px 0;font-size:12px;line-height:1.6;padding:24px;border:2px dashed #d1d5db;border-radius:6px;text-align:center;color:#9ca3af;">
          <p style="font-size:14px;font-weight:600;">Conținutul documentului va fi generat aici</p>
          <p>Selectează documentul și editează conținutul direct în preview.</p>
        </div>
        ${signaturesHtml}
      `;
  }
}
