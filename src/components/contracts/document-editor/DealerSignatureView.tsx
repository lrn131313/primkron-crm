import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import type { ReactNode } from 'react';
import { useDealershipSettings, useSignatureUrl } from '@/hooks/useDealershipSettings';
import type { DealerSignatureMode } from './dealerSignatureNode';

// Typed-mode font slug → CSS family. Self-hosted via @fontsource (loaded once
// at the app entry in main.tsx — NOT here, so the seed script's extension
// import chain stays CSS-free under tsx) so the in-editor preview matches the
// PDF (which embeds the same woff2). Unknown slug falls back to Dancing Script.
const FONT_FAMILY: Record<string, string> = {
  'dancing-script': '"Dancing Script", cursive',
  caveat: '"Caveat", cursive',
};
const fontFor = (slug: string | null | undefined) =>
  FONT_FAMILY[slug ?? 'dancing-script'] ?? FONT_FAMILY['dancing-script'];

/**
 * Editor NodeView for the `dealerSignature` node (#5 Phase 2). Renders the
 * dealer's CONFIGURED signature (image / typed / drawn) resolved live from
 * `dealership_settings` by `mode`. Anchored + in-flow (seller/left column),
 * matching where the node sits in the document — see dealerSignatureNode.ts.
 *
 * Editor-only: server-side body_html generation (@tiptap/html) uses the
 * node's renderHTML placeholder, not this NodeView; the PDF pipeline (P3)
 * fills that placeholder with the same resolved content.
 */
export function DealerSignatureView(props: ReactNodeViewProps) {
  const mode = (props.node.attrs as { mode?: DealerSignatureMode }).mode ?? 'default';
  const { data: settings } = useDealershipSettings();

  // 'default' resolves to the dealer's configured default mode (the global
  // template uses 'default' so it works for any dealer).
  const effectiveMode: DealerSignatureMode =
    mode === 'default'
      ? ((settings?.signature_default_mode as DealerSignatureMode | null | undefined) ?? 'image')
      : mode;

  // useSignatureUrl is a query keyed on the path (disabled when null), so both
  // calls are safe to run unconditionally; only the active mode's path is set.
  const imagePath = effectiveMode === 'image' ? (settings?.signature_url ?? null) : null;
  const drawnPath = effectiveMode === 'drawn' ? (settings?.signature_drawn_url ?? null) : null;
  const { data: imageSigned } = useSignatureUrl(imagePath);
  const { data: drawnSigned } = useSignatureUrl(drawnPath);

  let content: ReactNode = null;
  if (effectiveMode === 'typed' && settings?.signature_typed_text) {
    content = (
      <span
        className="text-3xl leading-none text-foreground"
        style={{ fontFamily: fontFor(settings.signature_typed_font) }}
      >
        {settings.signature_typed_text}
      </span>
    );
  } else if (effectiveMode === 'image' && imageSigned) {
    content = (
      <img src={imageSigned} alt="Semnătură vânzător" className="max-h-16 object-contain" />
    );
  } else if (effectiveMode === 'drawn' && drawnSigned) {
    content = (
      <img src={drawnSigned} alt="Semnătură vânzător" className="max-h-16 object-contain" />
    );
  }

  return (
    <NodeViewWrapper
      className="dealer-signature my-2 flex flex-col items-start"
      data-mode={mode}
      contentEditable={false}
    >
      <div className="flex min-h-[3.5rem] items-end">
        {content ?? (
          <span className="text-xs italic text-muted-foreground">
            Semnătură nedisponibilă — configureaz-o în Setări → Firmă
          </span>
        )}
      </div>
      <span className="mt-1 block w-48 border-t border-border" />
      <span className="mt-0.5 text-xs font-medium text-foreground">Semnătură Vânzător</span>
    </NodeViewWrapper>
  );
}
