import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { PAGE_MARGINS, PDF_STYLES } from '../pdfConfig';
import type { PdfCarData, PdfCustomerData, PdfDealershipData, PdfSaleData } from '../types';
import {
  formatAddress,
  formatCurrency,
  formatRomanianDateShort,
  or,
  translateFuelType,
  translatePaymentMethod,
  translateTransmission,
} from '../utils/formatters';

function buildHeader(logoBase64: string | null): Content[] {
  const items: Content[] = [];

  if (logoBase64) {
    items.push({
      image: logoBase64,
      width: 120,
      alignment: 'center' as const,
      margin: [0, 0, 0, 12] as [number, number, number, number],
    } as unknown as Content);
  }

  items.push({
    text: 'PROCES VERBAL DE PREDARE-PRIMIRE',
    style: 'contractTitle',
    margin: [0, 0, 0, 4] as [number, number, number, number],
  });

  return items;
}

function buildSubtitle(sale: PdfSaleData): Content {
  const date = formatRomanianDateShort(sale.delivery_date || sale.created_at);
  return {
    text: `Data: ${date}`,
    style: 'contractSubtitle',
    margin: [0, 0, 0, 20] as [number, number, number, number],
  };
}

function buildPartiesSection(
  dealership: PdfDealershipData,
  customer: PdfCustomerData,
  agentName: string
): Content[] {
  const dealershipAddress = [
    dealership.city,
    dealership.address ? dealership.address : null,
    dealership.county ? `Jud. ${dealership.county}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const customerName =
    customer.customer_type === 'business'
      ? customer.company_name || '_______________'
      : `${or(customer.last_name, '')} ${or(customer.first_name, '')}`.trim() || '_______________';

  const customerAddress = formatAddress(customer);

  const sellerContent: Content = {
    text: [
      { text: '1. VÂNZĂTOR (Predător):\n', bold: true, fontSize: 11 },
      { text: 'Societatea: ', bold: true },
      `${or(dealership.company_name)}\n`,
      `CUI: ${or(dealership.cui)}\n`,
      dealership.reg_commerce ? `Reg. Com.: ${dealership.reg_commerce}\n` : '',
      `Sediu: ${dealershipAddress}\n`,
      dealership.phone ? `Tel: ${dealership.phone}\n` : '',
      `Reprezentant: ${agentName}\n`,
    ],
    style: 'body',
    margin: [0, 0, 0, 12] as [number, number, number, number],
  };

  const buyerContent: Content = {
    text: [
      { text: '2. CUMPĂRĂTOR (Primitor):\n', bold: true, fontSize: 11 },
      customer.customer_type === 'business'
        ? { text: 'Societatea: ', bold: true }
        : { text: 'Dl./Dna.: ', bold: true },
      `${customerName}\n`,
      customer.customer_type === 'business'
        ? `CUI: ${or(customer.cui)}\n`
        : `CNP: ${or(customer.cnp)}\n`,
      customer.customer_type === 'business' && customer.reg_commerce
        ? `Reg. Com.: ${customer.reg_commerce}\n`
        : '',
      (() => {
        const repName = [customer.representative_first_name, customer.representative_last_name]
          .filter(Boolean)
          .join(' ');
        return customer.customer_type === 'business' && repName ? `Reprezentant: ${repName}\n` : '';
      })(),
      customer.customer_type === 'business' &&
      (customer.representative_id_series || customer.representative_id_number)
        ? `CI Reprezentant: seria ${customer.representative_id_series || '___'} nr. ${customer.representative_id_number || '______'}\n`
        : '',
      customer.id_series ? `CI seria ${customer.id_series} nr. ${or(customer.id_number)}\n` : '',
      `Adresa: ${customerAddress}\n`,
      `Tel: ${or(customer.phone)}\n`,
      customer.email ? `Email: ${customer.email}\n` : '',
    ],
    style: 'body',
    margin: [0, 0, 0, 16] as [number, number, number, number],
  };

  return [sellerContent, buyerContent];
}

function buildCarSection(car: PdfCarData): Content {
  const tableBody: Content[][] = [
    [
      { text: 'Caracteristică', style: 'tableHeader' },
      { text: 'Detalii', style: 'tableHeader' },
    ],
    ['Marcă', or(car.make)],
    ['Model', or(car.model)],
    ['An fabricație', String(car.year)],
    ['Serie șasiu (VIN)', or(car.vin)],
  ];

  if (car.engine_serial) tableBody.push(['Serie motor', car.engine_serial]);
  if (car.engine_capacity_cc)
    tableBody.push(['Capacitate cilindrică', `${car.engine_capacity_cc} cmc`]);
  if (car.horsepower) tableBody.push(['Putere', `${car.horsepower} CP`]);
  if (car.fuel_type) tableBody.push(['Combustibil', translateFuelType(car.fuel_type)]);
  if (car.transmission) tableBody.push(['Transmisie', translateTransmission(car.transmission)]);
  if (car.color_exterior) tableBody.push(['Culoare', car.color_exterior]);
  if (car.mileage != null)
    tableBody.push(['Kilometraj la predare', `${car.mileage.toLocaleString('ro-RO')} km`]);
  if (car.num_keys) tableBody.push(['Număr chei predate', String(car.num_keys)]);
  if (car.civ_series) tableBody.push(['Serie CIV', car.civ_series]);

  return {
    stack: [
      {
        text: '3. OBIECTUL PREDĂRII-PRIMIRII',
        style: 'chapterTitle',
        margin: [0, 0, 0, 8] as [number, number, number, number],
      },
      {
        text: 'Autovehiculul cu următoarele caracteristici:',
        style: 'body',
        margin: [0, 0, 0, 6] as [number, number, number, number],
      },
      {
        table: {
          headerRows: 1,
          widths: ['40%', '60%'],
          body: tableBody,
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => '#d1d5db',
          vLineColor: () => '#d1d5db',
          paddingLeft: () => 6,
          paddingRight: () => 6,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
        margin: [0, 0, 0, 16] as [number, number, number, number],
      },
    ],
  };
}

function buildSaleSection(sale: PdfSaleData): Content {
  const rows: string[][] = [['Preț vânzare', `${formatCurrency(sale.sale_price)} RON`]];
  if (sale.discount_amount && sale.discount_amount > 0) {
    rows.push(['Discount aplicat', `${formatCurrency(sale.discount_amount)} RON`]);
  }
  rows.push(['Total achitat', `${formatCurrency(sale.total_paid)} RON`]);
  if (sale.remaining_amount && sale.remaining_amount > 0) {
    rows.push(['Rest de plată', `${formatCurrency(sale.remaining_amount)} RON`]);
  }
  rows.push(['Metodă plată', translatePaymentMethod(sale.payment_method)]);

  return {
    stack: [
      {
        text: '4. CONDIȚII FINANCIARE',
        style: 'chapterTitle',
        margin: [0, 0, 0, 8] as [number, number, number, number],
      },
      {
        table: {
          widths: ['40%', '60%'],
          body: rows.map((r) => [
            { text: r[0], fontSize: 10, bold: true },
            { text: r[1], fontSize: 10 },
          ]),
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => '#d1d5db',
          vLineColor: () => '#d1d5db',
          paddingLeft: () => 6,
          paddingRight: () => 6,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
        margin: [0, 0, 0, 16] as [number, number, number, number],
      },
    ],
  };
}

function buildChecklistSection(sale: PdfSaleData): Content {
  const items = [
    { label: 'PDI (Pre-Delivery Inspection)', done: sale.pdi_done },
    { label: 'Detailing', done: sale.detailing_done },
    { label: 'RCA emis', done: sale.rca_issued },
    { label: 'Factură emisă', done: sale.invoice_issued },
    { label: 'Numere înmatriculate', done: sale.plates_done },
    { label: 'Proces verbal semnat', done: sale.handover_signed },
  ];

  const checklistRows: Content[][] = items.map((item) => [
    {
      text: item.done ? 'DA' : 'NU',
      fontSize: 10,
      bold: true,
      color: item.done ? '#16a34a' : '#dc2626',
      alignment: 'center' as const,
    },
    { text: item.label, fontSize: 10 },
  ]);

  return {
    stack: [
      {
        text: '5. STARE PREDARE',
        style: 'chapterTitle',
        margin: [0, 0, 0, 8] as [number, number, number, number],
      },
      {
        table: {
          widths: [40, '*'],
          body: checklistRows,
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => '#d1d5db',
          vLineColor: () => '#d1d5db',
          paddingLeft: () => 6,
          paddingRight: () => 6,
          paddingTop: () => 3,
          paddingBottom: () => 3,
        },
        margin: [0, 0, 0, 16] as [number, number, number, number],
      },
    ],
  };
}

function buildEquipmentSection(car: PdfCarData): Content[] {
  if (!car.features?.length) return [];

  return [
    {
      text: '6. DOTĂRI / ECHIPAMENTE PREDATE',
      style: 'chapterTitle',
      margin: [0, 0, 0, 8] as [number, number, number, number],
    },
    {
      ul: car.features,
      fontSize: 10,
      lineHeight: 1.3,
      margin: [20, 0, 0, 16] as [number, number, number, number],
    },
  ];
}

function buildLegalSection(): Content {
  const sectionNumber = '7';
  return {
    stack: [
      {
        text: `${sectionNumber}. DECLARAȚII ȘI CONFIRMĂRI`,
        style: 'chapterTitle',
        margin: [0, 0, 0, 8] as [number, number, number, number],
      },
      {
        text: [
          'Prin semnarea prezentului proces verbal, părțile confirmă următoarele:\n\n',
          '• Autovehiculul a fost predat/primit în starea descrisă mai sus.\n',
          '• Cumpărătorul a verificat starea tehnică și estetică a autovehiculului și nu are obiecții.\n',
          '• Toate documentele aferente autovehiculului au fost predate (carte de identitate vehicul, certificat de înmatriculare, chei, manual utilizare — după caz).\n',
          '• Cumpărătorul a fost informat cu privire la condițiile de garanție aplicabile.\n',
          '• Prezentul proces verbal a fost întocmit în 2 (două) exemplare originale, câte unul pentru fiecare parte.\n',
        ],
        style: 'body',
        margin: [0, 0, 0, 20] as [number, number, number, number],
      },
    ],
  };
}

function buildSignatureBlock(
  dealership: PdfDealershipData,
  sale: PdfSaleData,
  agentName: string,
  signatureBase64: string | null
): Content {
  const dateStr = formatRomanianDateShort(sale.delivery_date || sale.created_at);

  const dealerSignature: Content[] = [
    { text: 'VÂNZĂTOR (Predător)', fontSize: 11, bold: true },
    {
      text: `\n${dealership.company_name}`,
      fontSize: 10,
      margin: [0, 4, 0, 0] as [number, number, number, number],
    },
    {
      text: `Repr. ${agentName}`,
      fontSize: 10,
      margin: [0, 2, 0, 0] as [number, number, number, number],
    },
  ];

  if (signatureBase64) {
    dealerSignature.push({
      image: signatureBase64,
      width: 100,
      margin: [0, 8, 0, 0] as [number, number, number, number],
    } as unknown as Content);
  } else {
    dealerSignature.push({
      text: '\n\nSemnătura: _______________',
      fontSize: 10,
      margin: [0, 8, 0, 0] as [number, number, number, number],
    });
  }

  return {
    stack: [
      {
        text: `Data predării: ${dateStr}`,
        fontSize: 11,
        bold: true,
        margin: [0, 0, 0, 20] as [number, number, number, number],
      },
      {
        columns: [
          {
            width: '50%',
            stack: dealerSignature,
          },
          {
            width: '50%',
            stack: [
              { text: 'CUMPĂRĂTOR (Primitor)', fontSize: 11, bold: true },
              {
                text: '\n\n\nSemnătura: _______________',
                fontSize: 10,
                margin: [0, 8, 0, 0] as [number, number, number, number],
              },
            ],
            alignment: 'right' as const,
          },
        ],
        margin: [0, 0, 0, 20] as [number, number, number, number],
      },
    ],
  };
}

function buildFooter(dealership: PdfDealershipData): Content[] {
  const parts = [dealership.company_name];
  if (dealership.cui) parts.push(`CUI: ${dealership.cui}`);
  if (dealership.phone) parts.push(`Tel: ${dealership.phone}`);
  if (dealership.email) parts.push(dealership.email);

  return [
    {
      canvas: [
        { type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.5, lineColor: '#d1d5db' },
      ],
      margin: [0, 20, 0, 8] as [number, number, number, number],
    },
    {
      text: parts.join(' | '),
      fontSize: 8,
      color: '#666666',
      alignment: 'center' as const,
    },
  ];
}

export function buildProcesVerbalDocument(
  dealership: PdfDealershipData,
  customer: PdfCustomerData,
  car: PdfCarData,
  sale: PdfSaleData,
  agentName: string,
  logoBase64: string | null,
  signatureBase64: string | null
): TDocumentDefinitions {
  const content: Content[] = [
    ...buildHeader(logoBase64),
    buildSubtitle(sale),
    ...buildPartiesSection(dealership, customer, agentName),
    buildCarSection(car),
    buildSaleSection(sale),
    buildChecklistSection(sale),
    ...buildEquipmentSection(car),
    buildLegalSection(),
    buildSignatureBlock(dealership, sale, agentName, signatureBase64),
    ...buildFooter(dealership),
  ];

  const carLabel = `${car.make} ${car.model} ${car.year}`;

  return {
    content,
    styles: PDF_STYLES,
    pageMargins: PAGE_MARGINS,
    defaultStyle: {
      fontSize: 10,
      lineHeight: 1.3,
    },
    info: {
      title: `Proces Verbal Predare-Primire — ${carLabel}`,
      author: dealership.company_name,
      subject: `Proces Verbal Predare-Primire — ${carLabel}`,
    },
  };
}
