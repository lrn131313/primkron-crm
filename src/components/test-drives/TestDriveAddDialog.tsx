import { zodResolver } from '@hookform/resolvers/zod';
import { addMinutes, format } from 'date-fns';
import { Check, ChevronsUpDown, Clock, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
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
import { useAllTestDrives, useCreateTestDrive } from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { useCars } from '@/hooks/useCars';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const formSchema = z.object({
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

type FormValues = z.infer<typeof formSchema>;

interface TestDriveAddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
}

export function TestDriveAddDialog({ open, onOpenChange, customerId }: TestDriveAddDialogProps) {
  const createTestDrive = useCreateTestDrive();
  const { cars } = useCars();
  const { members: teamMembers } = useTeamMembers();
  const { profile } = useAuth();
  const { data: allTestDrives = [] } = useAllTestDrives();

  const [carSearch, setCarSearch] = useState('');
  const [carOpen, setCarOpen] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');
  const [agentOpen, setAgentOpen] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      car_id: '',
      assigned_agent_id: profile?.id || '',
      test_drive_date: '',
      test_drive_route: '',
      test_drive_duration: undefined,
      test_drive_km_start: undefined,
      test_drive_km_end: undefined,
      status: 'scheduled',
      test_drive_interested: false,
      notes: '',
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        car_id: '',
        assigned_agent_id: profile?.id || '',
        test_drive_date: '',
        test_drive_route: '',
        test_drive_duration: undefined,
        test_drive_km_start: undefined,
        test_drive_km_end: undefined,
        status: 'scheduled',
        test_drive_interested: false,
        notes: '',
      });
    }
  }, [open, form, profile?.id]);

  const getCarLabel = (car: (typeof cars)[0]) =>
    `${car.make} ${car.model} (${car.year}) - ${car.stock_number}`;

  const getAgentLabel = (m: (typeof teamMembers)[0]) =>
    m.full_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.email;

  const checkOverlap = (carId: string, dateStr: string, duration: number): boolean => {
    if (!carId || !dateStr || !duration) return false;
    const newStart = new Date(dateStr).getTime();
    const newEnd = addMinutes(new Date(dateStr), duration).getTime();

    return allTestDrives.some((td) => {
      if (td.car_id !== carId) return false;
      if (['cancelled', 'no_show'].includes(td.status || '')) return false;
      if (!td.test_drive_date || !td.test_drive_duration) return false;
      const existStart = new Date(td.test_drive_date).getTime();
      const existEnd = addMinutes(new Date(td.test_drive_date), td.test_drive_duration).getTime();
      return newStart < existEnd && newEnd > existStart;
    });
  };

  const hasActiveTestDrive = (carId: string): boolean => {
    return allTestDrives.some((td) => td.car_id === carId && td.status === 'in_progress');
  };

  const onSubmit = async (values: FormValues) => {
    // Block if car is currently in an active test-drive
    if (values.car_id && hasActiveTestDrive(values.car_id)) {
      toast.error('Mașină indisponibilă', {
        description: 'Această mașină este deja într-un test drive activ. Finalizează-l mai întâi.',
      });
      return;
    }

    // Check for time overlap on the same car
    if (values.car_id && values.test_drive_date && values.test_drive_duration) {
      if (checkOverlap(values.car_id, values.test_drive_date, values.test_drive_duration)) {
        toast.error('Suprapunere de program', {
          description: 'Această mașină are deja un test drive programat în intervalul selectat.',
        });
        return;
      }
    }

    try {
      await createTestDrive.mutateAsync({
        customer_id: customerId,
        car_id: values.car_id || undefined,
        assigned_agent_id: values.assigned_agent_id || undefined,
        test_drive_date: values.test_drive_date || undefined,
        test_drive_route: values.test_drive_route || undefined,
        test_drive_duration: values.test_drive_duration || undefined,
        test_drive_km_start: values.test_drive_km_start || undefined,
        test_drive_km_end: values.test_drive_km_end || undefined,
        status: values.status || undefined,
        test_drive_interested: values.test_drive_interested || undefined,
        notes: values.notes || undefined,
      });
      onOpenChange(false);
    } catch {
      // Error handled by mutation
    }
  };

  const availableCars = cars.filter((c) => c.status === 'available' || c.status === 'reserved');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Programează Test Drive</DialogTitle>
          <DialogDescription className="sr-only">Formular programare test drive</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* Row 1: Mașină */}
            <FormField
              control={form.control}
              name="car_id"
              render={({ field }) => {
                const selectedCar = availableCars.find((c) => c.id === field.value);
                const filteredCars = carSearch
                  ? availableCars.filter((c) =>
                      normalize(getCarLabel(c)).includes(normalize(carSearch))
                    )
                  : availableCars;
                return (
                  <FormItem className="flex flex-col">
                    <FormLabel>Mașină *</FormLabel>
                    <Popover open={carOpen} onOpenChange={setCarOpen}>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            role="combobox"
                            className={cn(
                              'w-full justify-between font-normal',
                              !field.value && 'text-muted-foreground'
                            )}
                          >
                            <span className="truncate">
                              {selectedCar ? getCarLabel(selectedCar) : 'Selectează mașina'}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent
                        className="w-[--radix-popover-trigger-width] p-0"
                        align="start"
                      >
                        <Command shouldFilter={false}>
                          <CommandInput
                            placeholder="Caută mașină..."
                            value={carSearch}
                            onValueChange={setCarSearch}
                          />
                          <CommandList>
                            <CommandEmpty>Nu s-a găsit nicio mașină.</CommandEmpty>
                            <CommandGroup>
                              {filteredCars.map((car) => (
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
                                      'mr-2 h-4 w-4',
                                      field.value === car.id ? 'opacity-100' : 'opacity-0'
                                    )}
                                  />
                                  <span className="truncate">{getCarLabel(car)}</span>
                                  {hasActiveTestDrive(car.id) && (
                                    <span className="ml-auto text-xs text-orange-600 shrink-0">
                                      În test drive
                                    </span>
                                  )}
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

            {/* Row 2: Agent + Data & Ora */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Agent combobox with search */}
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
                      <FormLabel>Agent</FormLabel>
                      <Popover open={agentOpen} onOpenChange={setAgentOpen}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              role="combobox"
                              className={cn(
                                'w-full justify-between font-normal',
                                !field.value && 'text-muted-foreground'
                              )}
                            >
                              {selectedAgent ? getAgentLabel(selectedAgent) : 'Selectează agentul'}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent
                          className="w-[--radix-popover-trigger-width] p-0"
                          align="start"
                        >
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
                    <FormLabel>Data și Ora</FormLabel>
                    <FormControl>
                      <DateTimePicker
                        value={field.value ? new Date(field.value) : undefined}
                        onChange={(date) => field.onChange(date?.toISOString() || '')}
                        placeholder="Selectează data și ora"
                        minHour={6}
                        maxHour={21}
                        maxMinute={30}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Row 3: Traseu + Durată */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="test_drive_route"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Traseu</FormLabel>
                    <FormControl>
                      <Input placeholder="ex: București - Otopeni" {...field} />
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
                    field.onChange(maxDuration > 0 ? maxDuration : 0);
                  }

                  return (
                    <FormItem className="flex flex-col">
                      <FormLabel>Durată</FormLabel>
                      <Select
                        onValueChange={(val) => field.onChange(Number(val))}
                        value={field.value ? String(field.value) : ''}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selectează durata" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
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
                              Selectează mai întâi ora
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
            {(() => {
              const tdDate = form.watch('test_drive_date');
              const tdDuration = form.watch('test_drive_duration');
              if (!tdDate || !tdDuration) return null;
              try {
                const startDate = new Date(tdDate);
                if (Number.isNaN(startDate.getTime())) return null;
                const endDate = addMinutes(startDate, tdDuration);
                return (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground rounded-md border bg-muted/30 p-3">
                    <Clock className="h-4 w-4" />
                    <span>
                      Ora estimată de sfârșit:{' '}
                      <span className="font-medium text-foreground">
                        {format(endDate, 'HH:mm')}
                      </span>
                    </span>
                  </div>
                );
              } catch {
                return null;
              }
            })()}

            {/* Row 4: KM la plecare + KM la sosire */}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="test_drive_km_start"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Km la plecare</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="ex: 45230"
                        {...field}
                        value={field.value || ''}
                        onChange={(e) =>
                          field.onChange(e.target.value === '' ? undefined : Number(e.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="test_drive_km_end"
                render={({ field }) => {
                  const kmStart = form.watch('test_drive_km_start');
                  return (
                    <FormItem className="flex flex-col">
                      <FormLabel>KM la sosire (final)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          placeholder="ex: 45280"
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
                            Distanță parcursă: {(field.value! - kmStart!).toLocaleString('ro-RO')}{' '}
                            km
                          </p>
                        ))}
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
            </div>

            {/* Row 5: Status + Interesat */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Status */}
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Status</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="scheduled">Programat</SelectItem>
                        <SelectItem value="in_progress">În desfășurare</SelectItem>
                        <SelectItem value="completed">Finalizat</SelectItem>
                        <SelectItem value="cancelled">Anulat</SelectItem>
                        <SelectItem value="no_show">Neprezentat</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Interesat */}
              <FormField
                control={form.control}
                name="test_drive_interested"
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2 sm:mt-8">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="!mt-0 cursor-pointer font-normal">
                      Clientul este interesat
                    </FormLabel>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Observații */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Observații</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder="Observații adiționale..."
                      className="resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Anulează
              </Button>
              <Button type="submit" disabled={createTestDrive.isPending}>
                {createTestDrive.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Programează
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
