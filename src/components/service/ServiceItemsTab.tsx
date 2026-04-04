import { Plus, Trash2, Wrench } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { UseServiceFormResult } from '@/hooks/useServiceForm';
import { SERVICE_ITEM_TYPES } from '@/hooks/useServiceOrders';

interface ServiceItemsTabProps {
  form: UseServiceFormResult;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

export function ServiceItemsTab({ form }: ServiceItemsTabProps) {
  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <Wrench className="h-4 w-4 text-primary" />
        Lucrări
      </p>

      <div className="space-y-3">
        {form.items.map((item, index) => (
          <div key={item._key} className="space-y-2 rounded-md border border-border/60 p-3">
            <div className="flex items-center gap-2">
              <Input
                className="flex-1 h-9 text-sm"
                placeholder="Descriere lucrare"
                value={item.description}
                onChange={(e) => form.updateItem(index, 'description', e.target.value)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => form.removeItem(index)}
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={item.item_type || 'labor'}
                onValueChange={(value) => form.updateItem(index, 'item_type', value)}
              >
                <SelectTrigger className="w-[120px] h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SERVICE_ITEM_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                className="w-16 h-9 text-sm text-center"
                placeholder="Cant."
                value={item.quantity || ''}
                onChange={(e) => form.updateItem(index, 'quantity', Number(e.target.value) || 0)}
              />
              <Input
                type="number"
                className="w-28 h-9 text-sm"
                placeholder="Preț unit."
                value={item.unit_price || ''}
                onChange={(e) => form.updateItem(index, 'unit_price', Number(e.target.value) || 0)}
              />
              <span className="ml-auto text-sm font-medium shrink-0">
                {formatCurrency(item.total_price || 0)} RON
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
        onClick={form.addItem}
      >
        <Plus className="h-3.5 w-3.5 mr-1" />
        Adaugă Lucrare
      </Button>

      <div className="text-right text-sm font-semibold pt-2 border-t">
        Subtotal Manoperă: {formatCurrency(form.laborSubtotal)} RON
      </div>
    </div>
  );
}
