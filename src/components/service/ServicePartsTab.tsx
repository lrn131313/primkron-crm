import { Cog, Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { UseServiceFormResult } from '@/hooks/useServiceForm';

interface ServicePartsTabProps {
  form: UseServiceFormResult;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

export function ServicePartsTab({ form }: ServicePartsTabProps) {
  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <Cog className="h-4 w-4 text-primary" />
        Piese
      </p>

      <div className="space-y-3">
        {form.parts.map((part, index) => (
          <div key={part._key} className="space-y-2 rounded-md border border-border/60 p-3">
            <div className="flex items-center gap-2">
              <Input
                className="flex-1 h-9 text-sm"
                placeholder="Denumire piesă"
                value={part.part_name}
                onChange={(e) => form.updatePart(index, 'part_name', e.target.value)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => form.removePart(index)}
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                className="w-16 h-9 text-sm text-center"
                placeholder="Cant."
                value={part.quantity || ''}
                onChange={(e) => form.updatePart(index, 'quantity', Number(e.target.value) || 0)}
              />
              <Input
                type="number"
                className="w-28 h-9 text-sm"
                placeholder="Preț unit."
                value={part.unit_price || ''}
                onChange={(e) => form.updatePart(index, 'unit_price', Number(e.target.value) || 0)}
              />
              <span className="ml-auto text-sm font-medium shrink-0">
                {formatCurrency(part.total_price || 0)} RON
              </span>
            </div>
          </div>
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 text-sm"
        onClick={form.addPart}
      >
        <Plus className="h-3.5 w-3.5 mr-1" />
        Adaugă Piesă
      </Button>

      <div className="text-right text-sm font-semibold pt-2 border-t">
        Subtotal Piese: {formatCurrency(form.partsSubtotal)} RON
      </div>
    </div>
  );
}
