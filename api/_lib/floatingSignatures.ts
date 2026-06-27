import { degrees, PDFDocument, type PDFImage } from 'pdf-lib';
import type { DealerSignatureConfig } from '../_pdf/data/fetchContractData.js';

/**
 * Slice 2 — stamp free-floating dealer signatures into the generated PDF.
 *
 * Spec: docs/superpowers/specs/2026-06-27-dealer-signature-free-object-design.md §5.
 *
 * The editor places a `dealerSignature` node anywhere on the page surface and
 * stores its geometry as PERCENTAGES of the full physical A4 page (210×297mm,
 * top-left origin). The PDF carrier is `display:none` (Chromium never lays the
 * signature out), so the visible signature in the PDF comes ONLY from this
 * pdf-lib stamp — run after `renderHtmlToPdf()` and before both the preview
 * return and the storage upload, so previews and stored PDFs are byte-identical.
 *
 * Two coordinates, resolved independently (spec §2): the page is NEVER stored —
 * the stamper binds to the LAST page (`getPageCount()-1`), which both layout
 * engines agree on; the X/Y/size come from the stored full-page percentages via
 * the one shared `%→pt` transform below.
 *
 * Only CONFIRMED signatures (the dealer ticked ✓) are stamped — unconfirmed
 * placements are still-draggable drafts and never reach the legal artifact.
 */

/** One placed dealer signature, read off a `dealerSignature` node's attrs. */
export interface FloatingSignaturePlacement {
  id: string;
  mode: 'default' | 'image' | 'typed' | 'drawn';
  xPct: number; // 0..100 LEFT edge, % of page width
  yPct: number; // 0..100 TOP edge, % of page height
  widthPct: number; // width, % of page width
  heightPct: number; // editor-only; PDF derives h from image aspect
  rotationDeg: number; // CSS clockwise-positive degrees
  confirmed: boolean;
}

/** pdf-lib `drawImage` arguments computed from a placement + image aspect. */
export interface PdfStampRect {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Passed to `degrees()` — pdf-lib CCW-positive (= negated CSS rotation). */
  rotateDeg: number;
}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Walk a Tiptap JSON document for every `dealerSignature` node and return the
 * CONFIRMED placements with valid geometry. Returns [] for an empty / malformed
 * document or one with no confirmed signatures. Same walk shape as
 * `countSignatureAnchors` in signatureAnchors.ts.
 */
export function extractFloatingSignatures(bodyJson: unknown): FloatingSignaturePlacement[] {
  const out: FloatingSignaturePlacement[] = [];
  if (!bodyJson || typeof bodyJson !== 'object') return out;

  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const n = node as {
      type?: string;
      attrs?: Record<string, unknown>;
      content?: unknown[];
    };
    if (n.type === 'dealerSignature' && n.attrs) {
      const a = n.attrs;
      // Only confirmed placements stamp; require finite geometry (defensive —
      // the editor clamps, but a hand-edited body_json must not draw NaN).
      if (
        a.confirmed === true &&
        typeof a.id === 'string' &&
        isFiniteNumber(a.xPct) &&
        isFiniteNumber(a.yPct) &&
        isFiniteNumber(a.widthPct)
      ) {
        const rawMode = a.mode;
        const mode: FloatingSignaturePlacement['mode'] =
          rawMode === 'image' || rawMode === 'typed' || rawMode === 'drawn' ? rawMode : 'default';
        out.push({
          id: a.id,
          mode,
          xPct: a.xPct,
          yPct: a.yPct,
          widthPct: a.widthPct,
          heightPct: isFiniteNumber(a.heightPct) ? a.heightPct : 0,
          rotationDeg: isFiniteNumber(a.rotationDeg) ? a.rotationDeg : 0,
          confirmed: true,
        });
      }
    }
    if (Array.isArray(n.content)) {
      for (const child of n.content) walk(child);
    }
  };

  walk(bodyJson);
  return out;
}

/**
 * The ONE `%→pt` transform (spec §5). Full physical page, top-left origin →
 * pdf-lib bottom-left, center-origin rotation. Verified algebraically correct
 * in the parity review — do NOT "fix" it.
 *
 *   w  = (widthPct/100)·W
 *   h  = w·(imgH/imgW)                     (aspect-locked, never heightPct)
 *   cx = (xPct/100)·W + w/2                visual centre (pdf y-up)
 *   cy = H − (yPct/100)·H − h/2
 *   α  = −rotationDeg·π/180                CSS clockwise → pdf-lib CCW
 *   x  = cx − (0.5·w·cosα − 0.5·h·sinα)    invert pdf-lib's bottom-left pivot
 *   y  = cy − (0.5·w·sinα + 0.5·h·cosα)    so the image CENTRE lands on cx/cy
 *
 * At rotationDeg=0 this collapses to x=(xPct/100)·W, y=H−(yPct/100)·H−h.
 */
export function placementToPdfRect(
  placement: Pick<FloatingSignaturePlacement, 'xPct' | 'yPct' | 'widthPct' | 'rotationDeg'>,
  pageWidth: number,
  pageHeight: number,
  imgWidth: number,
  imgHeight: number
): PdfStampRect {
  const W = pageWidth;
  const H = pageHeight;
  const w = (placement.widthPct / 100) * W;
  const h = w * (imgHeight / imgWidth);

  const cx = (placement.xPct / 100) * W + w / 2;
  const cy = H - (placement.yPct / 100) * H - h / 2;

  const alpha = (-placement.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(alpha);
  const sin = Math.sin(alpha);

  const x = cx - (0.5 * w * cos - 0.5 * h * sin);
  const y = cy - (0.5 * w * sin + 0.5 * h * cos);

  return { x, y, width: w, height: h, rotateDeg: -placement.rotationDeg };
}

/**
 * Resolve a placement's data URI from the dealer's already-resolved signature
 * config (zero extra I/O). `default` → the dealer's configured default mode.
 * `typed` has no rasterized PNG yet (Slice 3) → returns null so it's skipped.
 */
function resolvePlacementDataUri(
  mode: FloatingSignaturePlacement['mode'],
  config: DealerSignatureConfig
): string | null {
  const effective = mode === 'default' ? config.defaultMode : mode;
  if (effective === 'image') return config.imageBase64;
  if (effective === 'drawn') return config.drawnBase64;
  // typed: Slice 3 (browser rasterizes to PNG at save). No image path yet.
  return null;
}

/** Split a `data:<mime>;base64,<payload>` URI into mime + raw bytes, or null. */
function parseImageDataUri(dataUri: string): { mime: string; bytes: Uint8Array } | null {
  // Trust-boundary guard (mirrors template-engine.ts resolveSignatureInner):
  // only embed an actual image data URI — never a file uploaded outside the
  // validating Settings UI.
  if (!dataUri.startsWith('data:image/')) return null;
  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUri);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  try {
    return { mime, bytes: new Uint8Array(Buffer.from(match[2], 'base64')) };
  } catch {
    return null;
  }
}

/**
 * Stamp every CONFIRMED floating signature onto the LAST page of the rendered
 * PDF. Fast no-op (returns the original bytes, no load/save) when there are no
 * confirmed placements or none resolve to an image. Never aborts the whole PDF
 * for one bad placement — a missing / un-embeddable image is skipped + logged.
 *
 * `entityLabel` (the contract id) is only used in error logs.
 */
export async function stampFloatingSignatures(
  pdfBytes: Buffer | Uint8Array,
  bodyJson: unknown,
  config: DealerSignatureConfig | null | undefined,
  entityLabel: string
): Promise<Buffer | Uint8Array> {
  if (!config) return pdfBytes;

  const placements = extractFloatingSignatures(bodyJson);
  if (placements.length === 0) return pdfBytes;

  // Resolve every placement to a data URI up front; bail to a true no-op when
  // none of them carry a usable image (e.g. only typed placements, or the
  // dealer hasn't uploaded the picked variant).
  const resolved = placements
    .map((placement) => ({ placement, dataUri: resolvePlacementDataUri(placement.mode, config) }))
    .filter((r): r is { placement: FloatingSignaturePlacement; dataUri: string } =>
      Boolean(r.dataUri)
    );
  if (resolved.length === 0) return pdfBytes;

  const doc = await PDFDocument.load(pdfBytes);
  const pageCount = doc.getPageCount();
  // Last-page binding (spec §2): both layout engines agree on which page is
  // last even when they disagree on the count. A non-empty PDF always has a
  // valid last index — the out-of-range branch is unreachable here, but the
  // guard stays for any future interior-page mode (spec §5: throw, never clamp).
  if (pageCount < 1) {
    throw new Error('PDF gol — nu se poate plasa semnătura.');
  }
  const page = doc.getPage(pageCount - 1);
  const { width: pageWidth, height: pageHeight } = page.getSize();

  // Embed each DISTINCT image once (pdf-lib makes a new XObject per embed call);
  // drawImage many. Cache by the data URI string.
  const imageCache = new Map<string, PDFImage | null>();

  const embed = async (dataUri: string): Promise<PDFImage | null> => {
    const cached = imageCache.get(dataUri);
    if (cached !== undefined) return cached;

    let image: PDFImage | null = null;
    const parsed = parseImageDataUri(dataUri);
    if (!parsed) {
      console.error(
        `[floatingSignatures] ${entityLabel}: non-image / malformed signature data URI`
      );
    } else if (parsed.mime === 'image/png') {
      image = await doc.embedPng(parsed.bytes);
    } else if (parsed.mime === 'image/jpeg' || parsed.mime === 'image/jpg') {
      // JPG has no alpha → opaque box may cover text (spec F12). PNG
      // normalization at upload is the real fix; embed best-effort + warn.
      console.warn(
        `[floatingSignatures] ${entityLabel}: JPG signature embedded best-effort (no alpha — prefer PNG)`
      );
      image = await doc.embedJpg(parsed.bytes);
    } else {
      console.error(
        `[floatingSignatures] ${entityLabel}: unsupported signature mime ${parsed.mime}`
      );
    }

    imageCache.set(dataUri, image);
    return image;
  };

  for (let i = 0; i < resolved.length; i++) {
    const { placement, dataUri } = resolved[i];
    let image: PDFImage | null;
    try {
      image = await embed(dataUri);
    } catch (e) {
      console.error(
        `[floatingSignatures] ${entityLabel}: embed failed for placement ${i} (${placement.id}):`,
        e instanceof Error ? e.message : e
      );
      continue;
    }
    if (!image) continue;

    const rect = placementToPdfRect(placement, pageWidth, pageHeight, image.width, image.height);
    page.drawImage(image, {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      rotate: degrees(rect.rotateDeg),
    });
  }

  return doc.save();
}
