import type { Editor } from '@tiptap/react';
import type { ReactNode } from 'react';
import { useDealershipSettings, useSignatureUrl } from '@/hooks/useDealershipSettings';
import type { DealerSignatureMode, DealerSignaturePlacement } from './dealerSignatureNode';

/**
 * Shared dealer-signature content resolution + doc reading, used by BOTH the
 * editor NodeView (DealerSignatureView) and the read-only preview layer
 * (SignaturePreviewLayer) so the resolved image/typed/drawn visual is
 * identical in both.
 */

const FONT_FAMILY: Record<string, string> = {
  'dancing-script': '"Dancing Script", cursive',
  caveat: '"Caveat", cursive',
};
const fontFor = (slug: string | null | undefined) =>
  FONT_FAMILY[slug ?? 'dancing-script'] ?? FONT_FAMILY['dancing-script'];

/** One placed signature, read off a `dealerSignature` node. */
export interface PlacedSignature extends DealerSignaturePlacement {
  id: string;
  mode: DealerSignatureMode;
  lockAspect: boolean;
  confirmed: boolean;
}

/** Walk the editor doc for every `dealerSignature` node (with a non-null id). */
export function readDealerSignatures(editor: Editor | null): PlacedSignature[] {
  if (!editor) return [];
  const out: PlacedSignature[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'dealerSignature' && node.attrs.id) {
      out.push(node.attrs as PlacedSignature);
    }
    return undefined;
  });
  return out;
}

/**
 * Resolve the dealer's configured signature to a React node for a given mode.
 * Returns a stable resolver that reads the live dealership settings + signed
 * URLs (all modes fetched once; the resolver picks per mode).
 */
export function useDealerSignatureContent(): (mode: DealerSignatureMode) => ReactNode {
  const { data: settings } = useDealershipSettings();
  const { data: imageSigned } = useSignatureUrl(settings?.signature_url ?? null);
  const { data: drawnSigned } = useSignatureUrl(settings?.signature_drawn_url ?? null);

  return (mode: DealerSignatureMode): ReactNode => {
    const effective: DealerSignatureMode =
      mode === 'default'
        ? ((settings?.signature_default_mode as DealerSignatureMode | null | undefined) ?? 'image')
        : mode;

    if (effective === 'typed' && settings?.signature_typed_text) {
      return (
        <span
          className="leading-none text-foreground"
          style={{ fontFamily: fontFor(settings.signature_typed_font), fontSize: '2.2em' }}
        >
          {settings.signature_typed_text}
        </span>
      );
    }
    if (effective === 'image' && imageSigned) {
      return (
        <img
          src={imageSigned}
          alt="Semnătură vânzător"
          className="h-full w-full object-contain"
          draggable={false}
        />
      );
    }
    if (effective === 'drawn' && drawnSigned) {
      return (
        <img
          src={drawnSigned}
          alt="Semnătură vânzător"
          className="h-full w-full object-contain"
          draggable={false}
        />
      );
    }
    return null;
  };
}
