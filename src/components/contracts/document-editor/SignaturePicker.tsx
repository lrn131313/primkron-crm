import type { Editor } from '@tiptap/core';
import { ChevronDown, ImagePlus, PenLine, PenTool, Type } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDealershipSettings } from '@/hooks/useDealershipSettings';
import type { DealerSignatureMode } from './dealerSignatureNode';

/**
 * #5 — Dealer signature picker.
 *
 * The dealer PLACES their own configured signature manually, BEFORE
 * generating the PDF (user 2026-06-17 — no auto-placement). Clicking a mode
 * inserts a `dealerSignature` node at the cursor; the editor NodeView renders
 * the configured signature and the PDF pipeline (fillDealerSignature) renders
 * the same. The buyer gets no signature here — the generated PDF is sent for
 * signing manually.
 *
 * Only modes configured in Settings → Firmă are enabled; a mode with no
 * uploaded/typed/drawn signature is shown disabled, and when NONE is
 * configured the popover links to Settings.
 */

interface SignaturePickerProps {
  editor: Editor | null;
  disabled?: boolean;
}

type PickerMode = Exclude<DealerSignatureMode, 'default'>;

const MODES: { mode: PickerMode; label: string; hint: string; icon: typeof ImagePlus }[] = [
  { mode: 'image', label: 'Imagine', hint: 'Semnătura încărcată ca imagine', icon: ImagePlus },
  { mode: 'typed', label: 'Scris', hint: 'Numele într-un font de mână', icon: Type },
  { mode: 'drawn', label: 'Desenat', hint: 'Semnătura desenată', icon: PenLine },
];

export function SignaturePicker({ editor, disabled }: SignaturePickerProps) {
  const [open, setOpen] = useState(false);
  const { data: settings } = useDealershipSettings();

  const configured: Record<PickerMode, boolean> = {
    image: !!settings?.signature_url,
    typed: !!settings?.signature_typed_text,
    drawn: !!settings?.signature_drawn_url,
  };
  const anyConfigured = configured.image || configured.typed || configured.drawn;

  const insert = (mode: PickerMode) => {
    if (!editor) return;
    editor.chain().focus().insertDealerSignature(mode).run();
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2"
          title="Adaugă semnătura ta"
          aria-label="Adaugă semnătura ta"
          disabled={disabled}
        >
          <PenTool className="h-3.5 w-3.5" />
          <span className="text-xs">Semnătură</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1">
        {anyConfigured ? (
          MODES.map(({ mode, label, hint, icon: Icon }) => {
            const isConfigured = configured[mode];
            return (
              <button
                key={mode}
                type="button"
                disabled={!isConfigured}
                onClick={() => insert(mode)}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <Icon className="h-3.5 w-3.5 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {isConfigured ? hint : 'Neconfigurat — Setări → Firmă'}
                  </span>
                </span>
              </button>
            );
          })
        ) : (
          <div className="px-3 py-2 text-sm text-muted-foreground">
            <p className="mb-1">Nicio semnătură configurată.</p>
            <Link
              to="/setari/firma"
              className="font-medium text-primary hover:underline"
              onClick={() => setOpen(false)}
            >
              Configurează în Setări → Firmă
            </Link>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
