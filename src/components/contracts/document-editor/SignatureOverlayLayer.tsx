import type { Transaction } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { A4_HEIGHT_MM, A4_WIDTH_MM, type PageFrame } from './signatureGeometry';

/**
 * Absolute overlay layer for free-floating dealer signatures (Slice 1).
 *
 * The dealer-signature NodeView renders a zero-height in-flow anchor and
 * portals its visible signature into THIS layer, positioned against the
 * last-page pixel frame (spec §4). One overlay per editor sheet; it provides
 * the measured frame + the current selection to every signature NodeView via
 * context.
 *
 * The overlay div is `position:absolute; inset:0` inside the `.document-sheet`
 * (the nearest positioned ancestor), so it spans the full physical page width
 * — matching the full-page % coordinate base. `pointer-events:none` lets
 * clicks fall through to the editor; the signature boxes re-enable them.
 */

interface SignatureOverlayValue {
  /** Last-page pixel frame within the overlay, or null until measured. */
  frame: PageFrame | null;
  /** id of the currently selected signature (shows its manipulator), or null. */
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  /** The portal target — signature visuals mount here. */
  overlayEl: HTMLDivElement | null;
  editor: Editor | null;
  readOnly: boolean;
}

const SignatureOverlayContext = createContext<SignatureOverlayValue | null>(null);

export function useSignatureOverlay(): SignatureOverlayValue | null {
  return useContext(SignatureOverlayContext);
}

/**
 * Measure a CONTENT-ANCHORED frame relative to `el`'s own box. Used by the
 * editor overlay AND the read-only preview (SignaturePreviewLayer), so a
 * signature lands at the same spot in both — and, because the anchor is the
 * content end (not page geometry), the same spot in the PDF too.
 *
 * `el` spans the full physical page (the editor overlay is `inset:0` in the
 * sheet; the preview passes the sheet itself), so its WIDTH is the page width.
 * The anchor Y is the TOP of the first dealer-signature carrier — those nodes
 * are appended at the document end, so the carrier sits just below the signatory
 * block in the editor, the preview AND the PDF (the one Y all three agree on,
 * unaffected by min-height / pagination gaps / chrome).
 *
 * Returns null when there is no carrier yet (no signature placed → nothing to
 * anchor).
 */
export function measureContentAnchoredFrame(el: HTMLElement): PageFrame | null {
  const oRect = el.getBoundingClientRect();
  const widthPx = oRect.width;
  // One physical A4 page tall, derived from the measured width (A4 aspect) so
  // both axes scale together regardless of zoom / container width.
  const heightPx = widthPx * (A4_HEIGHT_MM / A4_WIDTH_MM);
  // Anchor Y = the BOTTOM of the last VISIBLE content block (the signatory
  // block). NOT the signature carrier itself (doc end): in the editor the
  // carrier sits AFTER the visual page-break gap, which the preview + PDF don't
  // have — anchoring there would inherit the gap. The last real content block is
  // before the gap, so it's the one Y the editor, preview AND PDF agree on.
  //
  // Works across all surfaces by skipping the two carrier forms (the editor's
  // `.dealer-signature-anchor` NodeView wrapper and the preview/PDF's
  // `[data-dealer-signature]` display:none div), pagination guides, and empty /
  // zero-height (display:none) blocks.
  const sheet = el.closest('.document-sheet') ?? el;
  const root = sheet.querySelector('.ProseMirror');
  if (!root) return null;
  let anchorBottom: number | null = null;
  for (const ch of Array.from(root.children)) {
    if (ch.matches('[data-pagination-guide], [data-dealer-signature], .dealer-signature-anchor'))
      continue;
    if (ch.querySelector('[data-dealer-signature], .dealer-signature-anchor')) continue;
    if (!(ch.textContent ?? '').trim()) continue;
    const r = ch.getBoundingClientRect();
    if (r.height === 0) continue;
    anchorBottom = r.bottom;
  }
  if (anchorBottom == null) return null;
  const topPx = anchorBottom - oRect.top;
  return { leftPx: 0, topPx, widthPx, heightPx };
}

export function SignatureOverlayLayer({
  editor,
  readOnly,
  children,
}: {
  editor: Editor | null;
  readOnly: boolean;
  children: ReactNode;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [overlayEl, setOverlayEl] = useState<HTMLDivElement | null>(null);
  const [frame, setFrame] = useState<PageFrame | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Publish the overlay element once mounted (portal target).
  useEffect(() => {
    setOverlayEl(overlayRef.current);
  }, []);

  // Re-measure on every editor transaction (content/pagination change), on
  // container resize, and after fonts settle — rAF-debounced so a burst of
  // transactions measures once.
  useEffect(() => {
    const el = overlayRef.current;
    if (!el || !editor) return;

    let raf = 0;
    const remeasure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setFrame(measureContentAnchoredFrame(el));
      });
    };

    remeasure();
    editor.on('transaction', remeasure);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(remeasure);
    ro?.observe(el);
    document.fonts?.ready?.then(remeasure).catch(() => {});
    // The anchor (the content-end carrier) mounts ASYNC after the doc loads —
    // often AFTER the load transaction's measure — so without this the frame
    // stays null and the signature stays invisible until the next edit. Observe
    // the ProseMirror content (NOT the overlay, where the box portals — that
    // would loop) for the carrier appearing + content reflow.
    const content = el.closest('.document-sheet')?.querySelector('.ProseMirror');
    const mo = content ? new MutationObserver(remeasure) : null;
    if (content) mo?.observe(content, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(raf);
      editor.off('transaction', remeasure);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [editor]);

  // Auto-select a freshly inserted signature: insertDealerSignature tags its
  // transaction with the new node's id, so the box lands SELECTED (shows the
  // move / ✓ handles) and — via the selected-box z-index in DealerSignatureView
  // — on TOP, never hidden behind an existing box or the configured image
  // (user 2026-06-30). The meta is set only on a real insert, so loading a doc
  // with existing signatures doesn't auto-select one.
  useEffect(() => {
    if (!editor) return;
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      const insertedId = transaction.getMeta('dealerSignatureInserted');
      if (typeof insertedId === 'string') setSelectedId(insertedId);
    };
    editor.on('transaction', onTransaction);
    return () => {
      editor.off('transaction', onTransaction);
    };
  }, [editor]);

  // Escape deselects; Delete/Backspace removes the selected signature — but
  // only when the editor text isn't focused (else the user is editing text).
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedId(null);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (document.activeElement?.closest('.ProseMirror')) return;
        editor?.commands.removeDealerSignature(selectedId);
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, editor]);

  return (
    <SignatureOverlayContext.Provider
      value={{ frame, selectedId, setSelectedId, overlayEl, editor, readOnly }}
    >
      {children}
      {/* Portal target. pointer-events:none so the editor stays clickable;
          signature boxes set pointer-events:auto on themselves. */}
      <div
        ref={overlayRef}
        data-signature-overlay
        className="pointer-events-none absolute inset-0"
        style={{ zIndex: 20 }}
        onMouseDown={(e) => {
          // A mousedown landing on the bare overlay (not a signature box)
          // deselects.
          if (e.target === overlayRef.current) setSelectedId(null);
        }}
      />
    </SignatureOverlayContext.Provider>
  );
}
