import type { Editor } from '@tiptap/react';
import { useCallback, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { DealershipChipData } from '@/hooks/useDocumentVariablesData';
import { retetaFoii, umpluturaFoii } from '@/lib/geometriaPaginii';
import { DocumentChromeBand } from './DocumentChromeBands';
import { SignaturePreviewLayer } from './SignaturePreviewLayer';

/**
 * Read-only A4 preview of the document EXACTLY as it will print — the
 * per-page chrome (header logo + footer identity) wrapped around the live
 * editor body. Works on a DRAFT: it clones the editor's rendered DOM, so
 * chips show their resolved values (the server PDF would print bare labels
 * until „Marchează generat" freezes them). Pure view — never serialized.
 *
 * The body is grafted in by cloning `editor.view.dom` (a real Node) and
 * appending it via a REF CALLBACK — not a useEffect. Radix mounts the
 * dialog content in a portal, so a useEffect can fire before the body host
 * exists; a ref callback runs exactly when the node attaches (portal or
 * not). No innerHTML string, so no XSS surface. The clone keeps the
 * `.ProseMirror` class, so prose typography + the side-by-side
 * signature-anchor CSS carry over unchanged.
 */

interface DocumentPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editor: Editor | null;
  dealership: DealershipChipData | null;
  documentType: string;
}

export function DocumentPreviewDialog({
  open,
  onOpenChange,
  editor,
  dealership,
  documentType,
}: DocumentPreviewDialogProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const attachBody = useCallback(
    (host: HTMLDivElement | null) => {
      if (!host || !editor || editor.isDestroyed) return;
      const clone = editor.view.dom.cloneNode(true) as HTMLElement;
      // The pagination-guide gap widgets are KEPT in the clone (user
      // 2026-07-03): they are the page separators — without them the preview
      // read as one endless joined sheet. They sit at the editor's own break
      // positions (same font, same 210mm geometry, so the clone wraps
      // identically), and the signature frame is content-anchored + re-measured
      // until the sheet settles, so the old measurement race is gone.
      // Manual page breaks render an editor-only "Pagina nouă" pill (hidden in
      // the editor only when a pagination guide follows). The PDF prints a bare
      // break, so drop the pill here for print fidelity. The dashed divider
      // stays as a subtle page-boundary cue.
      for (const pill of clone.querySelectorAll('.page-break-pill')) pill.remove();
      clone.removeAttribute('contenteditable');
      // Keep the body's min-h-[245mm]: the preview sheet mirrors the editor
      // sheet's box model (flex-col + min-h-[297mm] + footer mt-auto), so the
      // body must keep the same minimum height for the bottom-anchored
      // signature frame to land at the SAME Y in both. Stripping it made the
      // preview shorter, so signatures rendered too high (above VÂNZĂTOR).
      host.replaceChildren(clone);
      // Mirror the editor's paper stretch (same px value from the guide's
      // storage) — the mt-auto footer pushes the extra space into the LAST
      // page so it reads as a full sheet here too.
      const stretchPx = editor.storage.paginationGuide?.paperMinHeightPx;
      const paper = host.closest<HTMLElement>('[data-document-paper]');
      if (paper) paper.style.minHeight = stretchPx ? `${stretchPx}px` : '';
    },
    [editor]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Scroll lives on the INNER content area, not on DialogContent: with the
          dialog itself scrollable, the × close button scrolled with the content
          and sat under the scrollbar, clipped at the rounded corner. Fixed
          header + × stay put; only the sheet scrolls.
          The dialog primitive renders the ×-row as its FIRST child in flow and
          leans on the default p-6 for its inset — with p-0 it hugged the
          rounded corner. The [&>div:first-child] override re-anchors that row
          absolutely at a proper inset (only this dialog uses p-0 + a padded
          header, so the override is local). */}
      <DialogContent className="flex max-h-[92vh] max-w-[920px] flex-col gap-0 overflow-hidden p-0 [&>div:first-child]:absolute [&>div:first-child]:right-4 [&>div:first-child]:top-4 [&>div:first-child]:z-10">
        <DialogHeader className="shrink-0 px-6 pt-6 pb-2">
          <DialogTitle>Previzualizare document</DialogTitle>
          <DialogDescription>
            Cum va arăta documentul tipărit, cu antet și subsol.
          </DialogDescription>
        </DialogHeader>
        {/* Same dark desk canvas as the editor (user 2026-07-03). */}
        <div className="document-canvas min-h-0 flex-1 overflow-y-auto p-6">
          {/* Mirror the editor's `.document-sheet` box model EXACTLY (flex-col,
              min-h one A4 page, footer pushed down by mt-auto, same paddings)
              so the bottom-anchored signature frame measures identically here
              and in the editor — otherwise a signature placed near the bottom
              renders higher in this preview. */}
          <div
            ref={sheetRef}
            data-document-paper
            // Umplutura vine din `umpluturaFoii`: fiecare document are marginile
            // draftului lui, iar fereastra asta trebuie să arate EXACT hârtia.
            className="document-sheet relative mx-auto flex flex-col bg-white text-foreground shadow-lg rounded-sm min-h-[297mm] w-full max-w-[210mm]"
            style={{ ...umpluturaFoii(documentType), ...retetaFoii(documentType) }}
          >
            <DocumentChromeBand
              position="header"
              dealership={dealership}
              documentType={documentType}
            />
            <div ref={attachBody} className="document-preview-body" />
            <DocumentChromeBand
              position="footer"
              dealership={dealership}
              documentType={documentType}
            />
            {/* Floating dealer signatures — re-rendered here (they live outside
                editor.view.dom, so the body clone misses them). */}
            <SignaturePreviewLayer editor={editor} containerRef={sheetRef} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
