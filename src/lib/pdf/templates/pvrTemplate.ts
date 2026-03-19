import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { PAGE_MARGINS, PDF_STYLES } from '../pdfConfig';
import type { PdfCarData, PdfContractData, PdfCustomerData, PdfDealershipData } from '../types';
import { formatRomanianDateShort, or } from '../utils/formatters';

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
    text: 'Nota Explicativa',
    style: 'contractTitle',
    margin: [0, 0, 0, 20] as [number, number, number, number],
  });

  return items;
}

function buildAttention(dealership: PdfDealershipData): Content {
  const city = dealership.city || '_______________';
  return {
    text: `In atentia: Directia Impozite si Taxe Locale ${city}`,
    fontSize: 11,
    bold: true,
    margin: [0, 0, 0, 16] as [number, number, number, number],
  };
}

function buildCompanyParagraph(
  dealership: PdfDealershipData,
  customer: PdfCustomerData,
  car: PdfCarData,
  contract: PdfContractData,
  agentName: string
): Content {
  const address = [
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

  const cnpOrCui = customer.customer_type === 'business' ? or(customer.cui) : or(customer.cnp);
  const acquisitionDate = formatRomanianDateShort(contract.signed_date);

  return {
    text: [
      { text: 'Subscrisa, ' },
      { text: or(dealership.company_name), bold: true },
      {
        text: ` cu sediul in ${address}, inregistrata la Reg. Com. ${dealership.city || ''} cu numarul `,
      },
      { text: or(dealership.reg_commerce), bold: true },
      { text: ', Cod Unic Inregistrare: ' },
      { text: or(dealership.cui), bold: true },
      {
        text: ' si care are ca obiect principal de activitate Comertul cu Autoturisme si Autoutilitare cu masa maxima autorizata mai mica de 3.5 tone, reprezentata de dl. ',
      },
      { text: agentName || '_______________', bold: true },
      {
        text: ' in calitate de Director General al societatii va aduce in atentie faptul ca, autoturismul marca ',
      },
      { text: or(car.make), bold: true },
      { text: ', model ' },
      { text: or(car.model), bold: true },
      { text: ', identificat cu serie de sasiu: ' },
      { text: or(car.vin), bold: true },
      { text: ', a fost achizitionat de la ' },
      {
        text:
          customer.customer_type === 'business'
            ? 'firma '
            : customer.cnp && (customer.cnp.startsWith('1') || customer.cnp.startsWith('5'))
              ? 'Dl. '
              : customer.cnp &&
                  (customer.cnp.startsWith('2') ||
                    customer.cnp.startsWith('6') ||
                    customer.cnp.startsWith('8'))
                ? 'Dna. '
                : 'Dl./Dna. ',
      },
      { text: customerName, bold: true },
      { text: ' identificat' },
      {
        text:
          customer.customer_type === 'business'
            ? 'a'
            : customer.cnp &&
                (customer.cnp.startsWith('2') ||
                  customer.cnp.startsWith('6') ||
                  customer.cnp.startsWith('8'))
              ? 'a'
              : '',
      },
      { text: customer.customer_type === 'business' ? ' cu CUI: ' : ' cu CNP: ' },
      { text: cnpOrCui, bold: true },
      { text: ` la data de ${acquisitionDate}.` },
    ],
    fontSize: 11,
    lineHeight: 1.5,
    margin: [0, 0, 0, 16] as [number, number, number, number],
  };
}

function buildDocumentsList(): Content[] {
  return [
    {
      text: 'Aduc in atentia institutiei urmatoarele documente justificative astfel incat situatia sa fie mai clara dupa cum urmeaza:',
      fontSize: 11,
      lineHeight: 1.5,
      margin: [0, 0, 0, 8] as [number, number, number, number],
    },
    {
      ul: [
        'Contract de vanzare-cumparare autoturism',
        'Factura fiscala',
        'Carte de identitate vehicul (CIV)',
        'Certificat de inmatriculare',
        'Nota de intrare si receptie autoturism',
      ],
      fontSize: 11,
      lineHeight: 1.5,
      margin: [20, 0, 0, 16] as [number, number, number, number],
    },
  ];
}

function buildClosing(): Content {
  return {
    text: 'Va multumim anticipat pentru suport.',
    fontSize: 11,
    lineHeight: 1.5,
    margin: [0, 0, 0, 30] as [number, number, number, number],
  };
}

function buildSignatureBlock(contract: PdfContractData, signatureBase64: string | null): Content {
  const dateStr = formatRomanianDateShort(contract.signed_date);

  const signatureColumn: Content[] = [{ text: 'Semnatura:', fontSize: 11, bold: true }];

  if (signatureBase64) {
    signatureColumn.push({
      image: signatureBase64,
      width: 100,
      margin: [0, 8, 0, 0] as [number, number, number, number],
    } as unknown as Content);
  } else {
    signatureColumn.push({
      text: '\n\n\n',
      fontSize: 11,
    });
  }

  return {
    columns: [
      {
        width: '50%',
        stack: [
          { text: 'Data:', fontSize: 11, bold: true },
          { text: dateStr, fontSize: 11, margin: [0, 4, 0, 0] as [number, number, number, number] },
        ],
      },
      {
        width: '50%',
        stack: signatureColumn,
        alignment: 'right' as const,
      },
    ],
    margin: [0, 0, 0, 20] as [number, number, number, number],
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

export function buildPvrDocument(
  dealership: PdfDealershipData,
  customer: PdfCustomerData,
  car: PdfCarData,
  contract: PdfContractData,
  agentName: string,
  logoBase64: string | null,
  signatureBase64: string | null
): TDocumentDefinitions {
  const content: Content[] = [
    ...buildHeader(logoBase64),
    buildAttention(dealership),
    buildCompanyParagraph(dealership, customer, car, contract, agentName),
    ...buildDocumentsList(),
    buildClosing(),
    buildSignatureBlock(contract, signatureBase64),
    ...buildFooter(dealership),
  ];

  return {
    content,
    styles: PDF_STYLES,
    pageMargins: PAGE_MARGINS,
    defaultStyle: {
      fontSize: 11,
      lineHeight: 1.3,
    },
    info: {
      title: `PVR ${contract.contract_number} - ${car.make} ${car.model}`,
      author: dealership.company_name,
      subject: `Nota Explicativa - ${car.make} ${car.model} ${car.year}`,
    },
  };
}
