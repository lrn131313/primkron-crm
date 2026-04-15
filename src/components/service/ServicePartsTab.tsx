import { Cog, Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { useServiceFormInstance } from '@/features/service-form/context/ServiceFormContext';

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

export function ServicePartsTab() {
  const { form, partFields, partsSubtotal } = useServiceFormInstance();
  const parts = form.watch('parts');

  const handleRemove = (index: number) => {
    if (partFields.fields.length <= 1) {
      form.setValue(
        'parts.0',
        { part_name: '', part_number: null, quantity: 1, unit_price: 0, supplier: null },
        { shouldDirty: true }
      );
      return;
    }
    partFields.remove(index);
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Cog className="h-4 w-4 text-primary" />
          Piese
        </h3>
        <Button
          type="button"
          size="sm"
          className="h-8 text-sm"
          onClick={() =>
            partFields.append({
              part_name: '',
              part_number: null,
              quantity: 1,
              unit_price: 0,
              supplier: null,
            })
          }
        >
          <Plus className="h-3.5 w-3.5 mr-1" />
          Piesă
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {partFields.fields.map((field, index) => (
          <div key={field._rhf_id} className="flex flex-col gap-2">
            {index > 0 && <Separator className="mb-2" />}
            <div className="flex items-center gap-2">
              <Input
                className="flex-1 h-8 text-sm"
                placeholder="Denumire piesă"
                {...form.register(`parts.${index}.part_name`)}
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
              <Input
                type="number"
                className="w-16 h-8 text-sm text-center"
                placeholder="Cant."
                value={parts[index]?.quantity ?? ''}
                onChange={(e) =>
                  form.setValue(`parts.${index}.quantity`, Number(e.target.value) || 0, {
                    shouldDirty: true,
                  })
                }
              />
              <Input
                type="number"
                className="w-28 h-8 text-sm"
                placeholder="Preț unit."
                value={parts[index]?.unit_price ?? ''}
                onChange={(e) =>
                  form.setValue(`parts.${index}.unit_price`, Number(e.target.value) || 0, {
                    shouldDirty: true,
                  })
                }
              />
              <span className="ml-auto text-sm font-medium shrink-0">
                {formatCurrency((parts[index]?.quantity || 0) * (parts[index]?.unit_price || 0))}{' '}
                RON
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 pt-3 border-t text-right text-sm font-semibold">
        Subtotal Piese: {formatCurrency(partsSubtotal)} RON
      </div>
    </div>
  );
}
