import { zodResolver } from '@hookform/resolvers/zod';
import { Check, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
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
  type TaskWithRelations,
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
  assigned_to: z.array(z.string()).min(1, 'Selectează cel puțin o persoană'),
  related_customer_id: z.string().optional().nullable(),
  related_car_id: z.string().optional().nullable(),
  recurrence_type: z.string().default('none'),
  recurrence_interval: z.number().min(1).default(1),
  recurrence_end_date: z.date().optional().nullable(),
});

type TaskFormValues = z.infer<typeof taskFormSchema>;

interface TaskFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: TaskWithRelations | null;
  templateData?: {
    title: string;
    description?: string;
    task_type?: string;
    priority?: string;
    recurrence_type?: string;
    recurrence_interval?: number;
  } | null;
  onSubmit: (data: TaskFormValues) => void;
  isSubmitting?: boolean;
  fixedCustomerId?: string | null;
  fixedCarId?: string | null;
}

export function TaskFormDialog({
  open,
  onOpenChange,
  task,
  templateData,
  onSubmit,
  isSubmitting,
  fixedCustomerId,
  fixedCarId,
}: TaskFormDialogProps) {
  const { profile } = useAuth();
  const { members } = useTeamMembers();
  const { customers } = useCustomers({});
  const { cars } = useCars({});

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
      related_customer_id: null,
      related_car_id: null,
      recurrence_type: 'none',
      recurrence_interval: 1,
      recurrence_end_date: null,
    },
  });

  // Only reset form when dialog opens/closes or task changes - not on profile refetch
  useEffect(() => {
    if (!open) return;

    if (task) {
      form.reset({
        title: task.title,
        description: task.description || '',
        status: normalizeTaskStatus(task.status),
        priority: task.priority || 'medium',
        task_type: task.task_type || 'other',
        due_date: task.due_date ? new Date(task.due_date) : null,
        assigned_to: [task.assigned_to],
        related_customer_id: task.related_customer_id || null,
        related_car_id: task.related_car_id || null,
        recurrence_type: task.recurrence_type || 'none',
        recurrence_interval: task.recurrence_interval || 1,
        recurrence_end_date: task.recurrence_end_date ? new Date(task.recurrence_end_date) : null,
      });
    } else if (templateData) {
      form.reset({
        title: templateData.title || '',
        description: templateData.description || '',
        status: 'pending',
        priority: templateData.priority || 'medium',
        task_type: templateData.task_type || 'other',
        due_date: null,
        assigned_to: profile?.id ? [profile.id] : [],
        related_customer_id: fixedCustomerId || null,
        related_car_id: fixedCarId || null,
        recurrence_type: templateData.recurrence_type || 'none',
        recurrence_interval: templateData.recurrence_interval || 1,
        recurrence_end_date: null,
      });
    } else {
      form.reset({
        title: '',
        description: '',
        status: 'pending',
        priority: 'medium',
        task_type: 'other',
        due_date: null,
        assigned_to: profile?.id ? [profile.id] : [],
        related_customer_id: fixedCustomerId || null,
        related_car_id: fixedCarId || null,
        recurrence_type: 'none',
        recurrence_interval: 1,
        recurrence_end_date: null,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only reset form when dialog opens/closes or task changes, not on profile change
  }, [open, task?.id, templateData, fixedCustomerId, form.reset, profile.id, task, fixedCarId]);

  const handleSubmit = (data: TaskFormValues) => {
    onSubmit(data);
  };

  const getCustomerDisplayName = (customer: (typeof customers)[0]) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || 'Fără nume';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Fără nume';
  };

  const availableCars = cars.filter(
    (car) => car.status === 'available' || car.id === task?.related_car_id || car.id === fixedCarId
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{task ? 'Editează Task' : 'Adaugă Task Nou'}</DialogTitle>
          <DialogDescription className="sr-only">Formular task</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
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

              {/* Assigned To - Multi-select Dropdown */}
              <FormField
                control={form.control}
                name="assigned_to"
                render={({ field }) => {
                  const getSelectedText = () => {
                    if (field.value.length === 0) return 'Selectează persoane';
                    if (field.value.length === 1) {
                      const member = members.find((m) => m.id === field.value[0]);
                      return member?.full_name || '1 persoană';
                    }
                    const names = field.value
                      .slice(0, 2)
                      .map((id) => members.find((m) => m.id === id)?.full_name.split(' ')[0]);
                    const remaining = field.value.length - 2;
                    return `${names.join(', ')}${remaining > 0 ? ` +${remaining}` : ''}`;
                  };

                  return (
                    <FormItem>
                      <FormLabel>Asignat la *</FormLabel>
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
                              <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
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

            <Separator className="my-4" />

            <p className="text-sm text-muted-foreground">Legături (opțional)</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Related Customer */}
              <FormField
                control={form.control}
                name="related_customer_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Client</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            type="button"
                            variant="outline"
                            role="combobox"
                            disabled={!!fixedCustomerId}
                            className={cn(
                              'w-full justify-between font-normal h-10',
                              !field.value && 'text-muted-foreground'
                            )}
                          >
                            <span className="truncate">
                              {field.value
                                ? getCustomerDisplayName(
                                    customers.find((c) => c.id === field.value)!
                                  )
                                : 'Niciunul'}
                            </span>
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
                              <CommandItem value="niciunul" onSelect={() => field.onChange(null)}>
                                <Check
                                  className={cn(
                                    'mr-2 h-4 w-4',
                                    !field.value ? 'opacity-100' : 'opacity-0'
                                  )}
                                />
                                Niciunul
                              </CommandItem>
                              {customers.map((customer) => (
                                <CommandItem
                                  key={customer.id}
                                  value={getCustomerDisplayName(customer)}
                                  onSelect={() => field.onChange(customer.id)}
                                >
                                  <Check
                                    className={cn(
                                      'mr-2 h-4 w-4',
                                      field.value === customer.id ? 'opacity-100' : 'opacity-0'
                                    )}
                                  />
                                  {getCustomerDisplayName(customer)}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Related Car */}
              <FormField
                control={form.control}
                name="related_car_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Mașină</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            type="button"
                            variant="outline"
                            role="combobox"
                            disabled={!!fixedCarId}
                            className={cn(
                              'w-full justify-between font-normal h-10',
                              !field.value && 'text-muted-foreground'
                            )}
                          >
                            <span className="truncate">
                              {field.value
                                ? (() => {
                                    const car = availableCars.find((c) => c.id === field.value);
                                    return car
                                      ? `${car.make} ${car.model} - ${car.stock_number}`
                                      : 'Niciuna';
                                  })()
                                : 'Niciuna'}
                            </span>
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
                              <CommandItem value="niciuna" onSelect={() => field.onChange(null)}>
                                <Check
                                  className={cn(
                                    'mr-2 h-4 w-4',
                                    !field.value ? 'opacity-100' : 'opacity-0'
                                  )}
                                />
                                Niciuna
                              </CommandItem>
                              {availableCars.map((car) => {
                                const carLabel = `${car.make} ${car.model} - ${car.stock_number}`;
                                return (
                                  <CommandItem
                                    key={car.id}
                                    value={carLabel}
                                    onSelect={() => field.onChange(car.id)}
                                  >
                                    <Check
                                      className={cn(
                                        'mr-2 h-4 w-4',
                                        field.value === car.id ? 'opacity-100' : 'opacity-0'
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
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <DialogFooter className="pt-4 border-t">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Anulează
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Se salvează...' : task ? 'Salvează' : 'Adaugă Task'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
