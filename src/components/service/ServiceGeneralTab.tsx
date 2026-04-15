import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Check, ChevronsUpDown, ClipboardList, Pencil, Trash2, Wrench } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { UseServiceFormResult } from '@/hooks/useServiceForm';
import { cn } from '@/lib/utils';

interface ServiceGeneralTabProps {
  form: UseServiceFormResult;
}

export function ServiceGeneralTab({ form }: ServiceGeneralTabProps) {
  const statusOptions = [
    { value: 'scheduled', label: 'Programat' },
    { value: 'in_service', label: 'În Service' },
    { value: 'completed', label: 'Finalizat' },
    { value: 'cancelled', label: 'Anulat' },
  ] as const;

  const priorityOptions = [
    { value: 'low', label: 'Scăzută' },
    { value: 'normal', label: 'Normală' },
    { value: 'high', label: 'Ridicată' },
  ] as const;

  const carId = form.form.watch('car_id');
  const status = form.form.watch('status');
  const priority = form.form.watch('priority');
  const receptionDate = form.form.watch('reception_date');
  const estimatedCompletion = form.form.watch('estimated_completion') ?? '';
  const kmAtReception = form.form.watch('km_at_reception')?.toString() ?? '';
  const mechanicText = form.form.watch('mechanic_text') ?? '';
  const internalNotes = form.form.watch('internal_notes') ?? '';

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-primary" />
          Detalii
        </h3>
      </div>
      <div className="flex flex-col gap-4">
        <div className="space-y-2">
          <Label className="text-sm">Mașină *</Label>
          <Popover
            open={!form.isCarLocked && form.carSearchOpen}
            onOpenChange={form.setCarSearchOpen}
          >
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                role="combobox"
                aria-expanded={form.carSearchOpen}
                disabled={form.isCarLocked}
                className="w-full justify-between font-normal h-8 text-sm"
              >
                {carId
                  ? (() => {
                      const car = form.cars.find((item) => item.id === carId);
                      return car
                        ? `${car.make} ${car.model} ${car.year ? `(${car.year})` : ''}`
                        : 'Selectează mașina';
                    })()
                  : 'Selectează mașina'}
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
              <Command>
                <CommandInput placeholder="Caută mașina..." />
                <CommandList>
                  <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                  <CommandGroup>
                    {form.cars.map((car) => {
                      const carLabel = `${car.make} ${car.model} ${car.year ? `(${car.year})` : ''}`;
                      return (
                        <CommandItem
                          key={car.id}
                          value={`${carLabel} ${car.id}`}
                          onSelect={() => {
                            form.form.setValue('car_id', car.id, { shouldDirty: true });
                            form.setCarSearchOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-4 w-4',
                              carId === car.id ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          {carLabel}
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {form.form.formState.errors.car_id && (
            <p className="text-destructive text-xs">{form.form.formState.errors.car_id.message}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-sm">Status</Label>
            <Select
              value={status}
              onValueChange={(v: string) =>
                form.form.setValue(
                  'status',
                  v as 'scheduled' | 'in_service' | 'completed' | 'cancelled',
                  { shouldDirty: true }
                )
              }
            >
              <SelectTrigger className="h-8 text-sm">
                <SelectValue placeholder="Selectează status" />
              </SelectTrigger>
              <SelectContent>
                {statusOptions.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-sm">Prioritate</Label>
            <Select
              value={priority}
              onValueChange={(v: string) =>
                form.form.setValue('priority', v as 'low' | 'normal' | 'high', {
                  shouldDirty: true,
                })
              }
            >
              <SelectTrigger className="h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {priorityOptions.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-sm">Data Programare</Label>
          <DateTimePicker
            value={receptionDate ? new Date(receptionDate) : undefined}
            onChange={(date) =>
              form.form.setValue('reception_date', date ? date.toISOString() : '', {
                shouldDirty: true,
              })
            }
            placeholder="Selectează data și ora"
            minHour={6}
            maxHour={22}
            maxMinute={0}
            className="h-8 text-sm"
          />
          {form.form.formState.errors.reception_date && (
            <p className="text-destructive text-xs">
              {form.form.formState.errors.reception_date.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label className="text-sm">Estimare Finalizare</Label>
          <DateTimePicker
            value={estimatedCompletion ? new Date(estimatedCompletion) : undefined}
            onChange={(date) =>
              form.form.setValue('estimated_completion', date ? date.toISOString() : null, {
                shouldDirty: true,
              })
            }
            placeholder="Selectează data estimată"
            className="h-8 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-sm">KM Intrare</Label>
            <Input
              type="number"
              className="h-8 text-sm"
              placeholder="ex: 125000"
              value={kmAtReception}
              onChange={(e) =>
                form.form.setValue(
                  'km_at_reception',
                  e.target.value === '' ? null : Number(e.target.value),
                  { shouldDirty: true }
                )
              }
            />
          </div>
          <div className="space-y-2">
            <Label className="text-sm">Mecanic / Service</Label>
            <Input
              className="h-8 text-sm"
              placeholder="ex: Service Auto Popescu"
              value={mechanicText}
              onChange={(e) =>
                form.form.setValue('mechanic_text', e.target.value || null, { shouldDirty: true })
              }
            />
          </div>
        </div>

        {/* Notes — managed via detail page (service_notes table) */}
      </div>
    </div>
  );
}
