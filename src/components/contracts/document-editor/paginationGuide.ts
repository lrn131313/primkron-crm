import { Extension } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';

/**
 * Pagination GUIDE — visual-only page boundaries for the document editor.
 *
 * Spec: docs/superpowers/specs/2026-06-12-editor-pagination-guide-design.md
 *
 * The document body is a LEGAL artifact (chip freeze, server-side PDF,
 * Documenso anchors), so pagination lives entirely in the view layer as
 * widget decorations: nothing here may ever reach getJSON()/getHTML().
 * Decorations are not serialized by ProseMirror — the editor-level test
 * in __tests__/paginationGuide.test.ts pins that constraint in CI.
 *
 * State model (crash safety): breaks are TOP-LEVEL CHILD INDICES, never
 * absolute positions. apply() rebuilds the DecorationSet against the
 * CURRENT doc on every docChanged transaction, clamping each index to
 * doc.childCount — a full-doc setContent (recovery dialog, chip freeze)
 * or a large delete can therefore never produce an out-of-range widget
 * position (RangeError → white-screen).
 *
 * Recompute trigger: PluginView.update gated on doc identity — NOT the
 * Tiptap 'update' event. „Marchează generat" replaces the doc with
 * { emitUpdate: false } (preventUpdate meta), which an event-driven
 * recompute would miss right after the legally-sensitive freeze.
 */

export interface PaginationGuideStorage {
  /** Current guide page count — published by the recompute, read by PageCountBadge. */
  total: number;
  /**
   * Schedules a re-measure for height-only changes the plugin cannot see
   * (async chip data resolving rewraps lines without a doc change). Set by
   * the PluginView while mounted; undefined after destroy.
   */
  requestMeasure?: () => void;
}

declare module '@tiptap/core' {
  interface Storage {
    paginationGuide: PaginationGuideStorage;
  }
}

/**
 * A4 usable height between the PDF chrome margins: 297 − 28 top − 24 bottom.
 * Known divergence: `cvc_national` prints chromeless with 20/20 margins
 * (257mm usable), so its guide breaks ~12mm early per page — within the
 * advertised „orientativ" tolerance for the single official-form type.
 */
export const PAGE_CONTENT_HEIGHT_MM = 245;
const MM_TO_PX = 96 / 25.4;
export const PAGE_CONTENT_HEIGHT_PX = PAGE_CONTENT_HEIGHT_MM * MM_TO_PX;

const RECOMPUTE_DEBOUNCE_MS = 150;

export interface PageBlock {
  /** offsetHeight of the rendered block. */
  height: number;
  /**
   * Collapsed CSS gap to the NEXT block: max(marginBottom, marginTop(next)).
   * Adjacent siblings collapse their margins — summing both sides per block
   * over-counts roughly a paragraph of phantom height per dense page.
   */
  gapAfter: number;
  /** True for the explicit `pageBreak` node — forces a new page after it. */
  forcesBreak: boolean;
}

export interface PageBreakEntry {
  /** Page starts BEFORE the block at `index` (insertion point for the gap widget). */
  index: number;
  forced: boolean;
  /**
   * The page NUMBER that starts at this break. Explicit, not derivable from
   * the break ordinal: an oversized block advances the page counter without
   * emitting break entries, so ordinal counting would mislabel every gap
   * after it (review finding, 2 independent lenses).
   */
  page: number;
}

export interface PageBreakResult {
  breaks: PageBreakEntry[];
  total: number;
}

/**
 * Pure pagination: walk top-level blocks accumulating height; emit a break
 * before any block that would overflow, and after any explicit pageBreak.
 * Oversized blocks (taller than a page) stay unsplit — guide semantics —
 * but advance the page counter by every full page they cover.
 */
export function computePageBreaks(blocks: PageBlock[], pageHeight: number): PageBreakResult {
  const breaks: PageBreakEntry[] = [];
  let total = 1;
  let used = 0;

  for (let i = 0; i < blocks.length; i++) {
    const { height, gapAfter, forcesBreak } = blocks[i];

    if (used > 0 && used + height > pageHeight) {
      total += 1;
      breaks.push({ index: i, forced: false, page: total });
      used = 0;
    }

    if (height > pageHeight) {
      // Unsplit oversized block: it covers ceil(h/pageH) pages on its own.
      // `used` lands at h − (pages−1)×pageH; at an exact multiple that is
      // pageHeight itself, so the very next block breaks — no `% == 0`
      // spurious-fit edge.
      const pagesCovered = Math.ceil(height / pageHeight);
      total += pagesCovered - 1;
      used = height - (pagesCovered - 1) * pageHeight;
    } else {
      used += height;
    }

    if (forcesBreak) {
      // A trailing pageBreak (last block) starts no visible sheet — counting
      // it would inflate the badge to N+1 with only N sheets on screen.
      if (i < blocks.length - 1) {
        total += 1;
        breaks.push({ index: i + 1, forced: true, page: total });
      }
      used = 0;
    } else {
      used += gapAfter;
    }
  }

  return { breaks, total };
}

type GuideState = PageBreakResult & { decorations: DecorationSet };

export const paginationPluginKey = new PluginKey<GuideState>('paginationGuide');

const EMPTY_RESULT: PageBreakResult = { breaks: [], total: 1 };

function sameBreaks(a: PageBreakResult, b: PageBreakResult): boolean {
  if (a.total !== b.total || a.breaks.length !== b.breaks.length) return false;
  return a.breaks.every(
    (x, i) =>
      x.index === b.breaks[i].index &&
      x.forced === b.breaks[i].forced &&
      x.page === b.breaks[i].page
  );
}

/**
 * The gap widget: bottom edge of the finished sheet → opaque desk-colored
 * gap with the guide label → top edge of the next sheet. Bleeds across the
 * paper's horizontal padding (-mx) so it spans the full sheet width; the
 * paper container keeps its own corners for page-1-top / last-page-bottom.
 *
 * pointer-events:none on the root — clicks fall through and ProseMirror's
 * posAtCoords places the caret at the nearest block boundary. Only the
 * label span re-enables pointer events (tooltip).
 */
function buildGapWidget(pageNumber: number, total: number, forced: boolean): HTMLElement {
  const root = document.createElement('div');
  root.setAttribute('data-pagination-guide', 'true');
  root.contentEditable = 'false';
  // -mx must mirror the paper's horizontal padding (px-[15mm]).
  root.className = 'pointer-events-none select-none -mx-[15mm] my-0';

  const bottomEdge = document.createElement('div');
  bottomEdge.className = 'h-[8mm] bg-white rounded-b-sm shadow-md dark:shadow-black/40';

  const gap = document.createElement('div');
  gap.className = 'flex items-end justify-end px-3 pb-1 h-9';
  gap.style.background = 'color-mix(in srgb, hsl(var(--muted)) 30%, hsl(var(--card)))';

  const label = document.createElement('span');
  label.className = 'pointer-events-auto text-[11px] leading-none text-muted-foreground';
  label.textContent = `Pagina ${pageNumber} din ${total} · orientativ${forced ? ' · întrerupere manuală' : ''}`;
  label.title =
    'Delimitare orientativă a paginilor din PDF. Numerotarea nu apare pe contractul final.';
  gap.appendChild(label);

  const topEdge = document.createElement('div');
  topEdge.className = 'h-[8mm] bg-white rounded-t-sm';

  root.appendChild(bottomEdge);
  root.appendChild(gap);
  root.appendChild(topEdge);
  return root;
}

/**
 * Rebuild decorations from child-index breaks against the CURRENT doc.
 * Indices beyond childCount (stale after a shrink) are dropped — never
 * clamped onto another block, which would draw a phantom gap.
 */
function buildDecorations(doc: PMNode, result: PageBreakResult) {
  const childPositions: number[] = [];
  doc.forEach((_node, offset) => {
    childPositions.push(offset);
  });

  const decorations: Decoration[] = [];
  for (const brk of result.breaks) {
    if (brk.index >= childPositions.length) continue;
    const pos = childPositions[brk.index];
    decorations.push(
      Decoration.widget(pos, () => buildGapWidget(brk.page, result.total, brk.forced), {
        side: -1,
        key: `pg-${brk.page}-${result.total}-${brk.forced ? 'f' : 'a'}`,
        ignoreSelection: true,
      })
    );
  }
  return DecorationSet.create(doc, decorations);
}

/** Measure top-level blocks via doc.forEach + view.nodeDOM (never returns our widgets). */
function measureBlocks(view: EditorView): PageBlock[] {
  const blocks: PageBlock[] = [];
  const margins: { top: number; bottom: number }[] = [];

  view.state.doc.forEach((node, offset) => {
    const dom = view.nodeDOM(offset);
    if (!(dom instanceof HTMLElement)) {
      // forcesBreak comes from the DOC node, not the DOM — a momentarily
      // unmeasurable manual break must not lose its boundary semantics.
      blocks.push({ height: 0, gapAfter: 0, forcesBreak: node.type.name === 'pageBreak' });
      margins.push({ top: 0, bottom: 0 });
      return;
    }
    const style = window.getComputedStyle(dom);
    blocks.push({
      height: dom.offsetHeight,
      gapAfter: 0,
      forcesBreak: node.type.name === 'pageBreak',
    });
    margins.push({
      top: Number.parseFloat(style.marginTop) || 0,
      bottom: Number.parseFloat(style.marginBottom) || 0,
    });
  });

  for (let i = 0; i < blocks.length - 1; i++) {
    blocks[i].gapAfter = Math.max(margins[i].bottom, margins[i + 1].top);
  }
  return blocks;
}

export const PaginationGuide = Extension.create({
  name: 'paginationGuide',

  // Consumers (PageCountBadge) read the total from editor.storage, NOT via
  // paginationPluginKey.getState: a PluginKey lookup is identity-bound to
  // the module instance, and Vite HMR can leave the editor built with one
  // copy of this module while a consumer imports another (key becomes
  // 'paginationGuide$1' → getState silently undefined). Storage hangs off
  // the editor INSTANCE and is immune to that.
  addStorage() {
    return { total: 1 };
  },

  addProseMirrorPlugins() {
    const extensionStorage = this.storage;
    return [
      new Plugin<GuideState>({
        key: paginationPluginKey,

        state: {
          init: (_config, state) => ({
            ...EMPTY_RESULT,
            decorations: buildDecorations(state.doc, EMPTY_RESULT),
          }),
          apply(tr, value, _oldState, newState) {
            const meta = tr.getMeta(paginationPluginKey) as PageBreakResult | undefined;
            if (meta) {
              return { ...meta, decorations: buildDecorations(newState.doc, meta) };
            }
            if (tr.docChanged) {
              // Same canonical indices, rebuilt against the new doc (stale
              // indices are dropped inside buildDecorations). The debounced
              // recompute follows with fresh measurements.
              const result = { breaks: value.breaks, total: value.total };
              return { ...result, decorations: buildDecorations(newState.doc, result) };
            }
            return value;
          },
        },

        props: {
          decorations(state) {
            return paginationPluginKey.getState(state)?.decorations;
          },
        },

        view(view) {
          // Per-instance lifecycle state — the editor is destroyed/recreated
          // on tab switches and id/readonly changes; module-level state would
          // corrupt across the two mount surfaces.
          let timer: ReturnType<typeof setTimeout> | null = null;
          let destroyed = false;
          let lastWidth = view.dom.clientWidth;

          const recompute = () => {
            if (destroyed) return;
            const blocks = measureBlocks(view);
            const result = computePageBreaks(blocks, PAGE_CONTENT_HEIGHT_PX);
            const current = paginationPluginKey.getState(view.state);
            if (current && sameBreaks(current, result)) return;
            // Publish BEFORE dispatch — the 'transaction' event the dispatch
            // fires is what re-renders the badge.
            extensionStorage.total = result.total;
            view.dispatch(
              view.state.tr
                .setMeta(paginationPluginKey, result)
                .setMeta('preventUpdate', true)
                .setMeta('addToHistory', false)
            );
          };

          const schedule = () => {
            if (destroyed) return;
            if (timer) clearTimeout(timer);
            timer = setTimeout(recompute, RECOMPUTE_DEBOUNCE_MS);
          };

          // Width-gated: height changes are caused by typing (already
          // covered by update) and by our own widgets — reacting to them
          // would just churn. Width changes (sidebar collapse, zoom,
          // window resize) rewrap text and need a fresh measurement.
          const observer =
            typeof ResizeObserver === 'undefined'
              ? null
              : new ResizeObserver(() => {
                  const width = view.dom.clientWidth;
                  if (width !== lastWidth) {
                    lastWidth = width;
                    schedule();
                  }
                });
          observer?.observe(view.dom);

          // Fonts swap silently after first paint and change every wrap.
          document.fonts?.ready?.then(() => {
            if (!destroyed) schedule();
          });

          // Height-only invalidation channel for the React layer: async chip
          // data (customer/car/BNR queries) resolves AFTER the initial
          // recompute and rewraps lines with no doc change and no width
          // change — nothing else would re-measure until the next keystroke.
          extensionStorage.requestMeasure = schedule;

          schedule();

          return {
            update(_view, prevState) {
              if (!prevState.doc.eq(view.state.doc)) schedule();
            },
            destroy() {
              destroyed = true;
              if (timer) clearTimeout(timer);
              observer?.disconnect();
              if (extensionStorage.requestMeasure === schedule) {
                extensionStorage.requestMeasure = undefined;
              }
            },
          };
        },
      }),
    ];
  },
});
