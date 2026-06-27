import type { DealerSignaturePlacement } from './dealerSignatureNode';

/**
 * Shared signature-placement geometry — the SINGLE source of the coordinate
 * conventions used by the editor overlay AND (mirrored, in points) by the
 * pdf-lib stamper. Keeping the conventions here is what guarantees editor↔PDF
 * parity (spec 2026-06-27-dealer-signature-free-object-design §2):
 *
 *   - Percentages are of the FULL physical A4 page (210 × 297 mm), top-left
 *     origin. xPct/yPct are the signature box's LEFT/TOP edge; widthPct/
 *     heightPct its size. rotationDeg is CSS clockwise-positive, about the
 *     box CENTER.
 *   - The page is never stored; the PDF binds to the last page.
 *
 * This module is PURE (no DOM) so the math is unit-tested. The editor maps
 * these %s onto a measured last-page pixel frame; the PDF maps them onto the
 * real A4 point box with a Y-flip (see api/_lib/floatingSignatures, Slice 2).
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

/** A pixel rectangle of the last-page frame within the editor sheet overlay. */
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
  const xPct = clamp(p.xPct, 0, 100 - widthPct);
  const yPct = clamp(p.yPct, 0, 100 - heightPct);
  let rotationDeg = p.rotationDeg % 360;
  if (rotationDeg > 180) rotationDeg -= 360;
  if (rotationDeg <= -180) rotationDeg += 360;
  return { xPct, yPct, widthPct, heightPct, rotationDeg };
}

/** Placement (% of page) → pixel box within the last-page frame. */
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
