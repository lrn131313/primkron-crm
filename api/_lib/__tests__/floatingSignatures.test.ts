import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { DealerSignatureConfig } from '../../_pdf/data/fetchContractData.js';
import {
  extractFloatingSignatures,
  placementToPdfRect,
  stampFloatingSignatures,
} from '../floatingSignatures.js';

// A4 in points (pdf-lib default page size for the renderer).
const A4_W = 595.28;
const A4_H = 841.89;

// Smallest valid PNG (1×1, transparent) as a data URI — embeddable by pdf-lib.
const PNG_1x1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const config = (over: Partial<DealerSignatureConfig> = {}): DealerSignatureConfig => ({
  defaultMode: 'image',
  imageBase64: PNG_1x1,
  drawnBase64: null,
  typedText: null,
  typedFont: null,
  ...over,
});

/** The visual centre the transform must preserve, derived independently. */
function expectedCentre(xPct: number, yPct: number, w: number, h: number) {
  return { cx: (xPct / 100) * A4_W + w / 2, cy: A4_H - (yPct / 100) * A4_H - h / 2 };
}

/** Where pdf-lib actually paints the image centre given the rect it returns. */
function paintedCentre(rect: {
  x: number;
  y: number;
  width: number;
  height: number;
  rotateDeg: number;
}) {
  const t = (rect.rotateDeg * Math.PI) / 180; // pdf-lib CCW-positive
  const cx = rect.x + (rect.width / 2) * Math.cos(t) - (rect.height / 2) * Math.sin(t);
  const cy = rect.y + (rect.width / 2) * Math.sin(t) + (rect.height / 2) * Math.cos(t);
  return { cx, cy };
}

describe('placementToPdfRect', () => {
  it('rotation=0 collapses to a plain top-left → bottom-left y-flip', () => {
    // imgW=100, imgH=50 → aspect 0.5
    const rect = placementToPdfRect(
      { xPct: 12, yPct: 80, widthPct: 28, rotationDeg: 0 },
      A4_W,
      A4_H,
      100,
      50
    );
    const w = 0.28 * A4_W;
    const h = w * 0.5;
    expect(rect.width).toBeCloseTo(w, 4);
    expect(rect.height).toBeCloseTo(h, 4);
    expect(rect.x).toBeCloseTo(0.12 * A4_W, 4);
    expect(rect.y).toBeCloseTo(A4_H - 0.8 * A4_H - h, 4);
    expect(rect.rotateDeg).toBeCloseTo(0, 10); // -0 (== 0) for unrotated
  });

  it('derives height from image aspect, never heightPct', () => {
    // square image → h == w
    const sq = placementToPdfRect(
      { xPct: 0, yPct: 0, widthPct: 20, rotationDeg: 0 },
      A4_W,
      A4_H,
      64,
      64
    );
    expect(sq.height).toBeCloseTo(sq.width, 4);
    // 4:1 wide image → h == w/4
    const wide = placementToPdfRect(
      { xPct: 0, yPct: 0, widthPct: 20, rotationDeg: 0 },
      A4_W,
      A4_H,
      400,
      100
    );
    expect(wide.height).toBeCloseTo(wide.width / 4, 4);
  });

  it('negates CSS clockwise rotation into pdf-lib CCW', () => {
    const rect = placementToPdfRect(
      { xPct: 30, yPct: 50, widthPct: 25, rotationDeg: 37 },
      A4_W,
      A4_H,
      200,
      80
    );
    expect(rect.rotateDeg).toBe(-37);
  });

  it('keeps the image CENTRE on the visual centre for every rotation (CSS-center-origin parity)', () => {
    for (const rotationDeg of [0, 30, 90, -45, 180]) {
      const widthPct = 28;
      const imgW = 160;
      const imgH = 60;
      const rect = placementToPdfRect(
        { xPct: 18, yPct: 72, widthPct, rotationDeg },
        A4_W,
        A4_H,
        imgW,
        imgH
      );
      const want = expectedCentre(18, 72, rect.width, rect.height);
      const got = paintedCentre(rect);
      expect(got.cx).toBeCloseTo(want.cx, 3);
      expect(got.cy).toBeCloseTo(want.cy, 3);
    }
  });

  it('reads page size per page (margin-agnostic — never hardcodes A4)', () => {
    const W = 612;
    const H = 792; // US Letter
    const rect = placementToPdfRect(
      { xPct: 50, yPct: 0, widthPct: 10, rotationDeg: 0 },
      W,
      H,
      10,
      10
    );
    expect(rect.x).toBeCloseTo(0.5 * W, 4);
    expect(rect.width).toBeCloseTo(0.1 * W, 4);
  });
});

describe('extractFloatingSignatures', () => {
  const node = (attrs: Record<string, unknown>) => ({ type: 'dealerSignature', attrs });
  const doc = (...nodes: unknown[]) => ({ type: 'doc', content: nodes });

  it('returns only confirmed placements with finite geometry', () => {
    const body = doc(
      node({
        id: 'a',
        mode: 'image',
        xPct: 10,
        yPct: 80,
        widthPct: 25,
        heightPct: 7,
        rotationDeg: 0,
        confirmed: true,
      }),
      node({ id: 'b', mode: 'image', xPct: 10, yPct: 80, widthPct: 25, confirmed: false }), // unconfirmed
      { type: 'paragraph', content: [{ type: 'text', text: 'hi' }] }
    );
    const out = extractFloatingSignatures(body);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('a');
    expect(out[0].mode).toBe('image');
  });

  it('finds signatures nested anywhere in the tree', () => {
    const body = doc({
      type: 'blockquote',
      content: [
        node({ id: 'deep', mode: 'drawn', xPct: 5, yPct: 90, widthPct: 30, confirmed: true }),
      ],
    });
    expect(extractFloatingSignatures(body).map((p) => p.id)).toEqual(['deep']);
  });

  it('normalizes an unknown mode to default', () => {
    const body = doc(
      node({ id: 'x', mode: 'weird', xPct: 1, yPct: 1, widthPct: 10, confirmed: true })
    );
    expect(extractFloatingSignatures(body)[0].mode).toBe('default');
  });

  it('drops confirmed nodes with non-finite geometry', () => {
    const body = doc(
      node({ id: 'nan', mode: 'image', xPct: Number.NaN, yPct: 80, widthPct: 25, confirmed: true })
    );
    expect(extractFloatingSignatures(body)).toHaveLength(0);
  });

  it('returns [] for empty / malformed input', () => {
    expect(extractFloatingSignatures(null)).toHaveLength(0);
    expect(extractFloatingSignatures(undefined)).toHaveLength(0);
    expect(extractFloatingSignatures('nope')).toHaveLength(0);
    expect(extractFloatingSignatures({ type: 'doc' })).toHaveLength(0);
  });
});

describe('stampFloatingSignatures', () => {
  async function blankA4(): Promise<Uint8Array> {
    const d = await PDFDocument.create();
    d.addPage([A4_W, A4_H]);
    d.addPage([A4_W, A4_H]); // two pages — confirm last-page binding
    return d.save();
  }
  const confirmedDoc = () => ({
    type: 'doc',
    content: [
      {
        type: 'dealerSignature',
        attrs: {
          id: 's1',
          mode: 'image',
          xPct: 12,
          yPct: 80,
          widthPct: 28,
          heightPct: 7,
          rotationDeg: 0,
          confirmed: true,
        },
      },
    ],
  });

  it('no-op (returns the same bytes) when there are no confirmed placements', async () => {
    const bytes = await blankA4();
    const out = await stampFloatingSignatures(bytes, { type: 'doc', content: [] }, config(), 'c1');
    expect(out).toBe(bytes); // identity — no load/save round-trip
  });

  it('no-op when config is null', async () => {
    const bytes = await blankA4();
    const out = await stampFloatingSignatures(bytes, confirmedDoc(), null, 'c1');
    expect(out).toBe(bytes);
  });

  it('no-op when the only placement is typed (no PNG yet — Slice 3)', async () => {
    const bytes = await blankA4();
    const typed = {
      type: 'doc',
      content: [
        {
          type: 'dealerSignature',
          attrs: { id: 't', mode: 'typed', xPct: 12, yPct: 80, widthPct: 28, confirmed: true },
        },
      ],
    };
    const out = await stampFloatingSignatures(bytes, typed, config({ defaultMode: 'typed' }), 'c1');
    expect(out).toBe(bytes);
  });

  it('stamps a confirmed image signature and returns a valid, larger PDF', async () => {
    const bytes = await blankA4();
    const out = await stampFloatingSignatures(bytes, confirmedDoc(), config(), 'c1');
    expect(out).not.toBe(bytes);
    expect(out.length).toBeGreaterThan(bytes.length);
    // Re-loads as a valid 2-page PDF (page count preserved).
    const reloaded = await PDFDocument.load(out);
    expect(reloaded.getPageCount()).toBe(2);
  });
});
