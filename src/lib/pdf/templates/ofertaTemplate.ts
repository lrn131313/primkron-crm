import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { PAGE_MARGINS, PDF_STYLES } from '../pdfConfig';
import type { PdfCarData, PdfContractData, PdfDealershipData } from '../types';
import {
  formatCurrency,
  formatRomanianDateShort,
  or,
  translateDrivetrain,
  translateFuelType,
  translateTransmission,
} from '../utils/formatters';

function buildHeader(
  car: PdfCarData,
  contract: PdfContractData,
  logoBase64: string | null
): Content[] {
  const items: Content[] = [];

  if (logoBase64) {
    items.push({
      image: logoBase64,
      width: 120,
      alignment: 'center' as const,
      margin: [0, 0, 0, 12] as [number, number, number, number],
    } as unknown as Content);
  }

  // Build rich title: Make Model (Generation) Engine - PowerCP Echipare: Trim
  const titleParts = [car.make, car.model];
  if (car.generation) titleParts.push(`(${car.generation})`);
  if (car.engine) titleParts.push(car.engine);
  if (car.horsepower) titleParts.push(`- ${car.horsepower}CP`);
  const titleLine = titleParts.join(' ');
  const echipare = car.trim ? `Echipare: ${car.trim}` : '';

  items.push(
    {
      text: echipare ? `${titleLine}\n${echipare}` : titleLine,
      style: 'ofertaTitle',
    },
    {
      text: `OFERTĂ Auto Rulat (nr.${contract.contract_number})`,
      style: 'ofertaSubtitle',
    }
  );

  return items;
}

function buildSpecsTable(car: PdfCarData): Content[] {
  // Year with fabrication date if available
  const yearValue = car.fabrication_date
    ? `${car.year} (${formatRomanianDateShort(car.fabrication_date)})`
    : String(car.year);

  // Body type with doors
  const bodyValue = car.body_type
    ? car.doors
      ? `${car.body_type} (${car.doors}-uși)`
      : car.body_type
    : '-';

  // Power with description
  const powerValue = car.horsepower ? `${car.horsepower}CP` : '-';

  const rows = [
    ['MARCA', or(car.make), 'An Fabricație', yearValue],
    [
      'MODEL',
      or(car.model),
      'RULAJ (Certif.)',
      car.mileage != null ? `${formatCurrency(car.mileage)} km` : '-',
    ],
    [
      'CAP. CIL.',
      car.engine_capacity_cc ? `${formatCurrency(car.engine_capacity_cc)} cmc` : '-',
      'TRANSMISIE',
      translateTransmission(car.transmission),
    ],
    ['COMBUSTIBIL', translateFuelType(car.fuel_type), 'CAROSERIE', bodyValue],
    ['PUTERE', powerValue, 'TRACȚIUNE', translateDrivetrain(car.drivetrain)],
    [
      'Norma Poluare',
      or(car.emission_standard, '-'),
      'Emisii CO2',
      car.co2_emissions ? `${car.co2_emissions}g/km` : '-',
    ],
    ['Serie Șasiu', or(car.vin), 'Serie Motor', or(car.engine_serial, '-')],
  ];

  return [
    {
      text: 'Detalii Autoturism:',
      style: 'body',
      bold: true,
      margin: [0, 0, 0, 4] as [number, number, number, number],
    },
    {
      table: {
        headerRows: 0,
        widths: ['22%', '28%', '22%', '28%'],
        body: rows.map((row) => [
          {
            text: row[0],
            style: 'tableHeader',
            margin: [4, 3, 4, 3] as [number, number, number, number],
          },
          { text: row[1], fontSize: 10, margin: [4, 3, 4, 3] as [number, number, number, number] },
          {
            text: row[2],
            style: 'tableHeader',
            margin: [4, 3, 4, 3] as [number, number, number, number],
          },
          { text: row[3], fontSize: 10, margin: [4, 3, 4, 3] as [number, number, number, number] },
        ]),
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => '#d1d5db',
        vLineColor: () => '#d1d5db',
      },
      margin: [0, 0, 0, 16] as [number, number, number, number],
    },
  ];
}

function buildBenefits(contract: PdfContractData): Content[] {
  if (!contract.offer_benefits || contract.offer_benefits.length === 0) return [];

  const items = contract.offer_benefits.map((b) => ({ text: b, fontSize: 10 }));

  return [
    { text: 'Pachet Beneficii incluse în preț:', style: 'chapterTitle' },
    {
      ul: items,
      fontSize: 10,
      margin: [20, 2, 0, 16] as [number, number, number, number],
    } as unknown as Content,
  ];
}

function buildPriceSection(contract: PdfContractData, car: PdfCarData): Content[] {
  const vatText = car.vat_deductible ? '(TVA inclus și deductibil)' : '(TVA inclus)';
  const items: Content[] = [
    { text: 'PREȚ FINAL TRANZACȚIE & CONDIȚII PLATĂ:', style: 'chapterTitle' },
  ];

  if (contract.discount && contract.discount > 0) {
    const listPrice = contract.sale_price + contract.discount;
    items.push(
      {
        text: `PREȚ LISTĂ: ${formatCurrency(listPrice)} EUR ${vatText};`,
        style: 'priceLabel',
        bold: true,
      },
      {
        text: `Reducere Comercială: ${formatCurrency(contract.discount)} EUR`,
        style: 'priceLabel',
      }
    );
  }

  items.push({
    text: [
      {
        text: `PREȚ FINAL${contract.discount && contract.discount > 0 ? ' BENEFICII INCLUSE' : ''}: `,
        bold: true,
      },
      { text: `${formatCurrency(contract.sale_price)} EUR ${vatText};`, bold: true },
    ],
    style: 'priceFinal',
  });

  if (contract.down_payment) {
    items.push({
      text: `Avans: ${formatCurrency(contract.down_payment)} EUR`,
      style: 'priceLabel',
    });
  }

  return items;
}

function buildFeatures(car: PdfCarData): Content[] {
  if (!car.features || car.features.length === 0) return [];

  return [
    { text: 'Selecție Dotări:', style: 'chapterTitle' },
    {
      text: car.features.join(', '),
      fontSize: 9,
      lineHeight: 1.4,
      margin: [0, 0, 0, 16] as [number, number, number, number],
    },
  ];
}

function buildNotes(contract: PdfContractData): Content[] {
  if (!contract.notes) return [];

  return [
    { text: 'OBSERVAȚII', style: 'chapterTitle' },
    {
      text: contract.notes,
      fontSize: 9,
      lineHeight: 1.4,
      margin: [0, 0, 0, 16] as [number, number, number, number],
    },
  ];
}

function buildFooter(dealership: PdfDealershipData, contract: PdfContractData): Content[] {
  return [
    {
      canvas: [
        { type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.5, lineColor: '#d1d5db' },
      ],
      margin: [0, 20, 0, 8] as [number, number, number, number],
    },
    {
      columns: [
        {
          stack: [
            { text: 'FURNIZOR:', bold: true, fontSize: 9 },
            { text: dealership.company_name, fontSize: 9 },
          ],
        },
        {
          text: `Data: ${formatRomanianDateShort(contract.signed_date)}`,
          fontSize: 9,
          alignment: 'right' as const,
        },
      ],
    },
  ];
}

export function buildOfertaDocument(
  dealership: PdfDealershipData,
  car: PdfCarData,
  contract: PdfContractData,
  logoBase64: string | null
): TDocumentDefinitions {
  const content: Content[] = [
    ...buildHeader(car, contract, logoBase64),
    ...buildSpecsTable(car),
    ...buildBenefits(contract),
    ...buildPriceSection(contract, car),
    ...buildFeatures(car),
    ...buildNotes(contract),
    ...buildFooter(dealership, contract),
  ];

  return {
    content,
    styles: PDF_STYLES,
    pageMargins: PAGE_MARGINS,
    defaultStyle: {
      fontSize: 10,
      lineHeight: 1.3,
    },
    info: {
      title: `Oferta ${contract.contract_number} - ${car.make} ${car.model}`,
      author: dealership.company_name,
      subject: `Ofertă Auto Rulat - ${car.make} ${car.model} ${car.year}`,
    },
  };
}
