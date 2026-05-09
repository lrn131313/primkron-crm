import type { Editor } from '@tiptap/core';
import { ChevronDown, PenTool } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/**
 * T2.2 — Signature anchor picker.
 *
 * Inserts a `signatureAnchor` block at the cursor. Two signers
 * supported: dealer (vendor) and customer (buyer). The anchor renders
 * as an amber dashed-border block; Documenso's signature widget
 * overlays at sign time.
 *
 * v1: anchor positions are NOT yet parsed back from the rendered PDF.
 * Documenso fields default-position via DEFAULT_SIGNATURE_FIELD on
 * page 1. Use multiple anchors (e.g., one per signer at the bottom
 * of the document) so dealer + customer can both sign in v2.
 */

interface SignaturePickerProps {
  editor: Editor | null;
  disabled?: boolean;
}

export function SignaturePicker({ editor, disabled }: SignaturePickerProps) {
  const [open, setOpen] = useState(false);

  const insert = (signer: 'dealer' | 'customer') => {
    if (!editor) return;
    editor.chain().focus().insertSignatureAnchor(signer).run();
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 gap-1"
          title="Inserează ancoră de semnătură"
          aria-label="Inserează ancoră de semnătură"
          disabled={disabled}
        >
          <PenTool className="h-3.5 w-3.5" />
          <span className="text-xs">Semnătură</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-1">
        <button
          type="button"
          onClick={() => insert('dealer')}
          className="w-full text-left px-3 py-2 rounded-md hover:bg-muted/50 text-sm transition-colors flex items-center gap-2"
        >
          <PenTool className="h-3.5 w-3.5 text-amber-700" />
          <div className="flex-1 min-w-0">
            <span className="font-medium block">Semnătură Dealer</span>
            <span className="text-xs text-muted-foreground">Vânzător / firma ta</span>
          </div>
        </button>
        <button
          type="button"
          onClick={() => insert('customer')}
          className="w-full text-left px-3 py-2 rounded-md hover:bg-muted/50 text-sm transition-colors flex items-center gap-2"
        >
          <PenTool className="h-3.5 w-3.5 text-amber-700" />
          <div className="flex-1 min-w-0">
            <span className="font-medium block">Semnătură Client</span>
            <span className="text-xs text-muted-foreground">Cumpărător</span>
          </div>
        </button>
      </PopoverContent>
    </Popover>
  );
}
