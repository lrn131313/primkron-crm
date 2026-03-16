import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { useCars } from '@/hooks/useCars';
import { useCustomers } from '@/hooks/useCustomers';
import {
  normalizeTaskStatus,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  useTasks,
} from '@/hooks/useTasks';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

const taskFormSchema = z.object({
  title: z.string().min(1, 'Titlul este obligatoriu'),
  description: z.string().optional(),
  status: z.string().default('pending'),
  priority: z.string().default('medium'),
  task_type: z.string().default('other'),
  due_date: z.date().optional().nullable(),
  assigned_to: z.array(z.string()).min(1, 'Selectează cel puțin un agent'),
  related_customer_id: z.string().optional().nullable(),
  related_car_id: z.string().optional().nullable(),
  recurrence_type: z.string().default('none'),
  recurrence_interval: z.number().min(1).default(1),
  recurrence_end_date: z.date().optional().nullable(),
});

type TaskFormValues = z.infer<typeof taskFormSchema>;

const _normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const TaskFormPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEditMode = !!id;

  const { profile } = useAuth();
  const { members } = useTeamMembers();
  const { customers = [] } = useCustomers();
  const { cars = [] } = useCars({});
  const { tasks, addTask, updateTask } = useTasks({});

  const [customerOpen, setCustomerOpen] = useState(false);
  const [carOpen, setCarOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const existingTask = isEditMode ? tasks.find((t) => t.id === id) : null;

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      title: '',
      description: '',
      status: 'pending',
      priority: 'medium',
      task_type: 'other',
      due_date: null,
      assigned_to: profile?.id ? [profile.id] : [],
      related_customer_id: searchParams.get('customer') || null,
      related_car_id: null,
      recurrence_type: 'none',
      recurrence_interval: 1,
      recurrence_end_date: null,
    },
  });

  // Populate form when editing or from template params
  useEffect(() => {
    if (existingTask) {
      form.reset({
        title: existingTask.title,
        description: existingTask.description || '',
        status: normalizeTaskStatus(existingTask.status),
        priority: existingTask.priority || 'medium',
        task_type: existingTask.task_type || 'other',
        due_date: existingTask.due_date ? new Date(existingTask.due_date) : null,
        assigned_to: [existingTask.assigned_to],
        related_customer_id: existingTask.related_customer_id || null,
        related_car_id: existingTask.related_car_id || null,
        recurrence_type: existingTask.recurrence_type || 'none',
        recurrence_interval: existingTask.recurrence_interval || 1,
        recurrence_end_date: existingTask.recurrence_end_date
          ? new Date(existingTask.recurrence_end_date)
          : null,
      });
    } else if (searchParams.get('tpl_title')) {
      form.reset({
        title: searchParams.get('tpl_title') || '',
        description: searchParams.get('tpl_desc') || '',
        status: 'pending',
        priority: searchParams.get('tpl_priority') || 'medium',
        task_type: searchParams.get('tpl_type') || 'other',
        due_date: null,
        assigned_to: profile?.id ? [profile.id] : [],
        related_customer_id: null,
        related_car_id: null,
        recurrence_type: searchParams.get('tpl_rec') || 'none',
        recurrence_interval: Number(searchParams.get('tpl_interval')) || 1,
        recurrence_end_date: null,
      });
    }
  }, [existingTask, form, profile?.id, searchParams]);

  const getCustomerDisplayName = (customer: (typeof customers)[0]) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || 'Fără nume';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Fără nume';
  };

  const availableCars = cars.filter(
    (car) => car.status === 'available' || car.id === existingTask?.related_car_id
  );

  const handleSubmit = async (data: TaskFormValues) => {
    setIsSubmitting(true);
    try {
      const assignees: string[] = data.assigned_to;
      const baseTaskData = {
        title: data.title,
        description: data.description,
        status: data.status,
        priority: data.priority,
        task_type: data.task_type,
        due_date: data.due_date ? data.due_date.toISOString() : null,
        related_customer_id: data.related_customer_id || null,
        related_car_id: data.related_car_id || null,
        recurrence_type: data.recurrence_type || 'none',
        recurrence_interval: data.recurrence_interval || 1,
        recurrence_end_date: data.recurrence_end_date
          ? data.recurrence_end_date.toISOString()
          : null,
      };

      if (isEditMode && existingTask) {
        await updateTask.mutateAsync({
          id: existingTask.id,
          ...baseTaskData,
          assigned_to: assignees[0],
        });
        toast.success('Task actualizat');
      } else {
        let created = 0;
        for (const assignee of assignees) {
          try {
            await addTask.mutateAsync({ ...baseTaskData, assigned_to: assignee });
            created++;
          } catch (error) {
  console.error("Caught error:", error);
            // Individual error already toasted by hook
          }
        }
        if (created > 0 && created < assignees.length) {
          toast.warning(`${created} din ${assignees.length} task-uri create. Unele au eșuat.`);
        } else if (created === assignees.length) {
          toast.success(created > 1 ? `${created} task-uri create` : 'Task creat');
        }
      }
      navigate(isEditMode ? `/tasks/${id}` : '/tasks');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <Button
        variant="default"
        size="sm"
        onClick={() => navigate(isEditMode ? `/tasks/${id}` : '/tasks')}
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        Înapoi la task-uri
      </Button>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold">{isEditMode ? 'Editează Task' : 'Adaugă Task Nou'}</h1>
          <p className="text-sm text-muted-foreground">
            {isEditMode
              ? 'Modifică detaliile task-ului'
              : 'Completează informațiile pentru noul task'}
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
            {/* Title */}
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Titlu *</FormLabel>
                  <FormControl>
                    <Input placeholder="Ex: Sună clientul pentru follow-up" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Description */}
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descriere</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Detalii suplimentare..."
                      className="resize-none"
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              {/* Status */}
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {TASK_STATUSES.map((status) => (
                          <SelectItem key={status.value} value={status.value}>
                            {status.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Priority */}
              <FormField
                control={form.control}
                name="priority"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prioritate</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {TASK_PRIORITIES.map((priority) => (
                          <SelectItem key={priority.value} value={priority.value}>
                            {priority.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Tip Task */}
            <FormField
              control={form.control}
              name="task_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tip Task</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {TASK_TYPES.map((type) => (
                        <SelectItem key={type.value} value={type.value}>
                          {type.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Data și Ora + Agent */}
            <div className="grid grid-cols-2 gap-4 items-end">
              {/* Due Date & Time */}
              <FormField
                control={form.control}
                name="due_date"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Data și Ora</FormLabel>
                    <FormControl>
                      <DateTimePicker
                        value={field.value || undefined}
                        onChange={(date) => field.onChange(date || null)}
                        placeholder="Selectează data și ora"
                        minHour={6}
                        maxHour={22}
                        maxMinute={0}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Agent (assigned_to) - Multi-select */}
              <FormField
                control={form.control}
                name="assigned_to"
                render={({ field }) => {
                  const getSelectedText = () => {
                    if (field.value.length === 0) return 'Selectează agent';
                    if (field.value.length === 1) {
                      const member = members.find((m) => m.id === field.value[0]);
                      return member?.full_name || '1 agent';
                    }
                    const names = field.value
                      .slice(0, 2)
                      .map((id) => members.find((m) => m.id === id)?.full_name.split(' ')[0]);
                    const remaining = field.value.length - 2;
                    return `${names.join(', ')}${remaining > 0 ? ` +${remaining}` : ''}`;
                  };

                  return (
                    <FormItem>
                      <FormLabel>Agent *</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              role="combobox"
                              className={cn(
                                'w-full justify-between font-normal',
                                field.value.length === 0 && 'text-muted-foreground'
                              )}
                            >
                              <span className="truncate">{getSelectedText()}</span>
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent
                          className="w-[--radix-popover-trigger-width] p-0"
                          align="start"
                        >
                          <ScrollArea className="max-h-[200px]">
                            <div className="p-1">
                              {members.map((member) => {
                                const isSelected = field.value.includes(member.id);
                                return (
                                  <div
                                    key={member.id}
                                    className={cn(
                                      'flex items-center gap-3 px-2 py-1.5 rounded-sm cursor-pointer transition-colors hover:bg-accent'
                                    )}
                                    onClick={() => {
                                      if (isSelected) {
                                        field.onChange(
                                          field.value.filter((id: string) => id !== member.id)
                                        );
                                      } else {
                                        field.onChange([...field.value, member.id]);
                                      }
                                    }}
                                  >
                                    <Checkbox
                                      checked={isSelected}
                                      className="pointer-events-none"
                                    />
                                    <Avatar className="h-6 w-6">
                                      <AvatarImage src={member.avatar_url || undefined} />
                                      <AvatarFallback className="text-xs">
                                        {member.full_name.charAt(0)}
                                      </AvatarFallback>
                                    </Avatar>
                                    <span className="text-sm">{member.full_name}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </ScrollArea>
                        </PopoverContent>
                      </Popover>
                      {field.value.length > 1 && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Se vor crea {field.value.length} task-uri separate, câte unul pentru
                          fiecare agent selectat.
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
            </div>

            <Separator />

            <p className="text-sm text-muted-foreground">Legături (opțional)</p>

            <div className="grid grid-cols-2 gap-4">
              {/* Related Customer - Combobox */}
              <FormField
                control={form.control}
                name="related_customer_id"
                render={({ field }) => {
                  const selectedCustomer = field.value
                    ? customers.find((c) => c.id === field.value)
                    : null;
                  return (
                    <FormItem>
                      <FormLabel>Client</FormLabel>
                      <Popover open={customerOpen} onOpenChange={setCustomerOpen}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={customerOpen}
                              className={cn(
                                'w-full justify-between font-normal',
                                !field.value && 'text-muted-foreground'
                              )}
                            >
                              {selectedCustomer
                                ? getCustomerDisplayName(selectedCustomer)
                                : 'Selectează client'}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent
                          className="w-[--radix-popover-trigger-width] p-0"
                          align="start"
                        >
                          <Command>
                            <CommandInput placeholder="Caută client..." />
                            <CommandList>
                              <CommandEmpty>Niciun client găsit.</CommandEmpty>
                              <CommandGroup>
                                <CommandItem
                                  value="__none__"
                                  onSelect={() => {
                                    field.onChange(null);
                                    setCustomerOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      'mr-2 h-4 w-4',
                                      !field.value ? 'opacity-100' : 'opacity-0'
                                    )}
                                  />
                                  Niciunul
                                </CommandItem>
                                {customers.map((c) => {
                                  const name = getCustomerDisplayName(c);
                                  return (
                                    <CommandItem
                                      key={c.id}
                                      value={name}
                                      onSelect={() => {
                                        field.onChange(c.id);
                                        setCustomerOpen(false);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          'mr-2 h-4 w-4',
                                          field.value === c.id ? 'opacity-100' : 'opacity-0'
                                        )}
                                      />
                                      {name}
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

              {/* Related Car - Combobox */}
              <FormField
                control={form.control}
                name="related_car_id"
                render={({ field }) => {
                  const selectedCar = field.value
                    ? availableCars.find((c) => c.id === field.value)
                    : null;
                  return (
                    <FormItem>
                      <FormLabel>Mașină</FormLabel>
                      <Popover open={carOpen} onOpenChange={setCarOpen}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={carOpen}
                              className={cn(
                                'w-full justify-between font-normal',
                                !field.value && 'text-muted-foreground'
                              )}
                            >
                              {selectedCar
                                ? `${selectedCar.make} ${selectedCar.model} ${selectedCar.year ? `(${selectedCar.year})` : ''}`
                                : 'Selectează mașină'}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent
                          className="w-[--radix-popover-trigger-width] p-0"
                          align="start"
                        >
                          <Command>
                            <CommandInput placeholder="Caută mașină..." />
                            <CommandList>
                              <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                              <CommandGroup>
                                <CommandItem
                                  value="__none__"
                                  onSelect={() => {
                                    field.onChange(null);
                                    setCarOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      'mr-2 h-4 w-4',
                                      !field.value ? 'opacity-100' : 'opacity-0'
                                    )}
                                  />
                                  Niciuna
                                </CommandItem>
                                {availableCars.map((c) => {
                                  const label =
                                    `${c.make} ${c.model} ${c.year ? `(${c.year})` : ''} ${c.stock_number ? `#${c.stock_number}` : ''}`.trim();
                                  return (
                                    <CommandItem
                                      key={c.id}
                                      value={label}
                                      onSelect={() => {
                                        field.onChange(c.id);
                                        setCarOpen(false);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          'mr-2 h-4 w-4',
                                          field.value === c.id ? 'opacity-100' : 'opacity-0'
                                        )}
                                      />
                                      {label}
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
            </div>

            {/* Actions */}
            <div className="flex justify-between pt-4 border-t">
              <div />
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(isEditMode ? `/tasks/${id}` : '/tasks')}
                >
                  Anulează
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {isEditMode ? 'Salvează' : 'Adaugă Task'}
                </Button>
              </div>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
};

export default TaskFormPage;
