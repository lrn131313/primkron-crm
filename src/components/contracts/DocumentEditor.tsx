import { FileText } from 'lucide-react';
import type { Contract } from '@/hooks/useContracts';

/**
 * D-U6 Slice 4a — DocumentEditor scaffold.
 *
 * This first slice ships only the structural shell:
 *   * the A4-styled "page" container that the Tiptap editor will mount into,
 *   * an empty-state placeholder while the editor itself isn't wired yet.
 *
 * Slice 4b mounts Tiptap on top of this layout (renders `body_json` via the
 * editor — no raw `body_html` injection, sanitisation handled by ProseMirror's
 * schema). Slice 4c adds the variable-chip node + placeholder template.
 * Slice 4d adds action buttons + transition modals.
 */
export interface DocumentEditorProps {
  contract: Contract;
}

export function DocumentEditor({ contract: _contract }: DocumentEditorProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          Document
        </h3>
        {/* Action buttons land here in Slice 4d. */}
      </div>

      <div className="bg-muted/30 rounded-md p-4">
        <div
          className="
            mx-auto bg-white text-foreground shadow-sm rounded-sm
            min-h-[297mm] w-full max-w-[210mm] p-[20mm]
            font-serif text-[14px] leading-relaxed
          "
        >
          <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
            <FileText className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm font-medium text-foreground">Editor în curs de configurare</p>
            <p className="mt-1 text-xs">
              Editorul Tiptap va fi disponibil în următoarea actualizare.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
