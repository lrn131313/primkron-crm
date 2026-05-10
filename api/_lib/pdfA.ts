import { PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFString } from 'pdf-lib';
import { SRGB_V4_ICC } from '../_pdf/icc/sRGB.js';

// PDF/A-2b finalize step (Slice 9). Runs on the signed PDF mirrored from
// Documenso. The conversion adds the three pieces every PDF/A reader looks
// for in the document catalog:
//
//   1. /OutputIntents → an array containing a GTS_PDFA1 intent that
//      references an embedded sRGB ICC profile. This pins device-
//      independent color so the file renders identically on any reader,
//      now or in 10 years.
//
//   2. /Metadata → an XMP RDF/XML stream that declares pdfaid:part=2 +
//      pdfaid:conformance=B. veraPDF reads exactly this stream to decide
//      whether the file claims PDF/A-2b conformance.
//
//   3. /ID in trailer + Document Info dates → pdf-lib already emits these
//      on save(). We propagate the title/documentId hints into XMP so the
//      two metadata locations agree (PDF/A validators flag mismatches).
//
// What this DOES NOT fix:
//   * Transparency in the input — PDF/A-2b allows transparency in level B,
//     so this is fine for our pipeline.
//   * Font embedding — Puppeteer + Documenso both embed font subsets by
//     default; if a future template ships a non-embedded font, veraPDF
//     will catch it in CI before deploy.
//   * JavaScript actions — none of our PDFs contain JS, but if they ever
//     did this conversion would not strip them.
//
// The function is conservative on failure: if pdf-lib can't parse the
// input, we throw and let the webhook handler decide what to do
// (currently: log to Sentry + fall back to non-PDF/A signed PDF).

export interface PdfAOptions {
  /** Optional document title — propagated into dc:title for PDF readers. */
  title?: string;
  /** Optional stable document UUID — propagated into xmp:DocumentID. */
  documentId?: string;
  /** Override the timestamp embedded in xmp:CreateDate / ModifyDate (for tests). */
  createDate?: Date;
  /** Producer string in pdf:Producer + xmp:CreatorTool. */
  producer?: string;
}

// Adobe-specified XMP packet wrapper ID. Required to be exactly this value.
const XPACKET_ID = 'W5M0MpCehiHzreSzNTczkc9d';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildXmp(opts: PdfAOptions): string {
  const created = (opts.createDate ?? new Date()).toISOString();
  const producer = escapeXml(opts.producer ?? 'Primkron CRM PDF/A-2b finalize');
  const titleBlock = opts.title
    ? `\n      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(opts.title)}</rdf:li></rdf:Alt></dc:title>`
    : '';
  const documentIdBlock = opts.documentId
    ? `\n      <xmpMM:DocumentID>${escapeXml(opts.documentId)}</xmpMM:DocumentID>\n      <xmpMM:InstanceID>${escapeXml(opts.documentId)}</xmpMM:InstanceID>`
    : '';
  // The leading BOM (﻿) inside xpacket begin is mandatory per the
  // XMP spec. The outer <?xpacket end="w"?> marks the packet as writable
  // for downstream tools (PDF/A allows both "r" and "w").
  return `<?xpacket begin="﻿" id="${XPACKET_ID}"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Primkron PDF/A">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about=""
        xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"
        xmlns:xmp="http://ns.adobe.com/xap/1.0/"
        xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/"
        xmlns:dc="http://purl.org/dc/elements/1.1/"
        xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
      <pdfaid:part>2</pdfaid:part>
      <pdfaid:conformance>B</pdfaid:conformance>
      <xmp:CreateDate>${created}</xmp:CreateDate>
      <xmp:ModifyDate>${created}</xmp:ModifyDate>
      <xmp:CreatorTool>${producer}</xmp:CreatorTool>
      <pdf:Producer>${producer}</pdf:Producer>${titleBlock}${documentIdBlock}
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

export async function convertToPdfA(
  input: Uint8Array,
  opts: PdfAOptions = {}
): Promise<Uint8Array> {
  // updateMetadata: false leaves the input's existing Document Info dict
  // alone. We need full control over the XMP packet, so we don't want
  // pdf-lib to overwrite anything during load.
  const doc = await PDFDocument.load(input, { updateMetadata: false });

  // ── 1. Embed the sRGB ICC profile ─────────────────────────────────
  // The profile body is compressed with FlateDecode (allowed in PDF/A
  // for non-metadata streams; reduces file size by ~70%). N=3 declares
  // a 3-component (RGB) profile.
  const iccStreamRef = doc.context.register(doc.context.flateStream(SRGB_V4_ICC, { N: 3 }));

  // ── 2. OutputIntent pointing at the embedded profile ──────────────
  // S=GTS_PDFA1 is the canonical OutputIntent subtype used by every
  // PDF/A part — PDF/A-2 reuses the GTS_PDFA1 identifier on purpose so
  // existing readers recognize it.
  const outputIntent = doc.context.obj({
    Type: 'OutputIntent',
    S: 'GTS_PDFA1',
    OutputConditionIdentifier: PDFString.of('sRGB'),
    Info: PDFString.of('sRGB IEC61966-2.1'),
    DestOutputProfile: iccStreamRef,
  });
  doc.catalog.set(PDFName.of('OutputIntents'), doc.context.obj([outputIntent]));

  // ── 3. XMP metadata (UNCOMPRESSED — PDF/A-2b requirement) ─────────
  // The metadata stream MUST NOT have /Filter set; veraPDF rejects a
  // FlateDecoded /Metadata. Hence PDFRawStream rather than flateStream.
  const xmpBytes = new TextEncoder().encode(buildXmp(opts));
  const metadataDict = doc.context.obj({
    Type: 'Metadata',
    Subtype: 'XML',
    Length: xmpBytes.length,
  });
  const metadataStream = PDFRawStream.of(metadataDict, xmpBytes);
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(metadataStream));

  // ── 4. /ID in trailer ─────────────────────────────────────────────
  // pdf-lib auto-generates /ID on save(). We force a stable hex string
  // when documentId is provided so the same contract converted twice
  // ends up with the same /ID — useful for archival deduplication.
  if (opts.documentId) {
    const idHex = PDFHexString.of(opts.documentId.replace(/-/g, '').padEnd(32, '0').slice(0, 32));
    doc.context.trailerInfo.ID = doc.context.obj([idHex, idHex]);
  }

  // useObjectStreams: false → write a classic xref table instead of
  // cross-reference streams. PDF/A-2 allows xref streams, but classic
  // xref tables maximize compatibility with older validators (notably
  // some ANAF-side processing pipelines that lag on PDF 1.5+).
  return await doc.save({ useObjectStreams: false });
}
