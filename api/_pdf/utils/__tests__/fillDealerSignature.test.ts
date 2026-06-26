import { describe, expect, it } from 'vitest';
import type { DealerSignatureConfig } from '../../data/fetchContractData.js';
import { fillDealerSignature } from '../template-engine.js';

/**
 * #5 Phase 3 — pure-injection logic for the dealer signature.
 *
 * The placeholder markup mirrors what `dealerSignatureNode.renderHTML` emits
 * (via Tiptap's `mergeAttributes`): a `<div>` carrying `data-dealer-signature`
 * + `data-mode` + a Tailwind class string, with the literal label
 * "Semnătură Vânzător" as inner text. Attribute order is intentionally varied
 * across cases to prove the regex is order-tolerant.
 */
const LABEL = 'Semnătură Vânzător';

const placeholder = (mode: string) =>
  `<div data-mode="${mode}" data-dealer-signature="${mode}" class="mt-10 pt-1.5 border-t border-border text-center text-xs font-medium text-foreground">${LABEL}</div>`;

const fullSig: DealerSignatureConfig = {
  defaultMode: 'typed',
  imageBase64: 'data:image/png;base64,IMGDATA',
  drawnBase64: 'data:image/png;base64,DRAWNDATA',
  typedText: 'Ion Popescu',
  typedFont: 'caveat',
};

describe('fillDealerSignature', () => {
  it('image mode → injects an <img> with the base64 data URI', () => {
    const out = fillDealerSignature(placeholder('image'), fullSig);
    expect(out).toContain('<img src="data:image/png;base64,IMGDATA"');
    expect(out).toContain('class="dealer-signature-img"');
    expect(out).toContain('alt="Semnătură vânzător"');
    // Outer div + label retained.
    expect(out).toContain('data-dealer-signature="image"');
    expect(out).toContain(LABEL);
  });

  it('drawn mode → injects an <img> from drawnBase64', () => {
    const out = fillDealerSignature(placeholder('drawn'), fullSig);
    expect(out).toContain('<img src="data:image/png;base64,DRAWNDATA"');
    expect(out).not.toContain('IMGDATA');
  });

  it('typed mode → injects a styled <span> with the mapped font family', () => {
    const out = fillDealerSignature(placeholder('typed'), fullSig);
    expect(out).toContain('<span class="dealer-signature-typed"');
    expect(out).toContain("font-family: 'Caveat', cursive;");
    expect(out).toContain('Ion Popescu');
  });

  it('typed mode → maps the dancing-script slug to Dancing Script', () => {
    const out = fillDealerSignature(placeholder('typed'), {
      ...fullSig,
      typedFont: 'dancing-script',
    });
    expect(out).toContain("font-family: 'Dancing Script', cursive;");
  });

  it('typed mode → falls back to Dancing Script for an unknown/null slug', () => {
    const out = fillDealerSignature(placeholder('typed'), { ...fullSig, typedFont: null });
    expect(out).toContain("font-family: 'Dancing Script', cursive;");
  });

  it('default mode → resolves to sig.defaultMode', () => {
    // defaultMode = 'typed' → resolves to the typed span.
    const out = fillDealerSignature(placeholder('default'), fullSig);
    expect(out).toContain('<span class="dealer-signature-typed"');
    expect(out).toContain('Ion Popescu');

    // defaultMode = 'image' → resolves to the image.
    const outImg = fillDealerSignature(placeholder('default'), {
      ...fullSig,
      defaultMode: 'image',
    });
    expect(outImg).toContain('<img src="data:image/png;base64,IMGDATA"');
  });

  it('HTML-escapes the typed text', () => {
    const out = fillDealerSignature(placeholder('typed'), {
      ...fullSig,
      typedText: 'Tom & <Jerry> "Co"',
    });
    expect(out).toContain('Tom &amp; &lt;Jerry&gt; &quot;Co&quot;');
    expect(out).not.toContain('<Jerry>');
  });

  it('leaves the placeholder UNCHANGED when sig is undefined', () => {
    const input = placeholder('image');
    expect(fillDealerSignature(input, undefined)).toBe(input);
  });

  it('leaves the placeholder UNCHANGED when the needed content is null', () => {
    // image mode but imageBase64 is null.
    const input = placeholder('image');
    const out = fillDealerSignature(input, { ...fullSig, imageBase64: null });
    expect(out).toBe(input);
    expect(out).toContain(LABEL);
  });

  it('leaves a default-mode placeholder UNCHANGED when defaultMode is null', () => {
    const input = placeholder('default');
    const out = fillDealerSignature(input, { ...fullSig, defaultMode: null });
    expect(out).toBe(input);
  });

  it('rejects a non-image data URI (trust-boundary guard) → placeholder unchanged', () => {
    // A file uploaded outside the validating Settings UI could yield a
    // non-image content-type from urlToBase64; the guard skips it.
    const input = placeholder('image');
    const out = fillDealerSignature(input, {
      ...fullSig,
      imageBase64: 'data:application/pdf;base64,NOTANIMAGE',
    });
    expect(out).toBe(input);
    expect(out).toContain(LABEL);
  });

  it('fills MULTIPLE placeholders in the same body', () => {
    const body = `<p>Furnizor</p>${placeholder('image')}<p>între</p>${placeholder('typed')}`;
    const out = fillDealerSignature(body, fullSig);
    expect(out).toContain('<img src="data:image/png;base64,IMGDATA"');
    expect(out).toContain('<span class="dealer-signature-typed"');
    // Both labels still present.
    expect((out.match(new RegExp(LABEL, 'g')) ?? []).length).toBe(2);
  });

  it('is order-tolerant — matches when data-dealer-signature precedes data-mode', () => {
    const reordered = `<div class="x" data-dealer-signature="image" data-mode="image">${LABEL}</div>`;
    const out = fillDealerSignature(reordered, fullSig);
    expect(out).toContain('<img src="data:image/png;base64,IMGDATA"');
  });
});
