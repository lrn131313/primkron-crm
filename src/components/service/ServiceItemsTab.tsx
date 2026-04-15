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
import { Separator } from '@/components/ui/separator';
import { useServiceFormInstance } from '@/features/service-form/context/ServiceFormContext';
import { SERVICE_ITEM_TYPES } from '@/hooks/useServiceOrders';

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

export function ServiceItemsTab() {
  const { form, itemFields, laborSubtotal } = useServiceFormInstance();
  const items = form.watch('items');

  const handleRemove = (index: number) => {
    if (itemFields.fields.length <= 1) {
      form.setValue(
        'items.0',
        { item_type: 'labor', description: '', quantity: 1, unit_price: 0 },
        { shouldDirty: true }
      );
      return;
    }
    itemFields.remove(index);
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Wrench className="h-4 w-4 text-primary" />
          Lucrări
        </h3>
        <Button
          type="button"
          size="sm"
          className="h-8 text-sm"
          onClick={() =>
            itemFields.append({
              item_type: 'labor',
              description: '',
              quantity: 1,
              unit_price: 0,
            })
          }
        >
          <Plus className="h-3.5 w-3.5 mr-1" />
          Lucrare
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {itemFields.fields.map((field, index) => (
          <div key={field._rhf_id} className="flex flex-col gap-2">
            {index > 0 && <Separator className="mb-2" />}
            <div className="flex items-center gap-2">
              <Input
                className="flex-1 h-8 text-sm"
                placeholder="Descriere lucrare"
                {...form.register(`items.${index}.description`)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => handleRemove(index)}
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={items[index]?.item_type || 'labor'}
                onValueChange={(value) =>
                  form.setValue(`items.${index}.item_type`, value, { shouldDirty: true })
                }
              >
                <SelectTrigger className="w-[120px] h-8 text-sm">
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
                className="w-16 h-8 text-sm text-center"
                placeholder="Cant."
                value={items[index]?.quantity ?? ''}
                onChange={(e) =>
                  form.setValue(`items.${index}.quantity`, Number(e.target.value) || 0, {
                    shouldDirty: true,
                  })
                }
              />
              <Input
                type="number"
                className="w-28 h-8 text-sm"
                placeholder="Preț unit."
                value={items[index]?.unit_price ?? ''}
                onChange={(e) =>
                  form.setValue(`items.${index}.unit_price`, Number(e.target.value) || 0, {
                    shouldDirty: true,
                  })
                }
              />
              <span className="ml-auto text-sm font-medium shrink-0">
                {formatCurrency((items[index]?.quantity || 0) * (items[index]?.unit_price || 0))}{' '}
                RON
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 pt-3 border-t text-right text-sm font-semibold">
        Subtotal Manoperă: {formatCurrency(laborSubtotal)} RON
      </div>
    </div>
  );
}
