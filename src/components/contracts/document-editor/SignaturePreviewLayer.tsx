import type { Editor } from '@tiptap/react';
import { type RefObject, useEffect, useState } from 'react';
import { readDealerSignatures, useDealerSignatureContent } from './dealerSignatureContent';
import { measureBottomAnchoredFrame } from './SignatureOverlayLayer';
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
    const measure = () => setFrame(measureBottomAnchoredFrame(el));
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => ro?.disconnect();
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
