import type { DealerSignaturePlacement } from './dealerSignatureNode';

/**
 * Shared signature-placement geometry — the SINGLE source of the coordinate
 * conventions used by the editor overlay, the read-only preview, AND (mirrored,
 * via CSS) by the PDF renderer. Keeping the conventions here is what guarantees
 * editor↔preview↔PDF parity:
 *
 *   - xPct: the box LEFT edge, % of the full A4 page WIDTH (210mm), from the
 *     page left. Horizontal has no pagination ambiguity, so it stays page-
 *     anchored.
 *   - yPct: the box TOP edge, % of A4 HEIGHT (297mm), measured as an OFFSET
 *     from the document's CONTENT END (the dealer-signature carrier, which is
 *     appended at the very end of the doc → it sits just below the signatory
 *     block in the editor, the preview AND the PDF). Positive = below the
 *     content end (the signature zone); may be negative (overlapping content).
 *   - widthPct/heightPct: box size, % of page width/height.
 *   - rotationDeg: CSS clockwise-positive, about the box CENTER.
 *
 * Why content-anchored, not page-bottom-anchored: the three views paginate
 * DIFFERENTLY (editor: paged with visual gaps; preview: continuous; PDF: native
 * A4 breaks), so a page-relative % lands at different content positions in each.
 * The content end is the ONE point all three agree on, so anchoring there makes
 * "N% below the names" hold everywhere regardless of pagination.
 *
 * This module is PURE (no DOM) so the math is unit-tested. The editor/preview
 * map these %s onto a measured frame whose `topPx` IS the content-end anchor;
 * the PDF maps them to a CSS `transform: translate(...)` off the in-flow carrier
 * at the content end (see fillDealerSignature in api/_pdf/utils/template-engine).
 */

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
/** A4 in PDF points (1pt = 1/72in) — for the pdf-lib stamper (Slice 2). */
export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;

/** Box-size guards, in % of page. Keeps a signature usable + on-page. */
export const MIN_WIDTH_PCT = 5;
export const MAX_WIDTH_PCT = 80;
export const MIN_HEIGHT_PCT = 2;
export const MAX_HEIGHT_PCT = 60;

/**
 * A pixel frame for mapping placement %s within the editor sheet overlay /
 * preview sheet. `leftPx` is the page left (0); `widthPx`/`heightPx` are the
 * full A4 page in px (height derived from width via the A4 aspect). `topPx` is
 * the CONTENT-END ANCHOR Y (not the sheet top/bottom) — yPct is measured as an
 * offset from it.
 */
export interface PageFrame {
  leftPx: number;
  topPx: number;
  widthPx: number;
  heightPx: number;
}

/** A pixel box for the signature within the overlay (pre-rotation). */
export interface PxBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Keep a placement on the page: size within guards, and the box fully inside
 * 0..100 on both axes (so it can't be dragged off-page and lost). Rotation is
 * normalized to (-180, 180]; the rotated AABB can still poke past the edge —
 * that's intentional (a tilted signature near the margin), only the un-rotated
 * box is constrained.
 */
export function clampPlacement(p: DealerSignaturePlacement): DealerSignaturePlacement {
  const widthPct = clamp(p.widthPct, MIN_WIDTH_PCT, MAX_WIDTH_PCT);
  const heightPct = clamp(p.heightPct, MIN_HEIGHT_PCT, MAX_HEIGHT_PCT);
  // xPct stays a page-width coordinate: keep the box fully on-page horizontally.
  const xPct = clamp(p.xPct, 0, 100 - widthPct);
  // yPct is a SIGNED offset from the content end (% of page height), not a page
  // coordinate. Allow the signature above (negative, overlapping content) or
  // below (positive, the signature zone); bound to ±half a page so a stray drag
  // can't fling it off the document, but otherwise unconstrained.
  const yPct = clamp(p.yPct, -50, 50);
  let rotationDeg = p.rotationDeg % 360;
  if (rotationDeg > 180) rotationDeg -= 360;
  if (rotationDeg <= -180) rotationDeg += 360;
  return { xPct, yPct, widthPct, heightPct, rotationDeg };
}

/**
 * Placement → pixel box. `left`/`width`/`height` are page-% of the frame;
 * `top` is the content-end anchor (`frame.topPx`) PLUS the yPct offset.
 */
export function placementToPxBox(p: DealerSignaturePlacement, frame: PageFrame): PxBox {
  return {
    left: frame.leftPx + (p.xPct / 100) * frame.widthPx,
    top: frame.topPx + (p.yPct / 100) * frame.heightPx,
    width: (p.widthPct / 100) * frame.widthPx,
    height: (p.heightPct / 100) * frame.heightPx,
  };
}

/**
 * Pixel box within the last-page frame → placement (% of page). Inverse of
 * `placementToPxBox`; `rotationDeg` is carried through unchanged (rotation is
 * measured directly off the manipulator, not derived from the box).
 */
export function pxBoxToPlacement(
  box: PxBox,
  frame: PageFrame,
  rotationDeg: number
): DealerSignaturePlacement {
  return clampPlacement({
    xPct: ((box.left - frame.leftPx) / frame.widthPx) * 100,
    yPct: ((box.top - frame.topPx) / frame.heightPx) * 100,
    widthPct: (box.width / frame.widthPx) * 100,
    heightPct: (box.height / frame.heightPx) * 100,
    rotationDeg,
  });
}
