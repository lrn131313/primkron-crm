import { zodResolver } from '@hookform/resolvers/zod';
import { addMinutes, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ArrowLeft,
  Check,
  ChevronsUpDown,
  Clock,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  useAllTestDrives,
  useCreateTestDrive,
  useTestDriveById,
  useUpdateTestDrive,
} from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { useCars } from '@/hooks/useCars';
import { useCustomers } from '@/hooks/useCustomers';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { type TestDriveNote, useTestDriveNotes } from '@/hooks/useTestDriveNotes';
import { cn, safeFormatDate } from '@/lib/utils';

const formSchema = z
  .object({
    customer_id: z.string().min(1, 'Selectează un client'),
    car_id: z.string().min(1, 'Selectează o mașină'),
    test_drive_date: z.string().optional(),
    test_drive_route: z.string().optional(),
    test_drive_duration: z.coerce.number().min(0).optional(),
    test_drive_km_start: z.coerce.number().min(0).optional(),
    test_drive_km_end: z.coerce.number().min(0).optional(),
    assigned_agent_id: z.string().optional(),
    status: z.string().optional(),
    test_drive_interested: z.boolean().optional(),
    notes: z.string().optional(),
    customer_feedback: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.test_drive_km_start !== undefined &&
      data.test_drive_km_end !== undefined &&
      data.test_drive_km_end < data.test_drive_km_start
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'KM final trebuie să fie mai mare sau egal cu KM plecare',
        path: ['test_drive_km_end'],
      });
    }
  });

type FormValues = z.infer<typeof formSchema>;

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const TestDriveFormPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEditMode = !!id;

  const { data: testDriveData, isLoading: isLoadingTestDrive } = useTestDriveById(id || '');
  const { customers } = useCustomers();
  const { cars } = useCars();
  const { members: teamMembers } = useTeamMembers();
  const { profile } = useAuth();
  const createTestDrive = useCreateTestDrive();
  const updateTestDrive = useUpdateTestDrive();
  const { data: allTestDrives = [] } = useAllTestDrives();

  // Notes & Feedback hooks (only active in edit mode)
  const {
    notes: existingNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useTestDriveNotes(isEditMode ? id! : null, 'note');
  const {
    notes: existingFeedback,
    isLoading: feedbackLoading,
    addNote: addFeedback,
    updateNote: updateFeedbackNote,
    deleteNote: deleteFeedback,
  } = useTestDriveNotes(isEditMode ? id! : null, 'feedback');

  const [customerSearch, setCustomerSearch] = useState('');
  const [customerOpen, setCustomerOpen] = useState(false);
  const [carSearch, setCarSearch] = useState('');
  const [carOpen, setCarOpen] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');
  const [agentOpen, setAgentOpen] = useState(false);
  const [newNoteText, setNewNoteText] = useState('');
  const [newFeedbackText, setNewFeedbackText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [editingFeedbackId, setEditingFeedbackId] = useState<string | null>(null);
  const [editingFeedbackContent, setEditingFeedbackContent] = useState('');

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      customer_id: searchParams.get('customerId') || '',
      car_id: searchParams.get('carId') || '',
      test_drive_date: '',
      test_drive_route: '',
      test_drive_duration: undefined,
      test_drive_km_start: undefined,
      test_drive_km_end: undefined,
      assigned_agent_id: profile?.id || '',
      status: 'scheduled',
      test_drive_interested: false,
      notes: '',
      customer_feedback: '',
    },
  });

  // Pre-populate form in edit mode
  useEffect(() => {
    if (isEditMode && testDriveData) {
      form.reset({
        customer_id: testDriveData.customer_id || '',
        car_id: testDriveData.car_id || '',
        test_drive_date: testDriveData.test_drive_date
          ? new Date(testDriveData.test_drive_date).toISOString().slice(0, 16)
          : '',
        test_drive_route: testDriveData.test_drive_route || '',
        test_drive_duration: testDriveData.test_drive_duration || undefined,
        test_drive_km_start: testDriveData.test_drive_km_start ?? undefined,
        test_drive_km_end: testDriveData.test_drive_km_end ?? undefined,
        assigned_agent_id: testDriveData.assigned_agent_id || '',
        status: testDriveData.status || 'scheduled',
        test_drive_interested: testDriveData.test_drive_interested === true,
        notes: testDriveData.notes || '',
        customer_feedback: testDriveData.customer_feedback || '',
      });
    }
  }, [isEditMode, testDriveData, form]);

  const getCustomerLabel = (customer: (typeof customers)[0]) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || customer.email;
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email;
  };

  const getCarLabel = (car: (typeof cars)[0]) =>
    `${car.make} ${car.model} (${car.year}) - ${car.stock_number}`;

  const getAgentLabel = (m: (typeof teamMembers)[0]) =>
    m.full_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.email;

  const checkOverlap = (carId: string, dateStr: string, duration: number): boolean => {
    if (!carId || !dateStr || !duration) return false;
    const newStart = new Date(dateStr).getTime();
    if (Number.isNaN(newStart)) return false;
    const newEnd = addMinutes(new Date(dateStr), duration).getTime();

    return allTestDrives.some((td) => {
      if (isEditMode && td.id === id) return false; // skip self when editing
      if (td.car_id !== carId) return false;
      if (['cancelled', 'no_show'].includes(td.status || '')) return false;
      if (!td.test_drive_date || !td.test_drive_duration) return false;
      const existStart = new Date(td.test_drive_date).getTime();
      const existEnd = addMinutes(new Date(td.test_drive_date), td.test_drive_duration).getTime();
      return newStart < existEnd && newEnd > existStart;
    });
  };

  const hasActiveTestDrive = (carId: string): boolean => {
    return allTestDrives.some(
      (td) => td.car_id === carId && td.status === 'in_progress' && (!isEditMode || td.id !== id) // skip self when editing
    );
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

    if (isEditMode && id) {
      try {
        await updateTestDrive.mutateAsync({
          id,
          customer_id: values.customer_id || undefined,
          car_id: values.car_id || undefined,
          // notes omitted in edit mode — managed separately via useTestDriveNotes hook
          test_drive_date: values.test_drive_date || undefined,
          test_drive_route: values.test_drive_route || undefined,
          test_drive_duration: values.test_drive_duration || undefined,
          test_drive_km_start: values.test_drive_km_start || undefined,
          test_drive_km_end: values.test_drive_km_end || undefined,
          assigned_agent_id: values.assigned_agent_id || undefined,
          status: values.status || undefined,
          test_drive_interested: values.test_drive_interested || undefined,
        });
        navigate(`/test-drives/${id}`);
      } catch {
        // Error handled by mutation
      }
    } else {
      try {
        await createTestDrive.mutateAsync({
          customer_id: values.customer_id || undefined,
          car_id: values.car_id || undefined,
          notes: values.notes || undefined,
          customer_feedback: values.customer_feedback || undefined,
          test_drive_date: values.test_drive_date || undefined,
          test_drive_route: values.test_drive_route || undefined,
          test_drive_duration: values.test_drive_duration || undefined,
          test_drive_km_start: values.test_drive_km_start || undefined,
          test_drive_km_end: values.test_drive_km_end || undefined,
          assigned_agent_id: values.assigned_agent_id || undefined,
          status: values.status || undefined,
          test_drive_interested: values.test_drive_interested || undefined,
        });
        navigate('/test-drives');
      } catch {
        // Error handled by mutation
      }
    }
  };

  const isPending = createTestDrive.isPending || updateTestDrive.isPending;

  if (isEditMode && isLoadingTestDrive) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const availableCars = cars.filter(
    (c) =>
      c.status === 'available' ||
      c.status === 'reserved' ||
      (isEditMode && c.id === testDriveData?.car_id)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <Button
        variant="default"
        size="sm"
        onClick={() => navigate(isEditMode && id ? `/test-drives/${id}` : '/test-drives')}
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        {isEditMode ? 'Înapoi la test drive' : 'Înapoi la test drive-uri'}
      </Button>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold">
            {isEditMode ? 'Editează Test Drive' : 'Programează Test Drive'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEditMode
              ? 'Modifică datele test drive-ului'
              : 'Completează datele pentru noul test drive'}
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <div className="space-y-4">
              {/* Row 1: Client + Mașină */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Client combobox */}
                <FormField
                  control={form.control}
                  name="customer_id"
                  render={({ field }) => {
                    const selectedCustomer = customers.find((c) => c.id === field.value);
                    const filteredCustomers = customerSearch
                      ? customers.filter((c) =>
                          normalize(getCustomerLabel(c) || '').includes(normalize(customerSearch))
                        )
                      : customers;
                    return (
                      <FormItem className="flex flex-col">
                        <FormLabel>Client *</FormLabel>
                        <Popover open={customerOpen} onOpenChange={setCustomerOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                type="button"
                                variant="outline"
                                role="combobox"
                                aria-expanded={customerOpen}
                                className={cn(
                                  'w-full justify-between font-normal overflow-hidden',
                                  !field.value && 'text-muted-foreground'
                                )}
                              >
                                <span className="truncate">
                                  {selectedCustomer
                                    ? getCustomerLabel(selectedCustomer)
                                    : 'Selectează clientul'}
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
                                placeholder="Caută client..."
                                value={customerSearch}
                                onValueChange={setCustomerSearch}
                              />
                              <CommandList>
                                <CommandEmpty>Nu s-a găsit niciun client.</CommandEmpty>
                                <CommandGroup>
                                  {filteredCustomers.map((customer) => (
                                    <CommandItem
                                      key={customer.id}
                                      value={customer.id}
                                      onSelect={() => {
                                        field.onChange(customer.id);
                                        setCustomerOpen(false);
                                        setCustomerSearch('');
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          'mr-2 h-4 w-4',
                                          field.value === customer.id ? 'opacity-100' : 'opacity-0'
                                        )}
                                      />
                                      {getCustomerLabel(customer)}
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

                {/* Car combobox */}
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
                                type="button"
                                variant="outline"
                                role="combobox"
                                aria-expanded={carOpen}
                                className={cn(
                                  'w-full justify-between font-normal overflow-hidden',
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
              </div>

              {/* Row 2: Agent + Data/Ora */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                      <FormItem>
                        <FormLabel>Agent</FormLabel>
                        <Popover open={agentOpen} onOpenChange={setAgentOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                type="button"
                                variant="outline"
                                role="combobox"
                                aria-expanded={agentOpen}
                                className={cn(
                                  'w-full justify-between font-normal overflow-hidden',
                                  !field.value && 'text-muted-foreground'
                                )}
                              >
                                <span className="truncate">
                                  {selectedAgent
                                    ? getAgentLabel(selectedAgent)
                                    : 'Selectează agentul'}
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

                {/* Date & Time — restricted to 06:00 - 21:30 */}
                <FormField
                  control={form.control}
                  name="test_drive_date"
                  render={({ field }) => (
                    <FormItem>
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Route */}
                <FormField
                  control={form.control}
                  name="test_drive_route"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Traseu</FormLabel>
                      <FormControl>
                        <Input placeholder="ex: București - Otopeni" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Duration — capped so end time ≤ 22:00 */}
                <FormField
                  control={form.control}
                  name="test_drive_duration"
                  render={({ field }) => {
                    const tdDate = form.watch('test_drive_date');
                    const CLOSING_MINUTES = 22 * 60; // 22:00
                    let maxDuration = 120; // default max 2h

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

                    // Generate duration options in 5-min steps, up to maxDuration
                    const durationOptions = Array.from(
                      { length: Math.floor(maxDuration / 5) },
                      (_, i) => (i + 1) * 5
                    );

                    // If current value exceeds max, reset it (deferred to avoid setState during render)
                    if (field.value && field.value > maxDuration) {
                      setTimeout(() => field.onChange(maxDuration > 0 ? maxDuration : 0), 0);
                    }

                    return (
                      <FormItem>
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

              {/* Row 4: KM plecare + KM sosire */}
              <div className="grid grid-cols-2 gap-4">
                {/* Km at start */}
                <FormField
                  control={form.control}
                  name="test_drive_km_start"
                  render={({ field }) => {
                    const carId = form.watch('car_id');
                    const selectedCar = availableCars.find((c) => c.id === carId);
                    const carMileage = selectedCar?.mileage;
                    return (
                      <FormItem>
                        <FormLabel>Km la plecare</FormLabel>
                        <div className="flex gap-2">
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
                          {carMileage != null && carMileage > 0 && (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="shrink-0"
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

                {/* Km at end */}
                <FormField
                  control={form.control}
                  name="test_drive_km_end"
                  render={({ field }) => {
                    const kmStart = form.watch('test_drive_km_start');
                    return (
                      <FormItem>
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Status */}
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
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
                    <FormItem className="flex flex-col justify-end">
                      <div className="flex items-center gap-2 h-10">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <FormLabel className="!mt-0 cursor-pointer font-normal">
                          Clientul este interesat
                        </FormLabel>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Observații */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Observații
                </h3>
                {isEditMode ? (
                  <>
                    <Textarea
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      placeholder="Scrie o notă nouă..."
                      rows={3}
                    />
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        disabled={!newNoteText.trim() || addNote.isPending}
                        onClick={() => {
                          if (!newNoteText.trim()) return;
                          addNote.mutate(newNoteText.trim(), {
                            onSuccess: () => setNewNoteText(''),
                          });
                        }}
                      >
                        {addNote.isPending ? 'Se adaugă...' : 'Adaugă notă'}
                      </Button>
                    </div>
                    {notesLoading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-14 w-full" />
                        <Skeleton className="h-14 w-full" />
                      </div>
                    ) : (
                      existingNotes.length > 0 && (
                        <div className="space-y-2">
                          {existingNotes.map((note) => (
                            <FormNoteCard
                              key={note.id}
                              note={note}
                              isEditing={editingNoteId === note.id}
                              editContent={editingNoteContent}
                              onEditContentChange={setEditingNoteContent}
                              onStartEdit={() => {
                                setEditingNoteId(note.id);
                                setEditingNoteContent(note.content);
                              }}
                              onCancelEdit={() => setEditingNoteId(null)}
                              onSave={() => {
                                updateNote.mutate(
                                  { noteId: note.id, content: editingNoteContent.trim() },
                                  { onSuccess: () => setEditingNoteId(null) }
                                );
                              }}
                              onDelete={() => deleteNote.mutate(note.id)}
                              isSaving={updateNote.isPending}
                              isDeleting={deleteNote.isPending}
                            />
                          ))}
                        </div>
                      )
                    )}
                  </>
                ) : (
                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Textarea
                            placeholder="Observații adiționale..."
                            className="resize-none"
                            rows={3}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>

              {/* Feedback client */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Feedback client
                </h3>
                {isEditMode ? (
                  <>
                    <Textarea
                      value={newFeedbackText}
                      onChange={(e) => setNewFeedbackText(e.target.value)}
                      placeholder="Ce a spus clientul..."
                      rows={3}
                    />
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        disabled={!newFeedbackText.trim() || addFeedback.isPending}
                        onClick={() => {
                          if (!newFeedbackText.trim()) return;
                          addFeedback.mutate(newFeedbackText.trim(), {
                            onSuccess: () => setNewFeedbackText(''),
                          });
                        }}
                      >
                        {addFeedback.isPending ? 'Se adaugă...' : 'Adaugă feedback'}
                      </Button>
                    </div>
                    {feedbackLoading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-14 w-full" />
                        <Skeleton className="h-14 w-full" />
                      </div>
                    ) : (
                      existingFeedback.length > 0 && (
                        <div className="space-y-2">
                          {existingFeedback.map((note) => (
                            <FormNoteCard
                              key={note.id}
                              note={note}
                              isEditing={editingFeedbackId === note.id}
                              editContent={editingFeedbackContent}
                              onEditContentChange={setEditingFeedbackContent}
                              onStartEdit={() => {
                                setEditingFeedbackId(note.id);
                                setEditingFeedbackContent(note.content);
                              }}
                              onCancelEdit={() => setEditingFeedbackId(null)}
                              onSave={() => {
                                updateFeedbackNote.mutate(
                                  { noteId: note.id, content: editingFeedbackContent.trim() },
                                  { onSuccess: () => setEditingFeedbackId(null) }
                                );
                              }}
                              onDelete={() => deleteFeedback.mutate(note.id)}
                              isSaving={updateFeedbackNote.isPending}
                              isDeleting={deleteFeedback.isPending}
                            />
                          ))}
                        </div>
                      )
                    )}
                  </>
                ) : (
                  <FormField
                    control={form.control}
                    name="customer_feedback"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Textarea
                            placeholder="Ce a spus clientul despre mașină, experiență..."
                            className="resize-none"
                            rows={3}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-between pt-4 border-t">
              <div />
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(isEditMode && id ? `/test-drives/${id}` : '/test-drives')}
                >
                  Anulează
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  {isPending ? 'Se salvează...' : isEditMode ? 'Salvează' : 'Adaugă Test Drive'}
                </Button>
              </div>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
};

export default TestDriveFormPage;

function FormNoteCard({
  note,
  isEditing,
  editContent,
  onEditContentChange,
  onStartEdit,
  onCancelEdit,
  onSave,
  onDelete,
  isSaving,
  isDeleting,
}: {
  note: TestDriveNote;
  isEditing: boolean;
  editContent: string;
  onEditContentChange: (v: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onDelete: () => void;
  isSaving: boolean;
  isDeleting: boolean;
}) {
  const { profile } = useAuth();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const createdTs = note.created_at ? new Date(note.created_at).getTime() : 0;
  const updatedTs = note.updated_at ? new Date(note.updated_at).getTime() : 0;
  const wasEdited = updatedTs > createdTs;

  return (
    <div className="rounded-md border bg-background p-3 space-y-2 overflow-hidden">
      {isEditing ? (
        <div className="space-y-2">
          <Textarea
            value={editContent}
            onChange={(e) => onEditContentChange(e.target.value)}
            rows={3}
          />
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="ghost" size="sm" className="h-7" onClick={onCancelEdit}>
              <X className="h-3 w-3 mr-1" /> Anulează
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7"
              disabled={!editContent.trim() || isSaving}
              onClick={onSave}
            >
              <Check className="h-3 w-3 mr-1" /> {isSaving ? 'Se salvează...' : 'Salvează'}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
      )}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {note.author?.full_name || 'Necunoscut'} &middot;{' '}
          {safeFormatDate(note.created_at, 'dd MMM yyyy, HH:mm')}
          {wasEdited && ' (editat)'}
        </span>
        {note.created_by === profile?.id && !isEditing && (
          <div className="flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2"
              onClick={onStartEdit}
            >
              <Pencil className="h-3 w-3 mr-1" /> Editează
            </Button>
            {confirmDelete ? (
              <div className="flex items-center gap-1">
                <span className="text-destructive text-xs">Sigur?</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-destructive hover:text-destructive"
                  onClick={onDelete}
                  disabled={isDeleting}
                >
                  <Check className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5"
                  onClick={() => setConfirmDelete(false)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-destructive hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3 w-3 mr-1" /> Șterge
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
