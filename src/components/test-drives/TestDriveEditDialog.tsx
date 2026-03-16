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
import {
  type TestDriveWithRelations,
  useAllTestDrives,
  useUpdateTestDrive,
} from '@/hooks/useAllTestDrives';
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

interface TestDriveEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  testDrive: TestDriveWithRelations | null;
}

export function TestDriveEditDialog({ open, onOpenChange, testDrive }: TestDriveEditDialogProps) {
  const updateTestDrive = useUpdateTestDrive();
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
    defaultValues: {},
  });

  useEffect(() => {
    if (testDrive && open) {
      form.reset({
        car_id: testDrive.car_id || '',
        assigned_agent_id: testDrive.assigned_agent_id || profile?.id || '',
        test_drive_date: testDrive.test_drive_date || '',
        test_drive_route: testDrive.test_drive_route || '',
        test_drive_duration: testDrive.test_drive_duration || undefined,
        test_drive_km_start: testDrive.test_drive_km_start || undefined,
        test_drive_km_end: testDrive.test_drive_km_end || undefined,
        status: testDrive.status || 'scheduled',
        test_drive_interested: testDrive.test_drive_interested === true,
        notes: testDrive.notes || '',
      });
    }
  }, [testDrive, open, form, profile?.id]);

  const getCarLabel = (car: (typeof cars)[0]) =>
    `${car.make} ${car.model} (${car.year}) - ${car.stock_number}`;

  const getAgentLabel = (m: (typeof teamMembers)[0]) =>
    m.full_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.email;

  const checkOverlap = (carId: string, dateStr: string, duration: number): boolean => {
    if (!carId || !dateStr || !duration) return false;
    const newStart = new Date(dateStr).getTime();
    const newEnd = addMinutes(new Date(dateStr), duration).getTime();

    return allTestDrives.some((td) => {
      if (td.id === testDrive?.id) return false; // skip self
      if (td.car_id !== carId) return false;
      if (['cancelled', 'no_show'].includes(td.status || '')) return false;
      if (!td.test_drive_date || !td.test_drive_duration) return false;
      const existStart = new Date(td.test_drive_date).getTime();
      const existEnd = addMinutes(new Date(td.test_drive_date), td.test_drive_duration).getTime();
      return newStart < existEnd && newEnd > existStart;
    });
  };

  const onSubmit = async (values: FormValues) => {
    if (!testDrive) return;

    // Check for time overlap on the same car
    if (values.car_id && values.test_drive_date && values.test_drive_duration) {
      if (checkOverlap(values.car_id, values.test_drive_date, values.test_drive_duration)) {
        toast.error('Suprapunere de program', {
          description: 'Această mașină are deja un test drive programat în intervalul selectat.',
        });
        return;
      }
    }

    await updateTestDrive.mutateAsync({
      id: testDrive.id,
      car_id: values.car_id || null,
      assigned_agent_id: values.assigned_agent_id || null,
      test_drive_date: values.test_drive_date || null,
      test_drive_route: values.test_drive_route || null,
      test_drive_duration: values.test_drive_duration || null,
      test_drive_km_start: values.test_drive_km_start || null,
      test_drive_km_end: values.test_drive_km_end || null,
      status: values.status || undefined,
      test_drive_interested: values.test_drive_interested ?? false,
      notes: values.notes || null,
    });

    onOpenChange(false);
  };

  if (!testDrive) return null;

  const availableCars = cars.filter(
    (c) => c.status === 'available' || c.status === 'reserved' || c.id === testDrive.car_id
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Editare Test Drive</DialogTitle>
          <DialogDescription className="sr-only">Formular editare test drive</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* Row 1: Mașină + Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Mașină combobox with search */}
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
                                    {getCarLabel(car)}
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
            </div>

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
              {/* Traseu */}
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

              {/* Durată */}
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
                    } catch (error) {
  console.error("Caught error:", error);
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
              } catch (error) {
  console.error("Caught error:", error);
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
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : undefined)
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

            {/* Interesat */}
            <FormField
              control={form.control}
              name="test_drive_interested"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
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
              <Button type="submit" disabled={updateTestDrive.isPending}>
                {updateTestDrive.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Salvează
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
