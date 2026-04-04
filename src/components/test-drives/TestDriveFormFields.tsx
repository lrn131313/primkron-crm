import { addMinutes, format } from 'date-fns';
import { Check, ChevronsUpDown, Clock, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { useCars } from '@/hooks/useCars';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Schema & Types
// ---------------------------------------------------------------------------

export const testDriveFormSchema = z.object({
  car_id: z.string().min(1, 'Selectează o mașină'),
  assigned_agent_id: z.string().optional(),
  test_drive_date: z.string().optional(),
  test_drive_route: z.string().optional(),
  test_drive_duration: z.coerce.number().min(0).optional(),
  test_drive_km_start: z.coerce.number().min(0).optional(),
  test_drive_km_end: z.coerce.number().min(0).optional(),
  status: z.string().optional(),
  test_drive_interested: z.boolean().optional(),
  notes: z.string().optional(),
});

export type TestDriveFormValues = z.infer<typeof testDriveFormSchema>;

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const getCarLabel = (car: {
  make: string;
  model: string;
  year: number;
  stock_number: string;
}) => `${car.make} ${car.model} (${car.year}) - ${car.stock_number}`;

export const getAgentLabel = (m: {
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email: string;
}) => m.full_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.email;

export const checkOverlap = (
  allTestDrives: Array<{
    id?: string;
    car_id: string | null;
    status?: string | null;
    test_drive_date?: string | null;
    test_drive_duration?: number | null;
  }>,
  carId: string,
  dateStr: string,
  duration: number,
  editingTestDriveId?: string
): boolean => {
  if (!carId || !dateStr || !duration) return false;
  const newStart = new Date(dateStr).getTime();
  if (Number.isNaN(newStart)) return false;
  const newEnd = addMinutes(new Date(dateStr), duration).getTime();

  return allTestDrives.some((td) => {
    if (editingTestDriveId && td.id === editingTestDriveId) return false;
    if (td.car_id !== carId) return false;
    if (['cancelled', 'no_show'].includes(td.status || '')) return false;
    if (!td.test_drive_date || !td.test_drive_duration) return false;
    const existStart = new Date(td.test_drive_date).getTime();
    const existEnd = addMinutes(new Date(td.test_drive_date), td.test_drive_duration).getTime();
    return newStart < existEnd && newEnd > existStart;
  });
};

export const hasActiveTestDrive = (
  allTestDrives: Array<{
    id?: string;
    car_id: string | null;
    status?: string | null;
  }>,
  carId: string,
  editingTestDriveId?: string
): boolean => {
  return allTestDrives.some(
    (td) =>
      td.car_id === carId &&
      td.status === 'scheduled' &&
      (!editingTestDriveId || td.id !== editingTestDriveId)
  );
};

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface TestDriveFormFieldsProps {
  form: UseFormReturn<TestDriveFormValues>;
  showCustomerField?: boolean;
  fixedCarId?: string;
  /** Render a customer combobox alongside the car field in a 2-column grid */
  customerSlot?: React.ReactNode;
  allTestDrives: Array<{
    id?: string;
    car_id: string | null;
    status?: string | null;
    test_drive_date?: string | null;
    test_drive_duration?: number | null;
  }>;
  isEditMode?: boolean;
  editingTestDriveId?: string;
  /** Extra car IDs to include even if not available/reserved (e.g. current test-drive car) */
  extraCarIds?: string[];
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
  allTestDrives,
  isEditMode,
  editingTestDriveId,
  extraCarIds,
  hideNotes,
}: TestDriveFormFieldsProps) {
  const { cars } = useCars();
  const { members: teamMembers } = useTeamMembers();
  const { role } = useAuth();
  const isAgent = role === 'agent';

  const [carSearch, setCarSearch] = useState('');
  const [carOpen, setCarOpen] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');
  const [agentOpen, setAgentOpen] = useState(false);

  const availableCars = cars.filter(
    (c) =>
      c.status === 'available' ||
      c.status === 'reserved' ||
      (extraCarIds && extraCarIds.includes(c.id))
  );

  const carField = (
    <FormField
      control={form.control}
      name="car_id"
      render={({ field }) => {
        const selectedCar = availableCars.find((c) => c.id === field.value);
        const filteredCars = carSearch
          ? availableCars.filter((c) => {
              const searchable = `${getCarLabel(c)} ${c.vin || ''}`;
              return normalize(searchable).includes(normalize(carSearch));
            })
          : availableCars;
        const isFixed = !!fixedCarId;
        return (
          <FormItem className="flex flex-col min-w-0">
            <FormLabel className="text-xs">Mașină *</FormLabel>
            <Popover open={isFixed ? false : carOpen} onOpenChange={setCarOpen}>
              <PopoverTrigger asChild>
                <FormControl>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    disabled={isFixed}
                    className={cn(
                      'w-full justify-between font-normal h-9 text-sm min-w-0 overflow-hidden',
                      !field.value && 'text-muted-foreground'
                    )}
                  >
                    <span className="truncate">
                      {selectedCar
                        ? `${selectedCar.make} ${selectedCar.model} (${selectedCar.year})`
                        : 'Selectează mașina'}
                    </span>
                    {field.value && !isFixed ? (
                      <span
                        role="button"
                        tabIndex={0}
                        className="ml-2 shrink-0 opacity-50 hover:opacity-100 cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          field.onChange('');
                          setCarOpen(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.stopPropagation();
                            field.onChange('');
                          }
                        }}
                      >
                        <X className="h-4 w-4" />
                      </span>
                    ) : (
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    )}
                  </Button>
                </FormControl>
              </PopoverTrigger>
              <PopoverContent
                className="w-[--radix-popover-trigger-width] min-w-[280px] p-0"
                align="start"
              >
                <Command shouldFilter={false}>
                  <CommandInput
                    placeholder="Caută mașină..."
                    value={carSearch}
                    onValueChange={setCarSearch}
                  />
                  <CommandList className="max-h-[240px]">
                    <CommandEmpty>Nu s-a găsit nicio mașină.</CommandEmpty>
                    <CommandGroup className="[&_[cmdk-item]+[cmdk-item]]:border-t [&_[cmdk-item]+[cmdk-item]]:border-border/40">
                      {filteredCars.map((car) => {
                        const isActive = hasActiveTestDrive(
                          allTestDrives,
                          car.id,
                          editingTestDriveId
                        );
                        return (
                          <CommandItem
                            key={car.id}
                            value={car.id}
                            onSelect={() => {
                              field.onChange(car.id);
                              setCarOpen(false);
                              setCarSearch('');
                            }}
                          >
                            <Check
                              className={cn(
                                'mr-2 h-4 w-4 shrink-0',
                                field.value === car.id ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            <div className="flex flex-col min-w-0 flex-1">
                              <span className="font-medium truncate">
                                {car.make} {car.model} ({car.year})
                              </span>
                              <span className="text-xs text-muted-foreground truncate">
                                {car.vin || car.stock_number}
                              </span>
                            </div>
                            {isActive && (
                              <span className="ml-auto text-xs text-orange-600 shrink-0">
                                În test drive
                              </span>
                            )}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );

  return (
    <>
      {/* Client (full width) */}
      {customerSlot}

      {/* Car (full width) */}
      {carField}

      {/* Agent + Data & Ora */}
      <div className="grid grid-cols-1 gap-4">
        {/* Agent combobox */}
        <FormField
          control={form.control}
          name="assigned_agent_id"
          render={({ field }) => {
            const selectedAgent = teamMembers.find((m) => m.id === field.value);
            const filteredAgents = agentSearch
              ? teamMembers.filter((m) =>
                  normalize(getAgentLabel(m)).includes(normalize(agentSearch))
                )
              : teamMembers;
            return (
              <FormItem className="flex flex-col">
                <FormLabel className="text-xs">Agent</FormLabel>
                <Popover open={isAgent ? false : agentOpen} onOpenChange={setAgentOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        disabled={isAgent}
                        className={cn(
                          'w-full justify-between font-normal h-9 text-sm min-w-0 overflow-hidden',
                          !field.value && 'text-muted-foreground'
                        )}
                      >
                        <span className="truncate">
                          {selectedAgent ? getAgentLabel(selectedAgent) : 'Selectează agentul'}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command shouldFilter={false}>
                      <CommandInput
                        placeholder="Caută agent..."
                        value={agentSearch}
                        onValueChange={setAgentSearch}
                      />
                      <CommandList>
                        <CommandEmpty>Nu s-a găsit niciun agent.</CommandEmpty>
                        <CommandGroup>
                          {filteredAgents.map((agent) => (
                            <CommandItem
                              key={agent.id}
                              value={agent.id}
                              onSelect={() => {
                                field.onChange(agent.id);
                                setAgentOpen(false);
                                setAgentSearch('');
                              }}
                            >
                              <Check
                                className={cn(
                                  'mr-2 h-4 w-4',
                                  field.value === agent.id ? 'opacity-100' : 'opacity-0'
                                )}
                              />
                              {getAgentLabel(agent)}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            );
          }}
        />

        {/* Data & Ora */}
        <FormField
          control={form.control}
          name="test_drive_date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="text-xs">Data și Ora</FormLabel>
              <FormControl>
                <DateTimePicker
                  value={field.value ? new Date(field.value) : undefined}
                  onChange={(date) => field.onChange(date?.toISOString() || '')}
                  placeholder="Selectează data și ora"
                  minHour={6}
                  maxHour={21}
                  maxMinute={30}
                  className="h-9 text-sm"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Traseu + Durata */}
      <div className="grid grid-cols-1 gap-4">
        <FormField
          control={form.control}
          name="test_drive_route"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="text-xs">Traseu</FormLabel>
              <FormControl>
                <Input placeholder="ex: București - Otopeni" className="h-9 text-sm" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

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

            if (field.value && field.value > maxDuration) {
              setTimeout(() => field.onChange(maxDuration > 0 ? maxDuration : 0), 0);
            }

            return (
              <FormItem className="flex flex-col">
                <FormLabel className="text-xs">Durată</FormLabel>
                <Select
                  onValueChange={(val) => field.onChange(Number(val))}
                  value={field.value ? String(field.value) : ''}
                >
                  <FormControl>
                    <SelectTrigger className="h-9 text-sm">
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
      </div>

      {/* Calculated end time */}
      <EndTimeDisplay form={form} />

      {/* KM la plecare + KM la sosire */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="test_drive_km_start"
          render={({ field }) => {
            const carId = form.watch('car_id');
            const selectedCar = availableCars.find((c) => c.id === carId);
            const carMileage = selectedCar?.mileage;
            return (
              <FormItem className="flex flex-col">
                <FormLabel className="text-xs">Km la plecare</FormLabel>
                <div className="flex gap-2">
                  <FormControl>
                    <Input
                      type="number"
                      placeholder="ex: 45230"
                      className="h-9 text-sm"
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
                      className="shrink-0 h-9 w-9"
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
                <FormLabel className="text-xs">KM la sosire (final)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="ex: 45280"
                    className="h-9 text-sm"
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
              <FormLabel className="text-xs">Status</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="h-9 text-sm">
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
              <FormLabel className="invisible hidden text-xs sm:block">Interes</FormLabel>
              <FormControl>
                <label
                  className={cn(
                    'flex h-9 cursor-pointer items-center gap-3 rounded-md border px-3 transition-colors',
                    field.value
                      ? 'border-green-500 bg-white shadow-sm dark:border-green-700 dark:bg-background'
                      : 'border-border/60 bg-white hover:border-green-500 dark:bg-background dark:hover:border-green-700'
                  )}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm">Clientul este interesat</span>
                </label>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Observații */}
      {!hideNotes && (
        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="text-xs">Observații</FormLabel>
              <FormControl>
                <Textarea
                  rows={3}
                  placeholder="Observații adiționale..."
                  className="resize-none text-sm"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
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
      <div className="flex items-center gap-2 text-sm text-muted-foreground rounded-md border bg-muted/30 h-9 px-3">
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
