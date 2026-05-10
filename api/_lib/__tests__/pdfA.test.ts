import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { SRGB_V4_ICC } from '../../_pdf/icc/sRGB.js';
import { convertToPdfA, hasDigitalSignature } from '../pdfA.js';

async function makeSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('test');
  const page = doc.addPage([595, 842]);
  page.drawText('Hello PDF/A test fixture', { x: 50, y: 800, size: 14 });
  return await doc.save();
}

describe('SRGB_V4_ICC', () => {
  it('decodes to the canonical 480-byte ICC profile', () => {
    expect(SRGB_V4_ICC.byteLength).toBe(480);
    // First 4 bytes encode profile size (big-endian uint32).
    const sizeBE =
      (SRGB_V4_ICC[0] << 24) | (SRGB_V4_ICC[1] << 16) | (SRGB_V4_ICC[2] << 8) | SRGB_V4_ICC[3];
    expect(sizeBE).toBe(480);
    // Bytes 36-39 contain the 'acsp' magic identifier (ICC spec §7.2.4).
    const magic = String.fromCharCode(
      SRGB_V4_ICC[36],
      SRGB_V4_ICC[37],
      SRGB_V4_ICC[38],
      SRGB_V4_ICC[39]
    );
    expect(magic).toBe('acsp');
  });
});

describe('convertToPdfA', () => {
  it('returns a parseable PDF', async () => {
    const input = await makeSamplePdf();
    const out = await convertToPdfA(input);
    const reloaded = await PDFDocument.load(out);
    expect(reloaded.getPageCount()).toBe(1);
  });

  it('embeds /Metadata stream with pdfaid part=2 + conformance=B', async () => {
    const input = await makeSamplePdf();
    const out = await convertToPdfA(input);
    const text = Buffer.from(out).toString('latin1');
    expect(text).toContain('<pdfaid:part>2</pdfaid:part>');
    expect(text).toContain('<pdfaid:conformance>B</pdfaid:conformance>');
  });

  it('keeps the metadata stream uncompressed (PDF/A-2b requirement)', async () => {
    const input = await makeSamplePdf();
    const out = await convertToPdfA(input);
    const reloaded = await PDFDocument.load(out);
    const ref = reloaded.catalog.get(PDFName.of('Metadata'));
    if (!ref) throw new Error('Metadata reference missing — Slice 9 conversion did not run');
    const stream = reloaded.context.lookup(ref);
    expect(stream).toBeInstanceOf(PDFRawStream);
    // No /Filter entry on a raw stream.
    const filterEntry = (stream as PDFRawStream).dict.get(PDFName.of('Filter'));
    expect(filterEntry).toBeUndefined();
  });

  it('attaches /OutputIntents to the document catalog', async () => {
    const input = await makeSamplePdf();
    const out = await convertToPdfA(input);
    const reloaded = await PDFDocument.load(out);
    const intents = reloaded.catalog.lookup(PDFName.of('OutputIntents'));
    expect(intents).toBeDefined();
  });

  it('passes optional title + documentId into XMP', async () => {
    const input = await makeSamplePdf();
    const out = await convertToPdfA(input, {
      title: 'Contract Eco Mobility',
      documentId: 'doc-uuid-42',
    });
    const text = Buffer.from(out).toString('latin1');
    expect(text).toContain('Contract Eco Mobility');
    expect(text).toContain('doc-uuid-42');
  });

  it('escapes XML-significant characters in title to prevent XMP corruption', async () => {
    const input = await makeSamplePdf();
    const out = await convertToPdfA(input, { title: 'Evil <Title>&"' });
    const text = Buffer.from(out).toString('latin1');
    expect(text).not.toContain('<Title>');
    expect(text).toContain('&lt;Title&gt;');
    expect(text).toContain('&amp;');
  });

  it('returns the input untouched when the PDF already has a digital signature', async () => {
    // Synthesize bytes carrying the canonical Documenso signature
    // marker. The hotfix is byte-level (regex on raw stream contents)
    // so we don't need to construct a structurally-valid signed PDF.
    const fauxSigned = new TextEncoder().encode(
      '%PDF-1.7\n1 0 obj\n<< /Type /Sig /SubFilter /adbe.pkcs7.detached >>\nendobj\n%%EOF'
    );
    const out = await convertToPdfA(fauxSigned, { title: 'Should not touch' });
    expect(out).toBe(fauxSigned); // identity — no copy, no conversion
  });
});

describe('hasDigitalSignature', () => {
  it('returns false on a freshly generated PDF with no signature', async () => {
    const input = await makeSamplePdf();
    expect(hasDigitalSignature(input)).toBe(false);
  });

  it('returns true when /Type /Sig appears anywhere in the file', () => {
    const bytes = new TextEncoder().encode('%PDF-1.7\n... /Type /Sig ...');
    expect(hasDigitalSignature(bytes)).toBe(true);
  });

  it('returns true on the adbe.pkcs7 SubFilter form', () => {
    const bytes = new TextEncoder().encode('%PDF-1.7\n... /SubFilter /adbe.pkcs7.detached ...');
    expect(hasDigitalSignature(bytes)).toBe(true);
  });
});
