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
      for (const widget of clone.querySelectorAll('[data-pagination-guide]')) widget.remove();
      // Manual page breaks render an editor-only "Pagina nouă" pill (hidden in
      // the editor only when a pagination guide follows). The PDF prints a bare
      // break, so drop the pill here for print fidelity. The dashed divider
      // stays as a subtle page-boundary cue in this continuous preview.
      for (const pill of clone.querySelectorAll('.page-break-pill')) pill.remove();
      clone.removeAttribute('contenteditable');
      clone.classList.remove('min-h-[245mm]');
      host.replaceChildren(clone);
    },
    [editor]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[920px] max-h-[92vh] overflow-y-auto p-0 gap-0">
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle>Previzualizare document</DialogTitle>
          <DialogDescription>
            Cum va arăta documentul tipărit, cu antet și subsol.
          </DialogDescription>
        </DialogHeader>
        <div className="bg-muted p-6">
          <div
            ref={sheetRef}
            className="relative mx-auto bg-white text-foreground shadow-sm rounded-sm border border-border max-w-[210mm] px-[15mm] py-[20mm]"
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
