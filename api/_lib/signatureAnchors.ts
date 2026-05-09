import { PDFDocument } from 'pdf-lib';
import type { DocumensoField } from './documenso.js';

/**
 * T2.2 v2 — Signature anchor extraction + Documenso field placement.
 *
 * The Tiptap `signatureAnchor` block stores a `signer` attribute
 * (`'dealer' | 'customer'`). When a contract is sent for signing, we
 * walk `contract.body_json` and count how many anchors each signer has
 * — the count drives:
 *   1. Recipient list — if any `dealer` anchor exists, add a dealer
 *      recipient (using `dealerships.email`); customer is always added.
 *   2. Field placement — one Documenso field per anchor, stacked
 *      vertically on the last page of the rendered PDF.
 *
 * Why not pixel-perfect positioning? pdfjs-dist would let us locate
 * each anchor's text in the PDF + map to Documenso percentages, but
 * adds ~2MB to the function bundle (Vercel size budget tight alongside
 * Sparticuz Chromium). Stacking on the last page is "good enough" for
 * v1 — Documenso UI lets the dealer drag-reposition before sending if
 * the auto-placement doesn't match the visual anchors.
 *
 * v3 follow-up if dealers complain: switch to pdfjs-dist text-position
 * parsing OR explore Documenso v2 text-tag system (`{{signature:dealer}}`
 * inline patterns auto-detected at upload time).
 */

export type SignatureSigner = 'dealer' | 'customer';

export interface AnchorCount {
  dealer: number;
  customer: number;
}

/**
 * Walk a Tiptap JSON document and count `signatureAnchor` nodes per
 * signer. Returns zeros for both signers when the document is empty,
 * malformed, or has no anchors.
 */
export function countSignatureAnchors(bodyJson: unknown): AnchorCount {
  const counts: AnchorCount = { dealer: 0, customer: 0 };
  if (!bodyJson || typeof bodyJson !== 'object') return counts;

  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const n = node as { type?: string; attrs?: { signer?: string }; content?: unknown[] };
    if (n.type === 'signatureAnchor') {
      const signer = n.attrs?.signer === 'customer' ? 'customer' : 'dealer';
      counts[signer] += 1;
    }
    if (Array.isArray(n.content)) {
      for (const child of n.content) walk(child);
    }
  };

  walk(bodyJson);
  return counts;
}

/**
 * Get the page count of a rendered PDF buffer. Used by the placement
 * logic to target the last page rather than always page 1.
 */
export async function getPdfPageCount(pdfBuffer: Buffer): Promise<number> {
  try {
    const doc = await PDFDocument.load(pdfBuffer);
    return doc.getPageCount();
  } catch (e) {
    console.warn('[signatureAnchors] pdf-lib page count failed:', e);
    return 1;
  }
}

export interface PlacementInput {
  /** Documenso recipient id mapped to each signer. Missing entry → no anchor for that signer. */
  recipientIds: Partial<Record<SignatureSigner, number>>;
  anchors: AnchorCount;
  pageCount: number;
}

/**
 * Generate Documenso field placements for every signature anchor.
 *
 * Layout strategy (v1, "good enough"):
 *   - All fields land on the LAST page (most common signature page).
 *   - Field width: 32% of page width × 8% height.
 *   - Customer fields stack on the right column (pageX=60); dealer fields
 *     stack on the left column (pageX=8).
 *   - Vertical stacking: top-most field starts at pageY=72, each
 *     subsequent field shifts down by 10 percentage points.
 *
 * Single-anchor contracts (today's default) still produce the legacy
 * customer-bottom-right placement, so behavior matches DEFAULT_SIGNATURE_FIELD
 * for the existing dealer fleet.
 */
export function buildAnchorFields(input: PlacementInput): DocumensoField[] {
  const fields: DocumensoField[] = [];
  const lastPage = Math.max(1, input.pageCount);

  const layoutFor = (signer: SignatureSigner) => ({
    pageX: signer === 'dealer' ? 8 : 60,
    pageY: 72,
    width: 32,
    height: 8,
  });

  for (const signer of ['dealer', 'customer'] as const) {
    const count = input.anchors[signer];
    const recipientId = input.recipientIds[signer];
    if (!count || !recipientId) continue;

    const base = layoutFor(signer);
    for (let i = 0; i < count; i++) {
      // Stack subsequent anchors vertically. If we exceed the page
      // (>3 anchors per signer), wrap further down — Documenso's UI
      // handles reposition gracefully.
      const offsetY = Math.min(i * 10, 16);
      fields.push({
        type: 'SIGNATURE',
        recipientId,
        pageNumber: lastPage,
        pageX: base.pageX,
        pageY: Math.min(base.pageY + offsetY, 88),
        width: base.width,
        height: base.height,
        fieldMeta: {
          label: signer === 'dealer' ? 'Semnătură vânzător' : 'Semnătură cumpărător',
          required: true,
          type: 'signature',
        },
      });
    }
  }

  return fields;
}
