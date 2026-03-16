// TODO: Audit #32 — For production legal documents, consider moving PDF generation
// to a server-side Edge Function with Puppeteer for byte-identical output.
// Current client-side generation (pdfmake) works but may produce slightly different
// output across browsers/devices due to font rendering differences.
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';

// pdfmake v0.3.x exports fonts directly as top-level keys
(pdfMake as unknown as { vfs: typeof pdfFonts }).vfs = pdfFonts;

pdfMake.fonts = {
  Roboto: {
    normal: 'Roboto-Regular.ttf',
    bold: 'Roboto-Medium.ttf',
    italics: 'Roboto-Italic.ttf',
    bolditalics: 'Roboto-MediumItalic.ttf',
  },
};

export const PDF_STYLES: Record<string, object> = {
  contractTitle: {
    fontSize: 14,
    bold: true,
    alignment: 'center' as const,
    margin: [0, 0, 0, 6],
  },
  contractSubtitle: {
    fontSize: 11,
    alignment: 'center' as const,
    margin: [0, 0, 0, 16],
  },
  chapterTitle: {
    fontSize: 11,
    bold: true,
    margin: [0, 12, 0, 4],
  },
  body: {
    fontSize: 10,
    lineHeight: 1.3,
  },
  bodyBold: {
    fontSize: 10,
    bold: true,
    lineHeight: 1.3,
  },
  small: {
    fontSize: 8,
    color: '#666666',
  },
  tableHeader: {
    fontSize: 10,
    bold: true,
    fillColor: '#f3f4f6',
  },
  ofertaTitle: {
    fontSize: 16,
    bold: true,
    alignment: 'center' as const,
    margin: [0, 0, 0, 4],
  },
  ofertaSubtitle: {
    fontSize: 12,
    alignment: 'center' as const,
    color: '#555555',
    margin: [0, 0, 0, 16],
  },
  priceLabel: {
    fontSize: 11,
    margin: [0, 2, 0, 2],
  },
  priceFinal: {
    fontSize: 13,
    bold: true,
    margin: [0, 4, 0, 4],
  },
};

export const PAGE_MARGINS: [number, number, number, number] = [40, 60, 40, 50];

export { pdfMake };
