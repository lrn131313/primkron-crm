import { getPdfMake } from './pdfConfig';
import { buildCvcDocument } from './templates/cvcTemplate';
import { buildOfertaDocument } from './templates/ofertaTemplate';
import { buildProcesVerbalDocument } from './templates/procesVerbalTemplate';
import { buildPvrDocument } from './templates/pvrTemplate';
import type {
  PdfCarData,
  PdfContractData,
  PdfCustomerData,
  PdfDealershipData,
  PdfSaleData,
} from './types';
import { urlToBase64 } from './utils/imageLoader';

export type { PdfCarData, PdfContractData, PdfCustomerData, PdfDealershipData, PdfSaleData };

export async function generatePdf(
  documentType: string,
  dealership: PdfDealershipData,
  customer: PdfCustomerData | null,
  car: PdfCarData,
  contract: PdfContractData,
  agentName: string
): Promise<Blob> {
  // Load images in parallel
  const [logoBase64, signatureBase64] = await Promise.all([
    dealership.logo_url ? urlToBase64(dealership.logo_url) : Promise.resolve(null),
    dealership.signature_url ? urlToBase64(dealership.signature_url) : Promise.resolve(null),
  ]);

  let docDefinition;

  switch (documentType) {
    case 'cvcs':
    case 'cvc_cadru':
      if (!customer) throw new Error('Clientul este necesar pentru contract');
      docDefinition = buildCvcDocument(
        dealership,
        customer,
        car,
        contract,
        agentName,
        logoBase64,
        signatureBase64
      );
      break;

    case 'oferta':
      docDefinition = buildOfertaDocument(dealership, car, contract, logoBase64);
      break;

    case 'pvr':
      if (!customer) throw new Error('Clientul este necesar pentru PVR');
      docDefinition = buildPvrDocument(
        dealership,
        customer,
        car,
        contract,
        agentName,
        logoBase64,
        signatureBase64
      );
      break;

    default:
      throw new Error(
        `Tipul de document "${documentType}" nu este suportat încă pentru generare PDF.`
      );
  }

  // pdfmake v0.3.x: getBlob() returns Promise<Blob> directly (not callback)
  const pdfMake = await getPdfMake();
  const doc = pdfMake.createPdf(docDefinition);
  const blob: Blob = await (doc as unknown as { getBlob(): Promise<Blob> }).getBlob();
  return blob;
}

export async function generateSalePdf(
  dealership: PdfDealershipData,
  customer: PdfCustomerData,
  car: PdfCarData,
  sale: PdfSaleData,
  agentName: string
): Promise<Blob> {
  const [logoBase64, signatureBase64] = await Promise.all([
    dealership.logo_url ? urlToBase64(dealership.logo_url) : Promise.resolve(null),
    dealership.signature_url ? urlToBase64(dealership.signature_url) : Promise.resolve(null),
  ]);

  const docDefinition = buildProcesVerbalDocument(
    dealership,
    customer,
    car,
    sale,
    agentName,
    logoBase64,
    signatureBase64
  );

  const pdfMake = await getPdfMake();
  const doc = pdfMake.createPdf(docDefinition);
  const blob: Blob = await (doc as unknown as { getBlob(): Promise<Blob> }).getBlob();
  return blob;
}
