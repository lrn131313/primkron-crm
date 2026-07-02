import type { Editor } from '@tiptap/react';
import { type RefObject, useEffect, useState } from 'react';
import { readDealerSignatures, useDealerSignatureContent } from './dealerSignatureContent';
import { measureContentAnchoredFrame } from './SignatureOverlayLayer';
import { type PageFrame, placementToPxBox } from './signatureGeometry';

/**
 * Read-only dealer signatures rendered over the preview document
 * (DocumentPreviewDialog). The floating signatures live in a portal OUTSIDE
 * `editor.view.dom`, so cloning the editor body misses them — this re-renders
 * them positioned over the preview's A4 container, using the SAME bottom-
 * anchored frame + content resolution as the editor overlay so they land at the
 * same spot. Non-interactive (pointer-events:none).
 */
export function SignaturePreviewLayer({
  editor,
  containerRef,
}: {
  editor: Editor | null;
  containerRef: RefObject<HTMLElement | null>;
}) {
  const resolveContent = useDealerSignatureContent();
  const [frame, setFrame] = useState<PageFrame | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Unlike the editor overlay, the preview clones a STATIC DOM — there's no
    // editor-transaction stream to re-trigger measurement. The cloned sheet
    // keeps growing after the first paint as web fonts swap in, the chrome logo
    // image decodes, and the dialog open-animation runs; ResizeObserver's
    // post-paint state update can miss that final settle (React #24331). A
    // single measure therefore captures a too-short sheet, and since the frame
    // is BOTTOM-anchored (topPx = sheetHeight − A4height) the signatures land
    // too high. Poll on rAF, re-measuring each frame until the sheet height
    // holds steady, then stop.
    let raf = 0;
    let frames = 0;
    let prevHeight = -1;
    let stableFrames = 0;
    const poll = () => {
      frames += 1;
      const height = el.getBoundingClientRect().height;
      setFrame(measureContentAnchoredFrame(el));
      if (Math.abs(height - prevHeight) < 0.5) {
        stableFrames += 1;
      } else {
        stableFrames = 0;
        prevHeight = height;
      }
      // Stop once height is stable for 6 frames (~100ms); 120-frame hard cap
      // (~2s) guards against a pathological never-settling layout.
      raf = stableFrames < 6 && frames < 120 ? requestAnimationFrame(poll) : 0;
    };
    const restart = () => {
      if (raf) return;
      frames = 0;
      prevHeight = -1;
      stableFrames = 0;
      raf = requestAnimationFrame(poll);
    };

    poll();
    // Re-arm on a genuine later resize (e.g. window resize while open) or once
    // fonts finish loading.
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(restart);
    ro?.observe(el);
    document.fonts?.ready?.then(restart).catch(() => {});

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [containerRef]);

  if (!frame) return null;

  return (
    <>
      {readDealerSignatures(editor).map((sig) => {
        const box = placementToPxBox(sig, frame);
        return (
          <div
            key={sig.id}
            className="pointer-events-none absolute flex items-center justify-center"
            style={{
              left: 0,
              top: 0,
              width: box.width,
              height: box.height,
              transform: `translate(${box.left}px, ${box.top}px) rotate(${sig.rotationDeg}deg)`,
              transformOrigin: 'center',
            }}
          >
            {resolveContent(sig.mode)}
          </div>
        );
      })}
    </>
  );
}
