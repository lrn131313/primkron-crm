import { zodResolver } from '@hookform/resolvers/zod';
import { Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAllTestDrives, useCreateTestDrive } from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { useCustomers } from '@/hooks/useCustomers';
import { cn } from '@/lib/utils';
import {
  type TestDriveFormValues,
  TestDriveFormFields,
  testDriveFormSchema,
  normalize,
  checkOverlap,
  hasActiveTestDrive,
} from './TestDriveFormFields';

// Extended schema that includes customer_id for when no customerId prop is given
const dialogFormSchema = testDriveFormSchema.extend({
  customer_id: z.string().optional(),
});

type DialogFormValues = z.infer<typeof dialogFormSchema>;

interface TestDriveAddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-selected customer (from customer detail page). When omitted, a customer selector is shown. */
  customerId?: string;
  /** Pre-selected car (from car detail page). When provided, the car field is hidden. */
  carId?: string;
}

export function TestDriveAddDialog({
  open,
  onOpenChange,
  customerId,
  carId,
}: TestDriveAddDialogProps) {
  const createTestDrive = useCreateTestDrive();
  const { profile } = useAuth();
  const { data: allTestDrives = [] } = useAllTestDrives();

  // Customer selector state (only used when customerId is not provided)
  const needsCustomerField = !customerId;
  const { customers } = useCustomers();
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');

  // Build a schema that requires customer_id when no customerId prop
  const resolvedSchema = needsCustomerField
    ? dialogFormSchema.refine((data) => !!data.customer_id, {
        message: 'Selectează un client',
        path: ['customer_id'],
      })
    : dialogFormSchema;

  const form = useForm<DialogFormValues>({
    resolver: zodResolver(resolvedSchema),
    defaultValues: {
      customer_id: '',
      car_id: carId || '',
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
        customer_id: '',
        car_id: carId || '',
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
      setCustomerSearch('');
    }
  }, [open, form, profile?.id, carId]);

  const getCustomerLabel = (customer: (typeof customers)[0]) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || customer.email;
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email;
  };

  const onSubmit = async (values: DialogFormValues) => {
    const resolvedCarId = carId || values.car_id;
    const resolvedCustomerId = customerId || values.customer_id;

    if (resolvedCarId && hasActiveTestDrive(allTestDrives, resolvedCarId)) {
      toast.error('Mașină indisponibilă', {
        description: 'Această mașină este deja într-un test drive activ. Finalizează-l mai întâi.',
      });
      return;
    }

    if (resolvedCarId && values.test_drive_date && values.test_drive_duration) {
      if (
        checkOverlap(
          allTestDrives,
          resolvedCarId,
          values.test_drive_date,
          values.test_drive_duration
        )
      ) {
        toast.error('Suprapunere de program', {
          description: 'Această mașină are deja un test drive programat în intervalul selectat.',
        });
        return;
      }
    }

    try {
      await createTestDrive.mutateAsync({
        customer_id: resolvedCustomerId,
        car_id: resolvedCarId || undefined,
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Programează Test Drive</DialogTitle>
          <DialogDescription className="sr-only">Formular programare test drive</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <TestDriveFormFields
              form={form}
              allTestDrives={allTestDrives}
              fixedCarId={carId}
              customerSlot={
                needsCustomerField ? (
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
                                            field.value === customer.id
                                              ? 'opacity-100'
                                              : 'opacity-0'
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
                ) : undefined
              }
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
