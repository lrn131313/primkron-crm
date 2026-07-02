import { describe, expect, it } from 'vitest';
import type { DealerSignaturePlacement } from '../dealerSignatureNode';
import {
  clampPlacement,
  MAX_WIDTH_PCT,
  MIN_WIDTH_PCT,
  type PageFrame,
  placementToPxBox,
  pxBoxToPlacement,
} from '../signatureGeometry';

const frame: PageFrame = { leftPx: 100, topPx: 50, widthPx: 800, heightPx: 1131 };

const place = (p: Partial<DealerSignaturePlacement>): DealerSignaturePlacement => ({
  xPct: 10,
  yPct: 80,
  widthPct: 28,
  heightPct: 7,
  rotationDeg: 0,
  ...p,
});

describe('signatureGeometry', () => {
  it('placementToPxBox maps % onto the page frame', () => {
    const box = placementToPxBox(place({ xPct: 50, yPct: 50, widthPct: 25, heightPct: 10 }), frame);
    expect(box.left).toBeCloseTo(100 + 0.5 * 800); // 500
    expect(box.top).toBeCloseTo(50 + 0.5 * 1131); // 615.5
    expect(box.width).toBeCloseTo(0.25 * 800); // 200
    expect(box.height).toBeCloseTo(0.1 * 1131); // 113.1
  });

  it('pxBoxToPlacement round-trips placementToPxBox', () => {
    // yPct is a signed offset from the content anchor (clamped ±50) — keep the
    // round-trip input within range so clampPlacement doesn't alter it.
    const original = place({ xPct: 33, yPct: 21, widthPct: 22, heightPct: 9, rotationDeg: 15 });
    const box = placementToPxBox(original, frame);
    const back = pxBoxToPlacement(box, frame, original.rotationDeg);
    expect(back.xPct).toBeCloseTo(original.xPct);
    expect(back.yPct).toBeCloseTo(original.yPct);
    expect(back.widthPct).toBeCloseTo(original.widthPct);
    expect(back.heightPct).toBeCloseTo(original.heightPct);
    expect(back.rotationDeg).toBe(15);
  });

  it('clampPlacement keeps the box on-page and within size guards', () => {
    const tooBig = clampPlacement(place({ widthPct: 200, xPct: 90 }));
    expect(tooBig.widthPct).toBe(MAX_WIDTH_PCT);
    expect(tooBig.xPct).toBeLessThanOrEqual(100 - MAX_WIDTH_PCT);

    const tooSmall = clampPlacement(place({ widthPct: 1 }));
    expect(tooSmall.widthPct).toBe(MIN_WIDTH_PCT);

    // xPct stays a page coordinate (clamped on-page); yPct is a SIGNED offset
    // from the content anchor, clamped to ±50 (not a page coordinate).
    const offPage = clampPlacement(place({ xPct: -20, yPct: 130, widthPct: 30, heightPct: 10 }));
    expect(offPage.xPct).toBe(0);
    expect(offPage.yPct).toBe(50);

    // a negative offset (signature above the content end, overlapping content)
    // is allowed, down to the −50 bound.
    expect(clampPlacement(place({ yPct: -80 })).yPct).toBe(-50);
  });

  it('clampPlacement normalizes rotation to (-180, 180]', () => {
    expect(clampPlacement(place({ rotationDeg: 270 })).rotationDeg).toBe(-90);
    expect(clampPlacement(place({ rotationDeg: -270 })).rotationDeg).toBe(90);
    expect(clampPlacement(place({ rotationDeg: 45 })).rotationDeg).toBe(45);
  });
});
