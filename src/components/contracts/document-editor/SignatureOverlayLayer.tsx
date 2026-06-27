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
 * Measure a bottom-anchored last-page frame relative to `el`'s own box. Used
 * by the editor overlay AND the read-only preview (SignaturePreviewLayer), so
 * a signature lands at the same spot in both.
 */
export function measureBottomAnchoredFrame(overlayEl: HTMLElement): PageFrame {
  const oRect = overlayEl.getBoundingClientRect();
  // Overlay fills the sheet's padding box → its width IS the full page width,
  // and its height IS the full rendered document height.
  const widthPx = oRect.width;
  // One physical A4 page tall, derived from the measured width (A4 aspect) so
  // both axes scale together regardless of zoom / container width.
  const heightPx = widthPx * (A4_HEIGHT_MM / A4_WIDTH_MM);
  // Anchor the last-page frame at the DOCUMENT BOTTOM (the sheet bottom = where
  // the footer sits, in the editor AND the PDF) and extend it UP one physical
  // page. The bottom is the WYSIWYG-stable anchor — signatures live near it, so
  // a yPct near 100 lands just above the footer/signature lines and stays
  // visible no matter how short the last page's content is (the old top-anchored
  // 297mm frame fell far below a short last page). topPx may be negative on a
  // single short page; that only means the frame's top is above the sheet top,
  // which is fine — placements live near the bottom.
  const topPx = oRect.height - heightPx;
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
        setFrame(measureBottomAnchoredFrame(el));
      });
    };

    remeasure();
    editor.on('transaction', remeasure);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(remeasure);
    ro?.observe(el);
    document.fonts?.ready?.then(remeasure).catch(() => {});

    return () => {
      cancelAnimationFrame(raf);
      editor.off('transaction', remeasure);
      ro?.disconnect();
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
