import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { DealerSignatureNodeView } from './DealerSignatureNodeView';

/**
 * `dealerSignature` — the dealer's RENDERED signature, now a FREE-FLOATING
 * object (drag / resize / rotate, placed anywhere on the LAST page).
 *
 * Distinct from `signatureAnchor` (the legacy amber Documenso placeholder,
 * being removed): this node renders the dealer's ACTUAL configured signature
 * — image, typed (handwriting font), or drawn — resolved from
 * `dealership_settings` by mode. The dealer configures the 3 modes in Settings
 * (SignaturePanel); in the document they PLACE + manipulate it.
 *
 * ARCHITECTURE — free-floating overlay (spec
 * docs/superpowers/specs/2026-06-27-dealer-signature-free-object-design.md).
 * The node is a zero-height in-flow ATOM so it never perturbs the pagination
 * guide (measureBlocks sees height 0); the visible signature is portaled into
 * an absolute overlay (`SignatureOverlayLayer`) and positioned from the
 * geometry attrs below. Coordinates are PERCENTAGES of the full physical A4
 * page (210 × 297 mm), top-left origin — the ONE base shared by the editor
 * overlay and the pdf-lib stamper, so editor↔PDF parity is exact. The page is
 * NOT stored: the PDF stamper binds to the LAST page (getPageCount()-1), which
 * both layout engines agree on even when they disagree on page count.
 *
 * renderHTML emits a hidden data-carrier (the floating visual comes from the
 * NodeView in the editor and from pdf-lib at PDF time — never from in-flow
 * HTML), so body_json / body_html round-trip every placement attr losslessly.
 */

/**
 * `default` resolves to the dealer's `signature_default_mode` at render time.
 * The manual picker places a specific mode.
 */
export type DealerSignatureMode = 'default' | 'image' | 'typed' | 'drawn';

/** Geometry attrs — all percentages are of the full physical A4 page. */
export interface DealerSignaturePlacement {
  xPct: number; // 0..100 LEFT edge, % of page width (210mm)
  yPct: number; // 0..100 TOP edge, % of page height (297mm)
  widthPct: number; // width, % of page width
  heightPct: number; // height, % of page height (editor render; PDF derives h from image aspect)
  rotationDeg: number; // CSS clockwise-positive degrees
}

/**
 * Default placement for a freshly inserted signature — lower-right of the page,
 * in the closing/signature zone. Tuned to sit near the VÂNZĂTOR column; the
 * dealer drags/resizes from here.
 */
export const DEFAULT_SIGNATURE_PLACEMENT: DealerSignaturePlacement = {
  xPct: 12,
  yPct: 80,
  widthPct: 28,
  heightPct: 7,
  rotationDeg: 0,
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    dealerSignature: {
      insertDealerSignature: (mode: DealerSignatureMode) => ReturnType;
      updateDealerSignaturePlacement: (
        id: string,
        patch: Partial<DealerSignaturePlacement>
      ) => ReturnType;
      setDealerSignatureConfirmed: (id: string, confirmed: boolean) => ReturnType;
      removeDealerSignature: (id: string) => ReturnType;
    };
  }
}

/** Stable per-node id so the overlay can target a node across re-renders. */
function newSignatureId(): string {
  // Browser + Node 19+ both expose crypto.randomUUID; addCommands bodies only
  // run in the browser editor (never under the tsx seed's generateHTML).
  return globalThis.crypto.randomUUID();
}

/** Numeric data-attr helper: parse a finite number from `dataKey`, else fallback. */
function numAttr(dataKey: string, fallback: number) {
  return {
    default: fallback,
    parseHTML: (el: HTMLElement) => {
      const raw = el.getAttribute(dataKey);
      const n = raw == null ? fallback : Number.parseFloat(raw);
      return Number.isFinite(n) ? n : fallback;
    },
    renderHTML: (attributes: Record<string, unknown>) => ({
      [dataKey]: String(attributes[dataKeyToAttr[dataKey]]),
    }),
  };
}

// data-attr name → node attr name, for the generic numAttr renderHTML.
const dataKeyToAttr: Record<string, string> = {
  'data-x': 'xPct',
  'data-y': 'yPct',
  'data-w': 'widthPct',
  'data-h': 'heightPct',
  'data-rot': 'rotationDeg',
};

export const DealerSignature = Node.create({
  name: 'dealerSignature',

  group: 'block',
  atom: true,
  selectable: true,
  draggable: false, // the overlay owns dragging, not ProseMirror

  addAttributes() {
    return {
      id: {
        default: null as string | null,
        parseHTML: (el) => el.getAttribute('data-id'),
        renderHTML: (attributes) => (attributes.id ? { 'data-id': attributes.id as string } : {}),
      },
      mode: {
        default: 'default' as DealerSignatureMode,
        parseHTML: (el) => (el.getAttribute('data-mode') as DealerSignatureMode) ?? 'default',
        renderHTML: (attributes) => ({ 'data-mode': attributes.mode }),
      },
      xPct: numAttr('data-x', DEFAULT_SIGNATURE_PLACEMENT.xPct),
      yPct: numAttr('data-y', DEFAULT_SIGNATURE_PLACEMENT.yPct),
      widthPct: numAttr('data-w', DEFAULT_SIGNATURE_PLACEMENT.widthPct),
      heightPct: numAttr('data-h', DEFAULT_SIGNATURE_PLACEMENT.heightPct),
      rotationDeg: numAttr('data-rot', DEFAULT_SIGNATURE_PLACEMENT.rotationDeg),
      lockAspect: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-lock') !== 'false',
        renderHTML: (attributes) => ({ 'data-lock': attributes.lockAspect ? 'true' : 'false' }),
      },
      // Confirmed = finalized: locked from move/resize/rotate (delete only) and
      // the ONLY signatures the PDF stamps (Slice 2). The dealer ticks the ✓ to
      // commit a placement.
      confirmed: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-confirmed') === 'true',
        renderHTML: (attributes) => ({
          'data-confirmed': attributes.confirmed ? 'true' : 'false',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-dealer-signature]' }];
  },

  /**
   * body_html / body_json carrier. The floating visual is rendered by the
   * editor NodeView and stamped into the PDF by pdf-lib (reading body_json),
   * so the in-flow HTML is a hidden, non-printing data carrier — it must NOT
   * paint anything in the Puppeteer flow (Chromium never lays out the
   * signature; the stamper does).
   */
  renderHTML({ HTMLAttributes }) {
    const mode = (HTMLAttributes['data-mode'] as DealerSignatureMode) || 'default';
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-dealer-signature': mode,
        style: 'display:none',
      }),
    ];
  },

  addNodeView() {
    // Lazy (DealerSignatureNodeView) so the browser-only view — and its
    // transitive Supabase/import.meta.env deps — never enter the seed script's
    // import graph under tsx. addNodeView runs only in the browser editor.
    return ReactNodeViewRenderer(DealerSignatureNodeView);
  },

  addCommands() {
    return {
      insertDealerSignature:
        (mode: DealerSignatureMode) =>
        ({ chain, state }) =>
          // Append at the very end of the doc — a floating atom's flow position
          // is irrelevant (zero height), and appending never splits content.
          chain()
            .insertContentAt(state.doc.content.size, {
              type: this.name,
              attrs: {
                id: newSignatureId(),
                mode,
                ...DEFAULT_SIGNATURE_PLACEMENT,
                lockAspect: mode !== 'typed',
              },
            })
            .run(),

      updateDealerSignaturePlacement:
        (id: string, patch: Partial<DealerSignaturePlacement>) =>
        ({ state, dispatch }) => {
          let pos = -1;
          let attrs: Record<string, unknown> | null = null;
          state.doc.descendants((node, p) => {
            if (node.type.name === this.name && node.attrs.id === id) {
              pos = p;
              attrs = node.attrs;
              return false;
            }
            return undefined;
          });
          if (pos < 0 || !attrs) return false;
          if (dispatch) {
            dispatch(state.tr.setNodeMarkup(pos, undefined, { ...attrs, ...patch }));
          }
          return true;
        },

      setDealerSignatureConfirmed:
        (id: string, confirmed: boolean) =>
        ({ state, dispatch }) => {
          let pos = -1;
          let attrs: Record<string, unknown> | null = null;
          state.doc.descendants((node, p) => {
            if (node.type.name === this.name && node.attrs.id === id) {
              pos = p;
              attrs = node.attrs;
              return false;
            }
            return undefined;
          });
          if (pos < 0 || !attrs) return false;
          if (dispatch) {
            dispatch(state.tr.setNodeMarkup(pos, undefined, { ...attrs, confirmed }));
          }
          return true;
        },

      removeDealerSignature:
        (id: string) =>
        ({ state, dispatch }) => {
          let pos = -1;
          let size = 0;
          state.doc.descendants((node, p) => {
            if (node.type.name === this.name && node.attrs.id === id) {
              pos = p;
              size = node.nodeSize;
              return false;
            }
            return undefined;
          });
          if (pos < 0) return false;
          if (dispatch) dispatch(state.tr.delete(pos, pos + size));
          return true;
        },
    };
  },
});
