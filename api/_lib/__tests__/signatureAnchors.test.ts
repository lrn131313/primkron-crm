import { describe, expect, it } from 'vitest';
import { buildAnchorFields, countSignatureAnchors } from '../signatureAnchors.js';

describe('countSignatureAnchors', () => {
  it('returns zero for empty / non-object input', () => {
    expect(countSignatureAnchors(null)).toEqual({ dealer: 0, customer: 0 });
    expect(countSignatureAnchors(undefined)).toEqual({ dealer: 0, customer: 0 });
    expect(countSignatureAnchors('string')).toEqual({ dealer: 0, customer: 0 });
  });

  it('counts top-level anchors', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'hi' }] },
        { type: 'signatureAnchor', attrs: { signer: 'dealer' } },
        { type: 'signatureAnchor', attrs: { signer: 'customer' } },
      ],
    };
    expect(countSignatureAnchors(doc)).toEqual({ dealer: 1, customer: 1 });
  });

  it('counts nested anchors recursively', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'blockquote',
          content: [
            { type: 'signatureAnchor', attrs: { signer: 'dealer' } },
            { type: 'signatureAnchor', attrs: { signer: 'dealer' } },
          ],
        },
        { type: 'signatureAnchor', attrs: { signer: 'customer' } },
      ],
    };
    expect(countSignatureAnchors(doc)).toEqual({ dealer: 2, customer: 1 });
  });

  it('defaults to dealer when signer is missing/unknown', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'signatureAnchor', attrs: {} },
        { type: 'signatureAnchor' },
        { type: 'signatureAnchor', attrs: { signer: 'banana' } },
      ],
    };
    expect(countSignatureAnchors(doc)).toEqual({ dealer: 3, customer: 0 });
  });

  it('returns zero when document has no anchors', () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }],
    };
    expect(countSignatureAnchors(doc)).toEqual({ dealer: 0, customer: 0 });
  });
});

describe('buildAnchorFields', () => {
  const recipientIds = { customer: 100, dealer: 200 };

  it('returns no fields when both signers have zero anchors', () => {
    const fields = buildAnchorFields({
      recipientIds,
      anchors: { dealer: 0, customer: 0 },
      pageCount: 3,
    });
    expect(fields).toEqual([]);
  });

  it('places customer field on the right column of the last page', () => {
    const fields = buildAnchorFields({
      recipientIds,
      anchors: { dealer: 0, customer: 1 },
      pageCount: 4,
    });
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({
      type: 'SIGNATURE',
      recipientId: 100,
      pageNumber: 4,
      pageX: 60,
      pageY: 72,
    });
  });

  it('places dealer field on the left column of the last page', () => {
    const fields = buildAnchorFields({
      recipientIds,
      anchors: { dealer: 1, customer: 0 },
      pageCount: 2,
    });
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({
      recipientId: 200,
      pageNumber: 2,
      pageX: 8,
    });
  });

  it('stacks multiple anchors per signer vertically', () => {
    const fields = buildAnchorFields({
      recipientIds,
      anchors: { dealer: 0, customer: 3 },
      pageCount: 1,
    });
    expect(fields).toHaveLength(3);
    expect(fields.map((f) => f.pageY)).toEqual([72, 82, 88]); // 0, +10, +16 (clamped at 88)
  });

  it('skips signers without a recipientId mapping', () => {
    const fields = buildAnchorFields({
      recipientIds: { customer: 100 }, // dealer missing
      anchors: { dealer: 2, customer: 1 },
      pageCount: 1,
    });
    expect(fields).toHaveLength(1);
    expect(fields[0].recipientId).toBe(100);
  });

  it('falls back to page 1 when pageCount is invalid', () => {
    const fields = buildAnchorFields({
      recipientIds,
      anchors: { dealer: 1, customer: 1 },
      pageCount: 0,
    });
    expect(fields.every((f) => f.pageNumber === 1)).toBe(true);
  });
});
