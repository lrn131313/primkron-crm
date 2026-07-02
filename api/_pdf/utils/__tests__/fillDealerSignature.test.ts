import { describe, expect, it } from 'vitest';
import type { DealerSignatureConfig } from '../../data/fetchContractData.js';
import { fillDealerSignature } from '../template-engine.js';

/**
 * Content-anchored dealer-signature rendering (replaces the old in-flow fill +
 * the pdf-lib stamp). The carrier mirrors what `dealerSignatureNode.renderHTML`
 * emits: an empty, display:none `<div data-dealer-signature=… data-x/y/w/h/rot=…
 * data-confirmed=…>`. Only CONFIRMED carriers render — into a zero-height
 * `.dealer-signature-float` wrapper holding a transform-positioned signature.
 * Attribute order is varied to prove the regex parsing is order-tolerant.
 */
const carrier = (
  mode: string,
  opts: { confirmed?: boolean; x?: number; y?: number; w?: number; h?: number; rot?: number } = {}
): string => {
  const { confirmed = true, x = 6, y = 3, w = 28, h = 7, rot = 0 } = opts;
  return `<div data-dealer-signature="${mode}" data-mode="${mode}" data-id="s1" data-x="${x}" data-y="${y}" data-w="${w}" data-h="${h}" data-rot="${rot}" data-confirmed="${confirmed}" style="display:none"></div>`;
};

const fullSig: DealerSignatureConfig = {
  defaultMode: 'typed',
  imageBase64: 'data:image/png;base64,IMGDATA',
  drawnBase64: 'data:image/png;base64,DRAWNDATA',
  typedText: 'Ion Popescu',
  typedFont: 'caveat',
};

describe('fillDealerSignature (content-anchored)', () => {
  it('confirmed image mode → floating wrapper + <img> with the base64 data URI', () => {
    const out = fillDealerSignature(carrier('image'), fullSig);
    expect(out).toContain('class="dealer-signature-float"');
    expect(out).toContain('<img src="data:image/png;base64,IMGDATA"');
    expect(out).toContain('class="dealer-signature-img"');
    // the display:none carrier is gone — the visible signature replaces it.
    expect(out).not.toContain('display:none');
  });

  it('confirmed drawn mode → <img> from drawnBase64', () => {
    const out = fillDealerSignature(carrier('drawn'), fullSig);
    expect(out).toContain('<img src="data:image/png;base64,DRAWNDATA"');
    expect(out).not.toContain('IMGDATA');
  });

  it('confirmed typed mode → styled <span> with the mapped font family', () => {
    const out = fillDealerSignature(carrier('typed'), fullSig);
    expect(out).toContain('<span class="dealer-signature-typed"');
    expect(out).toContain("font-family: 'Caveat', cursive;");
    expect(out).toContain('Ion Popescu');
  });

  it('typed mode → maps the dancing-script slug + falls back for null', () => {
    expect(
      fillDealerSignature(carrier('typed'), { ...fullSig, typedFont: 'dancing-script' })
    ).toContain("font-family: 'Dancing Script', cursive;");
    expect(fillDealerSignature(carrier('typed'), { ...fullSig, typedFont: null })).toContain(
      "font-family: 'Dancing Script', cursive;"
    );
  });

  it('default mode → resolves to sig.defaultMode', () => {
    expect(fillDealerSignature(carrier('default'), fullSig)).toContain(
      '<span class="dealer-signature-typed"'
    );
    expect(fillDealerSignature(carrier('default'), { ...fullSig, defaultMode: 'image' })).toContain(
      '<img src="data:image/png;base64,IMGDATA"'
    );
  });

  it('HTML-escapes the typed text', () => {
    const out = fillDealerSignature(carrier('typed'), {
      ...fullSig,
      typedText: 'Tom & <Jerry> "Co"',
    });
    expect(out).toContain('Tom &amp; &lt;Jerry&gt; &quot;Co&quot;');
    expect(out).not.toContain('<Jerry>');
  });

  it('translates the placement %s into mm against the A4 page + 15mm margin', () => {
    // x=10 → tx = 10%·210 − 15 = 6.00mm; y=5 → ty = 5%·297 = 14.85mm
    // w=30 → 63.00mm; h=8 → 23.76mm; rot=12 → rotate(12deg)
    const out = fillDealerSignature(
      carrier('image', { x: 10, y: 5, w: 30, h: 8, rot: 12 }),
      fullSig
    );
    expect(out).toContain('width:63.00mm');
    expect(out).toContain('height:23.76mm');
    expect(out).toContain('transform:translate(6.00mm,14.85mm) rotate(12deg)');
    expect(out).toContain('transform-origin:center');
  });

  it('UNCONFIRMED carrier → left verbatim (drafts never print)', () => {
    const input = carrier('image', { confirmed: false });
    expect(fillDealerSignature(input, fullSig)).toBe(input);
  });

  it('leaves the carrier UNCHANGED when sig is undefined', () => {
    const input = carrier('image');
    expect(fillDealerSignature(input, undefined)).toBe(input);
  });

  it('leaves the carrier UNCHANGED when the needed content is null', () => {
    const input = carrier('image');
    expect(fillDealerSignature(input, { ...fullSig, imageBase64: null })).toBe(input);
  });

  it('leaves a default-mode carrier UNCHANGED when defaultMode is null', () => {
    const input = carrier('default');
    expect(fillDealerSignature(input, { ...fullSig, defaultMode: null })).toBe(input);
  });

  it('rejects a non-image data URI (trust-boundary guard) → carrier unchanged', () => {
    const input = carrier('image');
    expect(
      fillDealerSignature(input, { ...fullSig, imageBase64: 'data:application/pdf;base64,NOPE' })
    ).toBe(input);
  });

  it('renders MULTIPLE confirmed carriers in the same body', () => {
    const body = `<p>Furnizor</p>${carrier('image')}<p>între</p>${carrier('typed')}`;
    const out = fillDealerSignature(body, fullSig);
    expect(out).toContain('<img src="data:image/png;base64,IMGDATA"');
    expect(out).toContain('<span class="dealer-signature-typed"');
    expect((out.match(/dealer-signature-float/g) ?? []).length).toBe(2);
  });

  it('is order-tolerant — confirmed precedes the mode attr', () => {
    const reordered = `<div data-confirmed="true" data-dealer-signature="image" data-mode="image" data-x="6" data-y="3" data-w="28" data-h="7" data-rot="0" style="display:none"></div>`;
    expect(fillDealerSignature(reordered, fullSig)).toContain(
      '<img src="data:image/png;base64,IMGDATA"'
    );
  });
});
