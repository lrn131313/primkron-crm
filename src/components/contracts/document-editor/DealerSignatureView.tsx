import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { Check, X } from 'lucide-react';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDealershipSettings, useSignatureUrl } from '@/hooks/useDealershipSettings';
import type { DealerSignatureMode, DealerSignaturePlacement } from './dealerSignatureNode';
import { SignatureManipulator } from './SignatureManipulator';
import { useSignatureOverlay } from './SignatureOverlayLayer';
import { placementToPxBox } from './signatureGeometry';

// Typed-mode font slug → CSS family (self-hosted via @fontsource, loaded once
// in main.tsx). Matches the woff2 the PDF embeds. Unknown slug → Dancing Script.
const FONT_FAMILY: Record<string, string> = {
  'dancing-script': '"Dancing Script", cursive',
  caveat: '"Caveat", cursive',
};
const fontFor = (slug: string | null | undefined) =>
  FONT_FAMILY[slug ?? 'dancing-script'] ?? FONT_FAMILY['dancing-script'];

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
  const { data: settings } = useDealershipSettings();
  const [boxEl, setBoxEl] = useState<HTMLDivElement | null>(null);

  // 'default' resolves to the dealer's configured default mode.
  const effectiveMode: DealerSignatureMode =
    mode === 'default'
      ? ((settings?.signature_default_mode as DealerSignatureMode | null | undefined) ?? 'image')
      : mode;

  const imagePath = effectiveMode === 'image' ? (settings?.signature_url ?? null) : null;
  const drawnPath = effectiveMode === 'drawn' ? (settings?.signature_drawn_url ?? null) : null;
  const { data: imageSigned } = useSignatureUrl(imagePath);
  const { data: drawnSigned } = useSignatureUrl(drawnPath);

  let content: ReactNode = null;
  if (effectiveMode === 'typed' && settings?.signature_typed_text) {
    content = (
      <span
        className="leading-none text-foreground"
        style={{ fontFamily: fontFor(settings.signature_typed_font), fontSize: '2.2em' }}
      >
        {settings.signature_typed_text}
      </span>
    );
  } else if (effectiveMode === 'image' && imageSigned) {
    content = (
      <img
        src={imageSigned}
        alt="Semnătură vânzător"
        className="h-full w-full object-contain"
        draggable={false}
      />
    );
  } else if (effectiveMode === 'drawn' && drawnSigned) {
    content = (
      <img
        src={drawnSigned}
        alt="Semnătură vânzător"
        className="h-full w-full object-contain"
        draggable={false}
      />
    );
  }

  const selected = overlay?.selectedId === id;
  const editable = overlay && !overlay.readOnly && id != null;
  // Confirmed (✓) = locked: delete-only, no move/resize/rotate.
  const locked = attrs.confirmed === true;
  const manipulable = editable && !locked;

  // The visible, positioned signature box — portaled into the overlay.
  const renderBox = () => {
    if (!overlay?.overlayEl || !overlay.frame || id == null) return null;
    const box = placementToPxBox(attrs, overlay.frame);
    // Positioned PURELY via transform (left/top fixed at 0) so react-moveable —
    // which also drives the box via transform — never desyncs from its handles.
    const style: CSSProperties = {
      position: 'absolute',
      left: 0,
      top: 0,
      width: box.width,
      height: box.height,
      transform: `translate(${box.left}px, ${box.top}px) rotate(${attrs.rotationDeg}deg)`,
      transformOrigin: 'center',
      pointerEvents: editable ? 'auto' : 'none',
      cursor: manipulable ? 'move' : 'default',
      touchAction: 'none',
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
            onCommit={(p) => {
              overlay.editor?.commands.updateDealerSignaturePlacement(id, p);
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
