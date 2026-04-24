import { addMinutes, format } from 'date-fns';
import { Clock, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { CarCombobox } from '@/components/cars/CarCombobox';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getAgentLabel } from '@/features/test-drive-form/helpers';
import type { TestDriveFormValues } from '@/features/test-drive-form/schema';
import { useAuth } from '@/hooks/useAuth';
import { useCarById } from '@/hooks/useCars';
import { useTeamMembers } from '@/hooks/useTeamMembers';

export {
  checkOverlap,
  getAgentLabel,
  hasActiveTestDrive,
} from '@/features/test-drive-form/helpers';
// Schema + helpers moved to `src/features/test-drive-form/{schema,helpers}.ts`.
// Re-exports below preserve import compatibility for dialog consumers that
// still import from this path.
export {
  type TestDriveFormValues,
  testDriveFormSchema,
} from '@/features/test-drive-form/schema';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface TestDriveFormFieldsProps {
  form: UseFormReturn<TestDriveFormValues>;
  showCustomerField?: boolean;
  fixedCarId?: string;
  /** Render a customer combobox alongside the car field in a 2-column grid */
  customerSlot?: React.ReactNode;
  isEditMode?: boolean;
  editingTestDriveId?: string;
  /** Hide the notes textarea (e.g. when page manages notes separately) */
  hideNotes?: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function TestDriveFormFields({
  form,
  fixedCarId,
  customerSlot,
  isEditMode,
  editingTestDriveId,
  hideNotes,
}: TestDriveFormFieldsProps) {
  const { members: teamMembers } = useTeamMembers();
  const { role } = useAuth();
  const isAgent = role === 'agent';

  // Resolve the currently-selected car (shared cache with CarCombobox)
  // so we can surface its mileage in the km-start sync button.
  const watchedCarId = form.watch('car_id');
  const { car: selectedCar } = useCarById(watchedCarId || undefined);

  const carField = (
    <FormField
      control={form.control}
      name="car_id"
      render={({ field }) => (
        <CarCombobox
          field={field}
          label="Mașină *"
          placeholder="Selectează mașina"
          statuses={['available', 'reserved']}
          clearable
          disabled={!!fixedCarId}
        />
      )}
    />
  );

  const agentField = (
    <FormField
      control={form.control}
      name="assigned_agent_id"
      render={({ field }) => (
        <FormItem className="flex flex-col">
          <FormLabel className="text-sm">Agent</FormLabel>
          <Select onValueChange={field.onChange} value={field.value} disabled={isAgent}>
            <FormControl>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue placeholder="Selectează agentul" />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {teamMembers.map((agent) => (
                <SelectItem key={agent.id} value={agent.id}>
                  {getAgentLabel(agent)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  // Clamp duration when max changes (e.g. user picks a later start time)
  const watchedDate = form.watch('test_drive_date');
  const watchedDuration = form.watch('test_drive_duration');
  useEffect(() => {
    if (!watchedDate || !watchedDuration) return;
    const CLOSING_MINUTES = 22 * 60;
    try {
      const start = new Date(watchedDate);
      if (Number.isNaN(start.getTime())) return;
      const startMinutes = start.getHours() * 60 + start.getMinutes();
      const remaining = CLOSING_MINUTES - startMinutes;
      const maxDur = Math.min(120, Math.max(remaining, 0));
      if (watchedDuration > maxDur) {
        form.setValue('test_drive_duration', maxDur > 0 ? maxDur : 0);
      }
    } catch {
      /* ignore */
    }
  }, [watchedDate, watchedDuration, form]);

  return (
    <>
      {/* Client + Car row (when customer selector shown) OR Car solo */}
      {customerSlot ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {customerSlot}
          {carField}
        </div>
      ) : (
        carField
      )}

      {/* Data & Ora */}
      <FormField
        control={form.control}
        name="test_drive_date"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel className="text-sm">Data și Ora</FormLabel>
            <FormControl>
              <DateTimePicker
                value={field.value ? new Date(field.value) : undefined}
                onChange={(date) => field.onChange(date?.toISOString() || '')}
                placeholder="Selectează data și ora"
                minHour={6}
                maxHour={21}
                maxMinute={30}
                className="h-8 text-sm"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {/* Traseu */}
      <FormField
        control={form.control}
        name="test_drive_route"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel className="text-sm">Traseu</FormLabel>
            <FormControl>
              <Input placeholder="ex: București - Otopeni" className="h-8 text-sm" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {/* Durată + Agent */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="test_drive_duration"
          render={({ field }) => {
            const tdDate = form.watch('test_drive_date');
            const CLOSING_MINUTES = 22 * 60;
            let maxDuration = 120;

            if (tdDate) {
              try {
                const start = new Date(tdDate);
                if (!Number.isNaN(start.getTime())) {
                  const startMinutes = start.getHours() * 60 + start.getMinutes();
                  const remaining = CLOSING_MINUTES - startMinutes;
                  maxDuration = Math.min(maxDuration, Math.max(remaining, 0));
                }
              } catch {
                /* ignore */
              }
            }

            const durationOptions = Array.from(
              { length: Math.floor(maxDuration / 5) },
              (_, i) => (i + 1) * 5
            );

            return (
              <FormItem className="flex flex-col">
                <FormLabel className="text-sm">Durată</FormLabel>
                <Select
                  onValueChange={(val) => field.onChange(Number(val))}
                  value={field.value ? String(field.value) : ''}
                >
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează durata" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent className="max-h-[200px]">
                    {durationOptions.length > 0 ? (
                      durationOptions.map((min) => (
                        <SelectItem key={min} value={String(min)}>
                          {min >= 60
                            ? `${Math.floor(min / 60)}h ${min % 60 ? `${min % 60}min` : ''}`
                            : `${min} min`}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="0" disabled>
                        {tdDate && maxDuration <= 0
                          ? 'Ora depășește programul (22:00)'
                          : 'Selectează mai întâi ora'}
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
                {tdDate && maxDuration < 120 && maxDuration > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Durată maximă: {maxDuration} min (programul se închide la 22:00)
                  </p>
                )}
                <FormMessage />
              </FormItem>
            );
          }}
        />
        {agentField}
      </div>

      {/* Calculated end time */}
      <EndTimeDisplay form={form} />

      {/* KM la plecare + KM la sosire */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="test_drive_km_start"
          render={({ field }) => {
            const carMileage = selectedCar?.mileage;
            return (
              <FormItem className="flex flex-col">
                <FormLabel className="text-sm">Km la plecare</FormLabel>
                <div className="flex gap-2">
                  <FormControl>
                    <Input
                      type="number"
                      placeholder="ex: 45230"
                      className="h-8 text-sm"
                      {...field}
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : undefined)
                      }
                    />
                  </FormControl>
                  {carMileage != null && carMileage > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="shrink-0 h-8 w-9"
                      title={`Sincronizează cu KM mașină (${carMileage.toLocaleString('ro-RO')} km)`}
                      onClick={() => field.onChange(carMileage)}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                {carMileage != null && carMileage > 0 && (
                  <p className="text-xs text-muted-foreground">
                    KM mașină: {carMileage.toLocaleString('ro-RO')} km
                  </p>
                )}
                <FormMessage />
              </FormItem>
            );
          }}
        />

        <FormField
          control={form.control}
          name="test_drive_km_end"
          render={({ field }) => {
            const kmStart = form.watch('test_drive_km_start');
            return (
              <FormItem className="flex flex-col">
                <FormLabel className="text-sm">KM la sosire (final)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="ex: 45280"
                    className="h-8 text-sm"
                    {...field}
                    value={field.value ?? ''}
                    onChange={(e) =>
                      field.onChange(e.target.value ? Number(e.target.value) : undefined)
                    }
                  />
                </FormControl>
                {(field.value ?? 0) > 0 &&
                  (kmStart ?? 0) > 0 &&
                  (field.value! < kmStart! ? (
                    <p className="text-xs text-destructive">
                      KM final trebuie să fie mai mare sau egal cu KM start (
                      {kmStart?.toLocaleString('ro-RO')})
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Distanță parcursă: {(field.value! - kmStart!).toLocaleString('ro-RO')} km
                    </p>
                  ))}
                <FormMessage />
              </FormItem>
            );
          }}
        />
      </div>

      {/* Status + Interesat */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="status"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="text-sm">Status</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="scheduled">Programat</SelectItem>
                  <SelectItem value="completed">Finalizat</SelectItem>
                  <SelectItem value="cancelled">Anulat</SelectItem>
                  <SelectItem value="no_show">Neprezentat</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="test_drive_interested"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="invisible hidden text-sm sm:block">Interes</FormLabel>
              <label
                className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${
                  field.value
                    ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60'
                    : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'
                }`}
              >
                <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                <span className="text-sm leading-none">Clientul este interesat</span>
              </label>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Notes — managed via detail page (test_drive_notes table) */}
    </>
  );
}

// ---------------------------------------------------------------------------
// End-time display sub-component (avoids inline IIFE)
// ---------------------------------------------------------------------------

function EndTimeDisplay({ form }: { form: UseFormReturn<TestDriveFormValues> }) {
  const tdDate = form.watch('test_drive_date');
  const tdDuration = form.watch('test_drive_duration');
  if (!tdDate || !tdDuration) return null;
  try {
    const startDate = new Date(tdDate);
    if (Number.isNaN(startDate.getTime())) return null;
    const endDate = addMinutes(startDate, tdDuration);
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground rounded-md border bg-muted/30 h-8 px-3">
        <Clock className="h-4 w-4" />
        <span>
          Ora estimată de sfârșit:{' '}
          <span className="font-medium text-foreground">{format(endDate, 'HH:mm')}</span>
        </span>
      </div>
    );
  } catch {
    return null;
  }
}
