import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { PAGE_MARGINS, PDF_STYLES, getPdfMake } from './pdfConfig';
import {
  formatCurrency,
  translateDrivetrain,
  translateFuelType,
  translateTransmission,
} from './utils/formatters';
import { urlToBase64 } from './utils/imageLoader';

export interface ShareCarData {
  make: string;
  model: string;
  year: number;
  price_eur: number | null;
  price_ron: number | null;
  mileage: number | null;
  fuel_type: string | null;
  transmission: string | null;
  engine: string | null;
  engine_capacity_cc: number | null;
  horsepower: number | null;
  color_exterior: string | null;
  body_type: string | null;
  doors: number | null;
  seats: number | null;
  drivetrain: string | null;
  vin: string | null;
  features: string[] | null;
  primary_image_url: string | null;
}

export interface ShareDealershipData {
  company_name: string;
  phone: string | null;
  email: string;
  address: string | null;
  city: string | null;
  county: string | null;
  logo_url: string | null;
}

function or(value: string | number | null | undefined, fallback = '-'): string {
  if (value == null || value === '') return fallback;
  return String(value);
}

export async function generateCarSharePdf(
  car: ShareCarData,
  dealership: ShareDealershipData
): Promise<Blob> {
  const logoBase64 = dealership.logo_url ? await urlToBase64(dealership.logo_url) : null;

  const content: Content[] = [];

  // Header with logo
  if (logoBase64) {
    content.push({
      image: logoBase64,
      width: 120,
      alignment: 'center' as const,
      margin: [0, 0, 0, 12] as [number, number, number, number],
    } as unknown as Content);
  }

  // Title
  content.push({
    text: `${car.make} ${car.model} (${car.year})`,
    style: 'ofertaTitle',
  });

  content.push({
    text: 'FISA TEHNICA VEHICUL',
    style: 'ofertaSubtitle',
  });

  // Price section
  const priceItems: string[] = [];
  if (car.price_eur != null) priceItems.push(`${formatCurrency(car.price_eur)} EUR`);
  if (car.price_ron != null) priceItems.push(`${formatCurrency(car.price_ron)} RON`);

  if (priceItems.length > 0) {
    content.push({
      text: `Pret: ${priceItems.join(' / ')}`,
      style: 'priceFinal',
      alignment: 'center' as const,
      margin: [0, 0, 0, 16] as [number, number, number, number],
    });
  }

  // Specs table
  const specsRows = [
    ['Marca', or(car.make), 'An fabricatie', or(car.year)],
    [
      'Model',
      or(car.model),
      'Rulaj',
      car.mileage != null ? `${formatCurrency(car.mileage)} km` : '-',
    ],
    [
      'Motor',
      or(car.engine),
      'Cilindree',
      car.engine_capacity_cc ? `${formatCurrency(car.engine_capacity_cc)} cmc` : '-',
    ],
    [
      'Combustibil',
      translateFuelType(car.fuel_type),
      'Transmisie',
      translateTransmission(car.transmission),
    ],
    [
      'Putere',
      car.horsepower ? `${car.horsepower} CP` : '-',
      'Tractiune',
      translateDrivetrain(car.drivetrain),
    ],
    ['Culoare', or(car.color_exterior), 'Caroserie', or(car.body_type)],
    ['Usi', car.doors ? String(car.doors) : '-', 'Locuri', car.seats ? String(car.seats) : '-'],
    ['VIN', or(car.vin), '', ''],
  ];

  content.push({
    table: {
      widths: ['25%', '25%', '25%', '25%'],
      body: specsRows.map((row) =>
        row.map((cell, i) => ({
          text: cell,
          bold: i % 2 === 0,
          fontSize: 10,
          margin: [4, 4, 4, 4] as [number, number, number, number],
          fillColor: i % 2 === 0 ? '#f9fafb' : undefined,
        }))
      ),
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => '#e5e7eb',
      vLineColor: () => '#e5e7eb',
    },
    margin: [0, 0, 0, 16] as [number, number, number, number],
  } as unknown as Content);

  // Features
  if (car.features && car.features.length > 0) {
    content.push({
      text: 'Dotari',
      style: 'chapterTitle',
    });
    content.push({
      text: car.features.join(', '),
      style: 'body',
      margin: [0, 0, 0, 16] as [number, number, number, number],
    });
  }

  // Dealership contact footer
  content.push({
    canvas: [
      {
        type: 'line',
        x1: 0,
        y1: 0,
        x2: 515,
        y2: 0,
        lineWidth: 1,
        lineColor: '#FF4500',
      },
    ],
    margin: [0, 8, 0, 8] as [number, number, number, number],
  } as unknown as Content);

  const contactParts = [dealership.company_name];
  if (dealership.phone) contactParts.push(`Tel: ${dealership.phone}`);
  if (dealership.email) contactParts.push(`Email: ${dealership.email}`);
  const addressParts = [dealership.address, dealership.city, dealership.county].filter(Boolean);
  if (addressParts.length > 0) contactParts.push(addressParts.join(', '));

  content.push({
    text: contactParts.join('  |  '),
    fontSize: 9,
    color: '#666666',
    alignment: 'center' as const,
  });

  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4' as const,
    pageMargins: PAGE_MARGINS,
    content,
    styles: PDF_STYLES,
    defaultStyle: {
      font: 'Roboto',
      fontSize: 10,
    },
  };

  const pdfMake = await getPdfMake();
  const doc = pdfMake.createPdf(docDefinition);
  const blob: Blob = await (doc as unknown as { getBlob(): Promise<Blob> }).getBlob();
  return blob;
}
