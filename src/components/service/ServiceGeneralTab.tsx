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
import { cn } from '@/lib/utils';
import type { UseServiceFormResult } from '@/hooks/useServiceForm';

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
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <ClipboardList className="h-4 w-4 text-primary" />
        Informații comandă
      </p>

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
              className="w-full justify-between font-normal h-9 text-sm"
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
              form.form.setValue('status', v as any, { shouldDirty: true })
            }
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue />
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
              form.form.setValue('priority', v as any, { shouldDirty: true })
            }
          >
            <SelectTrigger className="h-9 text-sm">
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
          className="h-9 text-sm"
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
          className="h-9 text-sm"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="text-sm">KM Intrare</Label>
          <Input
            type="number"
            className="h-9 text-sm"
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
            className="h-9 text-sm"
            placeholder="ex: Service Auto Popescu"
            value={mechanicText}
            onChange={(e) =>
              form.form.setValue('mechanic_text', e.target.value || null, { shouldDirty: true })
            }
          />
        </div>
      </div>

      {form.order ? (
        <div className="space-y-3">
          <Label className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Wrench className="h-4 w-4 text-primary" />
            Notițe
          </Label>
          <Textarea
            className="text-sm"
            placeholder="Scrie o notă nouă..."
            value={form.newNote}
            onChange={(e) => form.setNewNote(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={!form.newNote.trim() || form.addNote.isPending}
              onClick={() => {
                if (!form.newNote.trim()) return;
                form.addNote.mutate(form.newNote.trim(), {
                  onSuccess: () => form.setNewNote(''),
                });
              }}
            >
              {form.addNote.isPending ? 'Se adaugă...' : 'Adaugă notă'}
            </Button>
          </div>

          {form.serviceNotes.length > 0 && (
            <div className="space-y-2">
              {form.serviceNotes.map((note) => (
                <div
                  key={note.id}
                  className="space-y-2 overflow-hidden rounded-xl border border-border/60 bg-background/80 p-4"
                >
                  {form.editingNoteId === note.id ? (
                    <div className="space-y-2">
                      <Textarea
                        value={form.editingNoteContent}
                        onChange={(e) => form.setEditingNoteContent(e.target.value)}
                        rows={3}
                      />
                      <div className="flex gap-2 justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7"
                          onClick={() => form.setEditingNoteId(null)}
                        >
                          Anulează
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-7"
                          disabled={!form.editingNoteContent.trim() || form.updateNote.isPending}
                          onClick={() => {
                            form.updateNote.mutate(
                              {
                                noteId: note.id,
                                content: form.editingNoteContent.trim(),
                              },
                              { onSuccess: () => form.setEditingNoteId(null) }
                            );
                          }}
                        >
                          {form.updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
                  )}

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {note.author?.full_name || 'Necunoscut'} &middot;{' '}
                      {note.created_at
                        ? format(new Date(note.created_at), 'dd MMM yyyy, HH:mm', {
                            locale: ro,
                          })
                        : ''}
                      {note.updated_at && note.updated_at !== note.created_at && ' (editat)'}
                    </span>
                    {note.created_by === form.currentUserId && form.editingNoteId !== note.id && (
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2"
                          onClick={() => {
                            form.setEditingNoteId(note.id);
                            form.setEditingNoteContent(note.content);
                          }}
                        >
                          <Pencil className="h-3 w-3 mr-1" />
                          Editează
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-destructive hover:text-destructive"
                          onClick={() => form.deleteNote.mutate(note.id)}
                          disabled={form.deleteNote.isPending}
                        >
                          <Trash2 className="h-3 w-3 mr-1" />
                          Șterge
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <Label className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Wrench className="h-4 w-4 text-primary" />
            Note interne
          </Label>
          <Textarea
            className="text-sm"
            placeholder="Observații pentru echipă (opțional)"
            value={internalNotes}
            onChange={(e) =>
              form.form.setValue('internal_notes', e.target.value || null, { shouldDirty: true })
            }
            rows={3}
          />
        </div>
      )}
    </div>
  );
}
