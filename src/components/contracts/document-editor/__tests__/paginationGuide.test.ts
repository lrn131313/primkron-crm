import { Editor } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { buildEditorExtensions } from '../editorExtensions';
import {
  computePageBreaks,
  type PageBlock,
  PaginationGuide,
  paginationPluginKey,
} from '../paginationGuide';

const block = (height: number, overrides: Partial<PageBlock> = {}): PageBlock => ({
  height,
  gapAfter: 0,
  forcesBreak: false,
  ...overrides,
});

const PAGE = 1000;

describe('computePageBreaks', () => {
  it('empty doc → one page, no breaks', () => {
    expect(computePageBreaks([], PAGE)).toEqual({ breaks: [], total: 1, lastPageUsed: 0 });
  });

  it('content that fits exactly → one page', () => {
    const result = computePageBreaks([block(400), block(600)], PAGE);
    expect(result).toEqual({ breaks: [], total: 1, lastPageUsed: 1000 });
  });

  it('overflow → break BEFORE the overflowing block', () => {
    const result = computePageBreaks([block(700), block(400)], PAGE);
    expect(result.breaks).toEqual([{ index: 1, forced: false, page: 2 }]);
    expect(result.total).toBe(2);
  });

  it('collapsed gaps count toward the page height', () => {
    // 500 + gap 100 + 450 = 1050 > 1000 → second block breaks.
    const result = computePageBreaks([block(500, { gapAfter: 100 }), block(450)], PAGE);
    expect(result.breaks).toEqual([{ index: 1, forced: false, page: 2 }]);
  });

  it('forced break → break AFTER the pageBreak node, gap not counted', () => {
    const result = computePageBreaks(
      [block(100), block(20, { forcesBreak: true, gapAfter: 999 }), block(100)],
      PAGE
    );
    expect(result.breaks).toEqual([{ index: 2, forced: true, page: 2 }]);
    expect(result.total).toBe(2);
  });

  it('forced break that itself overflows → break before AND after', () => {
    const result = computePageBreaks(
      [block(990), block(20, { forcesBreak: true }), block(100)],
      PAGE
    );
    expect(result.breaks).toEqual([
      { index: 1, forced: false, page: 2 },
      { index: 2, forced: true, page: 3 },
    ]);
    expect(result.total).toBe(3);
  });

  it('consecutive forced breaks → an empty guide page (matches print)', () => {
    const result = computePageBreaks(
      [block(20, { forcesBreak: true }), block(20, { forcesBreak: true }), block(100)],
      PAGE
    );
    expect(result.breaks).toEqual([
      { index: 1, forced: true, page: 2 },
      { index: 2, forced: true, page: 3 },
    ]);
    expect(result.total).toBe(3);
  });

  it('TRAILING forced break starts no visible sheet — not counted', () => {
    const result = computePageBreaks([block(100), block(20, { forcesBreak: true })], PAGE);
    expect(result.breaks).toEqual([]);
    expect(result.total).toBe(1);
  });

  it('oversized block covers multiple pages; the NEXT break gets the real page number', () => {
    // 2500 → pages 1-3 (used ends at 500), next 600 overflows → starts page 4.
    const result = computePageBreaks([block(2500), block(600)], PAGE);
    expect(result.breaks).toEqual([{ index: 1, forced: false, page: 4 }]);
    expect(result.total).toBe(4);
  });

  it('oversized block at an EXACT page multiple → next block starts a new page', () => {
    // 2000 = exactly 2 pages; used lands at pageHeight so the next block breaks.
    const result = computePageBreaks([block(2000), block(10)], PAGE);
    expect(result.breaks).toEqual([{ index: 1, forced: false, page: 3 }]);
    expect(result.total).toBe(3);
  });

  it('oversized block after existing content breaks first, then covers its pages', () => {
    const result = computePageBreaks([block(500), block(1500)], PAGE);
    expect(result.breaks).toEqual([{ index: 1, forced: false, page: 2 }]);
    expect(result.total).toBe(3);
  });

  it('[normal, oversized, normal] — page numbers stay consistent across the span', () => {
    // 500 | break → page 2: 1500 spans pages 2-3 (used 500) | 400 fits page 3.
    const result = computePageBreaks([block(500), block(1500), block(400)], PAGE);
    expect(result.breaks).toEqual([{ index: 1, forced: false, page: 2 }]);
    expect(result.total).toBe(3);
  });
});

describe('PaginationGuide editor integration (zero-mutation constraint)', () => {
  const DOC = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Contract' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Primul paragraf.' }] },
      { type: 'pageBreak' },
      { type: 'paragraph', content: [{ type: 'text', text: 'A doua pagină.' }] },
    ],
  };

  const mount = () =>
    new Editor({
      extensions: [...buildEditorExtensions(), PaginationGuide],
      content: DOC,
    });

  it('decoration dispatch never reaches getJSON()/getHTML()', () => {
    const editor = mount();
    const before = editor.getJSON();

    // Force a decoration set with synthetic breaks (heights are 0 in jsdom).
    editor.view.dispatch(
      editor.state.tr
        .setMeta(paginationPluginKey, {
          breaks: [
            { index: 1, forced: false, page: 2 },
            { index: 3, forced: true, page: 3 },
          ],
          total: 3,
        })
        .setMeta('preventUpdate', true)
        .setMeta('addToHistory', false)
    );

    const state = paginationPluginKey.getState(editor.state);
    expect(state?.total).toBe(3);

    expect(editor.getJSON()).toEqual(before);
    expect(editor.getHTML()).not.toContain('data-pagination-guide');
    expect(editor.getHTML()).not.toContain('orientativ');
    editor.destroy();
  });

  it('gap widget label uses the explicit page number (oversized-block safe)', () => {
    const editor = mount();
    // Simulate the oversized case: one break whose page is far beyond its
    // ordinal (block 0 spans pages 1-3).
    editor.view.dispatch(
      editor.state.tr.setMeta(paginationPluginKey, {
        breaks: [{ index: 1, forced: false, page: 4 }],
        total: 4,
      })
    );
    const widget = editor.view.dom.querySelector('[data-pagination-guide] span');
    expect(widget?.textContent).toBe('Pagina 4 din 4 · orientativ');
    editor.destroy();
  });

  it('setContent to a SHORTER doc with stale break indices does not throw', () => {
    const editor = mount();
    editor.view.dispatch(
      editor.state.tr.setMeta(paginationPluginKey, {
        breaks: [{ index: 3, forced: false, page: 2 }],
        total: 2,
      })
    );

    // Full-doc replace to a single paragraph — stale index 3 > childCount.
    expect(() => {
      editor.commands.setContent(
        { type: 'doc', content: [{ type: 'paragraph' }] },
        { emitUpdate: false }
      );
      // Force a draw-relevant read of the decoration set.
      paginationPluginKey.getState(editor.state)?.decorations.find();
    }).not.toThrow();

    expect(editor.getHTML()).not.toContain('data-pagination-guide');
    editor.destroy();
  });

  it('meta-only pagination dispatch does not emit the update event (autosave safety)', () => {
    const editor = mount();
    let updates = 0;
    editor.on('update', () => {
      updates += 1;
    });
    editor.view.dispatch(
      editor.state.tr
        .setMeta(paginationPluginKey, {
          breaks: [{ index: 1, forced: false, page: 2 }],
          total: 2,
        })
        .setMeta('preventUpdate', true)
        .setMeta('addToHistory', false)
    );
    expect(updates).toBe(0);
    editor.destroy();
  });
});
