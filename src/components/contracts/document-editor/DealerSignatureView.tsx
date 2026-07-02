import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { Check, X } from 'lucide-react';
import { type CSSProperties, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDealerSignatureContent } from './dealerSignatureContent';
import type { DealerSignatureMode, DealerSignaturePlacement } from './dealerSignatureNode';
import { SignatureManipulator } from './SignatureManipulator';
import { useSignatureOverlay } from './SignatureOverlayLayer';
import { type PxBox, placementToPxBox } from './signatureGeometry';

/**
 * Editor NodeView for the free-floating `dealerSignature` node (Slice 1).
 *
 * Renders a ZERO-HEIGHT in-flow anchor (so the pagination guide ignores it)
 * and portals the visible, manipulable signature box into the absolute
 * `SignatureOverlayLayer`, positioned from the node's %-placement against the
 * measured last-page frame. Selecting the box mounts the react-moveable
 * manipulator (drag / resize / rotate) + an × delete button.
 */
export function DealerSignatureView(props: ReactNodeViewProps) {
  const attrs = props.node.attrs as {
    id: string | null;
    mode?: DealerSignatureMode;
  } & DealerSignaturePlacement & { lockAspect: boolean; confirmed: boolean };
  const id = attrs.id;
  const mode = attrs.mode ?? 'default';

  const overlay = useSignatureOverlay();
  const resolveContent = useDealerSignatureContent();
  const [boxEl, setBoxEl] = useState<HTMLDivElement | null>(null);
  // Live pixel box during a drag/resize/rotate gesture. react-moveable mutates
  // the box transform imperatively (no React re-render), so without this the
  // overlay-sibling × / ✓ buttons — positioned from committed attrs — would
  // lag behind and only snap into place on gesture end. Reset to null on
  // commit, after which the committed attrs drive the box again.
  const [live, setLive] = useState<{ box: PxBox; rotate: number } | null>(null);

  const content = resolveContent(mode);

  const selected = overlay?.selectedId === id;
  const editable = overlay && !overlay.readOnly && id != null;
  // Confirmed (✓) = locked: delete-only, no move/resize/rotate.
  const locked = attrs.confirmed === true;
  const manipulable = editable && !locked;

  // The visible, positioned signature box — portaled into the overlay.
  const renderBox = () => {
    if (!overlay?.overlayEl || !overlay.frame || id == null) return null;
    // During a gesture the live box wins (react-moveable drives it); otherwise
    // the committed placement does. Both the box AND the × / ✓ controls read
    // from the same source, so the controls track the box smoothly.
    const box = live?.box ?? placementToPxBox(attrs, overlay.frame);
    const rotation = live?.rotate ?? attrs.rotationDeg;
    // Positioned PURELY via transform (left/top fixed at 0) so react-moveable —
    // which also drives the box via transform — never desyncs from its handles.
    const style: CSSProperties = {
      position: 'absolute',
      left: 0,
      top: 0,
      width: box.width,
      height: box.height,
      transform: `translate(${box.left}px, ${box.top}px) rotate(${rotation}deg)`,
      transformOrigin: 'center',
      pointerEvents: editable ? 'auto' : 'none',
      cursor: manipulable ? 'move' : 'default',
      touchAction: 'none',
      // Overlay priority: the SELECTED box (a freshly placed one auto-selects,
      // or whichever the user clicks to re-edit) sits ABOVE the others, so a new
      // placement is never hidden behind an existing box / the configured image
      // (user 2026-06-30). Overlay is z-20; the ✓/× controls stay above at z-50.
      zIndex: selected ? 40 : 25,
    };
    // Outline cue: emerald when confirmed (locked-in), dashed primary when a
    // draft is selected, nothing otherwise.
    const outline = locked
      ? 'outline outline-1 outline-emerald-500/60'
      : selected
        ? 'outline-dashed outline-1 outline-primary/40'
        : '';
    // × / ✓ sit just outside the box's top-right, as overlay siblings (NOT box
    // children) so react-moveable's control box can't occlude them; z-index
    // beats react-moveable (which sets none).
    const ctrlTop = box.top - 26;
    const xLeft = box.left + box.width - 6;
    return createPortal(
      <>
        <div
          ref={setBoxEl}
          data-dealer-signature-box={id}
          style={style}
          className={`flex items-center justify-center ${outline}`.trim()}
          onMouseDown={(e) => {
            if (!editable) return;
            e.stopPropagation();
            overlay.setSelectedId(id);
          }}
        >
          {content ?? (
            <span className="px-1 text-[10px] italic text-muted-foreground">
              Semnătură nedisponibilă — Setări → Firmă
            </span>
          )}
        </div>
        {selected && manipulable && boxEl && overlay.frame && (
          <SignatureManipulator
            target={boxEl}
            placement={attrs}
            frame={overlay.frame}
            lockAspect={attrs.lockAspect}
            onLive={(b, r) => setLive({ box: b, rotate: r })}
            onCommit={(p) => {
              overlay.editor?.commands.updateDealerSignaturePlacement(id, p);
              // Hand control back to the committed attrs (which now equal the
              // final gesture position) — clears the live override.
              setLive(null);
            }}
          />
        )}
        {selected && editable && (
          <button
            type="button"
            aria-label="Șterge semnătura"
            className="absolute flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow"
            style={{ left: xLeft, top: ctrlTop, zIndex: 50, pointerEvents: 'auto' }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => {
              overlay.editor?.commands.removeDealerSignature(id);
              overlay.setSelectedId(null);
            }}
          >
            <X className="h-3 w-3" />
          </button>
        )}
        {selected && manipulable && (
          <button
            type="button"
            aria-label="Confirmă semnătura (fixează în document)"
            title="Confirmă — fixează semnătura în document (apare în PDF, nu mai poate fi mutată)"
            className="absolute flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow"
            style={{ left: xLeft - 26, top: ctrlTop, zIndex: 50, pointerEvents: 'auto' }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => {
              overlay.editor?.commands.setDealerSignatureConfirmed(id, true);
              overlay.setSelectedId(null);
            }}
          >
            <Check className="h-3 w-3" />
          </button>
        )}
      </>,
      overlay.overlayEl
    );
  };

  return (
    <NodeViewWrapper
      as="div"
      className="dealer-signature-anchor"
      style={{ height: 0, margin: 0, padding: 0, lineHeight: 0 }}
      contentEditable={false}
    >
      {renderBox()}
    </NodeViewWrapper>
  );
}
