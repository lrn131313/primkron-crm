import { FileText, Loader2, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useWhatsAppTemplates } from '@/hooks/whatsapp';
import type { WhatsAppTemplateRow } from '@/types/whatsapp';

interface TemplatePickerProps {
  accountId: string | null;
  onSend: (args: {
    templateName: string;
    templateLanguage: string;
    renderedBody: string;
  }) => Promise<unknown>;
  disabled?: boolean;
  triggerLabel?: string;
  triggerVariant?: 'outline' | 'default';
}

const renderTemplate = (body: string, values: string[]) =>
  body.replace(/\{\{(\d+)\}\}/g, (_, idx) => {
    const i = Number(idx) - 1;
    return values[i]?.trim() ? values[i] : `{{${idx}}}`;
  });

export const TemplatePicker = ({
  accountId,
  onSend,
  disabled,
  triggerLabel = 'Template',
  triggerVariant = 'outline',
}: TemplatePickerProps) => {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [values, setValues] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const { data: templates = [], isLoading } = useWhatsAppTemplates(accountId);

  const selected: WhatsAppTemplateRow | null = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? null,
    [templates, selectedId]
  );

  const rendered = useMemo(() => {
    if (!selected) return '';
    return renderTemplate(selected.body, values);
  }, [selected, values]);

  const allFilled =
    selected && values.slice(0, selected.variables_count).every((v) => v?.trim().length > 0);

  const handleTemplateChange = (id: string) => {
    setSelectedId(id);
    const t = templates.find((x) => x.id === id);
    setValues(new Array(t?.variables_count ?? 0).fill(''));
  };

  const handleSubmit = async () => {
    if (!selected || !allFilled) return;
    setSubmitting(true);
    try {
      await onSend({
        templateName: selected.name,
        templateLanguage: selected.language,
        renderedBody: rendered,
      });
      setOpen(false);
      setSelectedId(undefined);
      setValues([]);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={triggerVariant} size="sm" disabled={disabled} className="gap-1.5">
          <FileText className="h-3.5 w-3.5" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Trimite template WhatsApp</DialogTitle>
          <DialogDescription>
            Alege un template aprobat de Meta. Variabilele se completează mai jos.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label>Template</Label>
            {isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Se încarcă...
              </div>
            ) : templates.length === 0 ? (
              <p className="text-sm text-muted-foreground">Niciun template aprobat disponibil.</p>
            ) : (
              <Select value={selectedId} onValueChange={handleTemplateChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Alege template" />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      <span className="font-medium">{t.name}</span>
                      <span className="ml-2 text-xs uppercase tracking-wider text-muted-foreground">
                        {t.category} · {t.language}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {selected && selected.variables_count > 0 && (
            <div className="flex flex-col gap-2">
              <Label>Variabile</Label>
              <div className="flex flex-col gap-2">
                {Array.from({ length: selected.variables_count }).map((_, i) => (
                  <Input
                    // biome-ignore lint/suspicious/noArrayIndexKey: index is stable within a template
                    key={i}
                    placeholder={`{{${i + 1}}}`}
                    value={values[i] ?? ''}
                    onChange={(e) =>
                      setValues((prev) => {
                        const next = [...prev];
                        next[i] = e.target.value;
                        return next;
                      })
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {selected && (
            <div className="flex flex-col gap-2">
              <Label>Preview</Label>
              <ScrollArea className="max-h-40 rounded-md border bg-muted/40 p-3 text-sm">
                <p className="whitespace-pre-wrap break-words">{rendered}</p>
              </ScrollArea>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
            Anulează
          </Button>
          <Button onClick={handleSubmit} disabled={!allFilled || submitting} className="gap-1.5">
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Trimite
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
