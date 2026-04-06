import { zodResolver } from '@hookform/resolvers/zod';
import { addMinutes, format } from 'date-fns';
import { Check, ChevronsUpDown, Clock, Loader2, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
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
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
import { useCars } from '@/hooks/useCars';
import {
  type Contract,
  type ContractType,
  type CreateContractInput,
  getContractTypeInfo,
  useCreateContract,
  useUpdateContract,
} from '@/hooks/useContracts';
import { useCustomers } from '@/hooks/useCustomers';
import { useServerPdfPreview } from '@/hooks/useServerPdf';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';
import { DocumentTypeSelector } from './DocumentTypeSelector';

interface ContractFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contract?: Contract | null;
  mode?: 'create' | 'edit';
  defaultDocumentType?: ContractType;
  defaultCustomerId?: string;
  defaultCarId?: string;
  defaultSalePrice?: number;
}

const formSchema = z.object({
  document_type: z.string().min(1, 'Selectează tipul documentului'),
  customer_id: z.string().optional(),
  car_id: z.string().optional(),
  signed_date: z.string().optional(),
  sale_price: z.coerce.number().min(0).optional(),
  down_payment: z.coerce.number().min(0).optional(),
  discount: z.coerce.number().min(0).optional(),
  payment_method: z.string().optional(),
  notes: z.string().optional(),
  test_drive_date: z.string().optional(),
  test_drive_route: z.string().optional(),
  test_drive_duration: z.coerce.number().min(0).optional(),
  test_drive_km_start: z.coerce.number().min(0).optional(),
  assigned_agent_id: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export const ContractFormDialog = ({
  open,
  onOpenChange,
  contract,
  mode = 'create',
  defaultDocumentType,
  defaultCustomerId,
  defaultCarId,
  defaultSalePrice,
}: ContractFormDialogProps) => {
  const isEditMode = mode === 'edit' && contract;
  // Skip step 1 if defaultDocumentType is provided
  const [step, setStep] = useState(isEditMode || defaultDocumentType ? 2 : 1);
  const { customers } = useCustomers();
  const { cars } = useCars();
  const { members: teamMembers } = useTeamMembers();
  const createContract = useCreateContract();
  const updateContract = useUpdateContract();
  const pdfPreview = useServerPdfPreview();
  const previewAfterCreate = useRef(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerOpen, setCustomerOpen] = useState(false);
  const [carSearch, setCarSearch] = useState('');
  const [carOpen, setCarOpen] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');
  const [agentOpen, setAgentOpen] = useState(false);

  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const PDF_SUPPORTED_TYPES = ['cvcs', 'cvc_cadru', 'oferta', 'pvr'];

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      document_type: '',
      customer_id: '',
      car_id: '',
      signed_date: '',
      sale_price: 0,
      down_payment: 0,
      discount: 0,
      payment_method: '',
      notes: '',
      test_drive_date: '',
      test_drive_route: '',
      test_drive_duration: undefined,
      test_drive_km_start: undefined,
      assigned_agent_id: '',
    },
  });

  const selectedType = form.watch('document_type') as ContractType | '';
  const typeInfo = selectedType ? getContractTypeInfo(selectedType as ContractType) : null;

  // Reset form when dialog opens/closes
  useEffect(() => {
    if (!open) {
      setStep(isEditMode || defaultDocumentType ? 2 : 1);
      form.reset({
        document_type: defaultDocumentType || '',
        customer_id: defaultCustomerId || '',
        car_id: defaultCarId || '',
        signed_date: '',
        sale_price: 0,
        down_payment: 0,
        discount: 0,
        payment_method: '',
        notes: '',
        test_drive_date: '',
        test_drive_route: '',
      });
    }
  }, [open, form, isEditMode, defaultDocumentType, defaultCustomerId, defaultCarId]);

  // Set defaults when dialog opens in create mode with defaults
  useEffect(() => {
    if (open && !isEditMode) {
      if (defaultDocumentType) {
        form.setValue('document_type', defaultDocumentType);
      }
      if (defaultCustomerId) {
        form.setValue('customer_id', defaultCustomerId);
      }
      if (defaultCarId) {
        form.setValue('car_id', defaultCarId);
      }
      if (defaultSalePrice) {
        form.setValue('sale_price', defaultSalePrice);
      }
    }
  }, [
    open,
    isEditMode,
    defaultDocumentType,
    defaultCustomerId,
    defaultCarId,
    defaultSalePrice,
    form,
  ]);

  // Pre-populate form with contract data in edit mode
  useEffect(() => {
    if (open && isEditMode && contract) {
      setStep(2); // Skip type selection in edit mode
      form.reset({
        document_type: contract.document_type,
        customer_id: contract.customer_id || '',
        car_id: contract.car_id || '',
        signed_date: contract.signed_date
          ? new Date(contract.signed_date).toISOString().slice(0, 16)
          : '',
        sale_price: contract.sale_price || 0,
        down_payment: contract.down_payment || 0,
        discount: ((contract.contract_data as Record<string, unknown>)?.discount as number) || 0,
        payment_method: contract.payment_method || '',
        notes: contract.notes || '',
        test_drive_date: contract.test_drive_date
          ? new Date(contract.test_drive_date).toISOString().slice(0, 16)
          : '',
        test_drive_route: contract.test_drive_route || '',
        test_drive_duration:
          ((contract as Record<string, unknown>).test_drive_duration as number) ?? undefined,
        test_drive_km_start:
          ((contract as Record<string, unknown>).test_drive_km_start as number) ?? undefined,
        assigned_agent_id:
          ((contract as Record<string, unknown>).assigned_agent_id as string) || '',
      });
    }
  }, [open, isEditMode, contract, form]);

  const handleTypeSelect = (type: ContractType) => {
    form.setValue('document_type', type);
  };

  const handleNextStep = () => {
    if (step === 1 && !selectedType) {
      form.setError('document_type', { message: 'Selectează tipul documentului' });
      return;
    }

    // Validare la Step 2
    if (step === 2 && typeInfo) {
      const values = form.getValues();
      if (typeInfo.requiresCustomer && !values.customer_id) {
        form.setError('customer_id', { message: 'Selectează un client' });
        return;
      }
      if (typeInfo.requiresCar && !values.car_id) {
        form.setError('car_id', { message: 'Selectează o mașină' });
        return;
      }
    }

    setStep(step + 1);
  };

  // Previne submit-ul implicit când nu suntem la ultimul step
  const handleFormKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && step < totalSteps) {
      e.preventDefault();
    }
  };

  const handlePrevStep = () => {
    // In edit mode, don't go back to step 1
    if (isEditMode && step === 2) {
      onOpenChange(false);
      return;
    }
    setStep(step - 1);
  };

  const onSubmit = async (values: FormValues) => {
    const shouldPreview = previewAfterCreate.current;
    previewAfterCreate.current = false;

    if (isEditMode && contract) {
      // Update existing contract
      try {
        await updateContract.mutateAsync({
          id: contract.id,
          customer_id: values.customer_id || undefined,
          car_id: values.car_id || undefined,
          signed_date: values.signed_date || undefined,
          sale_price: values.sale_price,
          down_payment: values.down_payment,
          payment_method: values.payment_method || undefined,
          notes: values.notes || undefined,
          test_drive_date: values.test_drive_date || undefined,
          test_drive_route: values.test_drive_route || undefined,
          test_drive_duration: values.test_drive_duration || undefined,
          test_drive_km_start: values.test_drive_km_start || undefined,
          assigned_agent_id: values.assigned_agent_id || undefined,
          contract_data: {
            ...((contract?.contract_data as Record<string, unknown>) || {}),
            discount: values.discount || 0,
          },
        });
        if (shouldPreview && PDF_SUPPORTED_TYPES.includes(values.document_type)) {
          pdfPreview.mutate({ entityType: 'contract', entityId: contract.id, documentType: values.document_type });
        }
        onOpenChange(false);
      } catch {
        // Error handled by mutation
      }
    } else {
      // Create new contract
      const input: CreateContractInput = {
        document_type: values.document_type as ContractType,
        customer_id: values.customer_id || undefined,
        car_id: values.car_id || undefined,
        signed_date: values.signed_date || undefined,
        sale_price: values.sale_price,
        down_payment: values.down_payment,
        payment_method: values.payment_method || undefined,
        notes: values.notes || undefined,
        test_drive_date: values.test_drive_date || undefined,
        test_drive_route: values.test_drive_route || undefined,
        test_drive_duration: values.test_drive_duration || undefined,
        test_drive_km_start: values.test_drive_km_start || undefined,
        assigned_agent_id: values.assigned_agent_id || undefined,
        contract_data: { discount: values.discount || 0 },
      };

      try {
        const created = await createContract.mutateAsync(input);
        if (shouldPreview && PDF_SUPPORTED_TYPES.includes(values.document_type) && created?.id) {
          pdfPreview.mutate({ entityType: 'contract', entityId: created.id, documentType: values.document_type });
        }
        onOpenChange(false);
      } catch {
        // Error handled by mutation
      }
    }
  };

  const getCustomerLabel = (customer: (typeof customers)[0]) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || customer.email;
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email;
  };

  const totalSteps = isEditMode ? 2 : 3;
  const isPending = createContract.isPending || updateContract.isPending;

  // Get title based on step and mode
  const getDialogTitle = () => {
    if (isEditMode) {
      return step === 2 ? 'Editează Client și Mașină' : 'Editează Detalii Document';
    }
    if (step === 1) return 'Selectează Tipul Documentului';
    if (step === 2) return 'Selectează Client și Mașină';
    return 'Detalii Document';
  };

  // Calculate progress steps based on mode
  const progressSteps = isEditMode ? [2, 3] : [1, 2, 3];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{getDialogTitle()}</DialogTitle>
        </DialogHeader>

        {/* Progress indicator */}
        <div className="flex items-center gap-2 mb-4">
          {progressSteps.map((s) => (
            <div
              key={s}
              className={`h-2 flex-1 rounded-full transition-colors ${
                s <= step ? 'bg-primary' : 'bg-muted'
              }`}
            />
          ))}
        </div>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            onKeyDown={handleFormKeyDown}
            className="space-y-6"
          >
            {/* Step 1: Document Type (only in create mode) */}
            {step === 1 && !isEditMode && (
              <FormField
                control={form.control}
                name="document_type"
                render={() => (
                  <FormItem>
                    <DocumentTypeSelector
                      selectedType={selectedType as ContractType | null}
                      onSelect={handleTypeSelect}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Step 2: Customer & Car */}
            {step === 2 && typeInfo && (
              <div className="space-y-4">
                {typeInfo.requiresCustomer && (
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
                                  variant="outline"
                                  role="combobox"
                                  className={cn(
                                    'w-full justify-between font-normal',
                                    !field.value && 'text-muted-foreground'
                                  )}
                                >
                                  {selectedCustomer
                                    ? getCustomerLabel(selectedCustomer)
                                    : 'Selectează clientul'}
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
                )}

                {typeInfo.requiresCar && (
                  <FormField
                    control={form.control}
                    name="car_id"
                    render={({ field }) => {
                      const availableCars = cars.filter(
                        (c) =>
                          c.status === 'available' ||
                          c.status === 'reserved' ||
                          (isEditMode && c.id === contract?.car_id)
                      );
                      const selectedCar = availableCars.find((c) => c.id === field.value);
                      const getCarLabel = (car: (typeof cars)[0]) =>
                        `${car.make} ${car.model} (${car.year}) - ${car.stock_number}`;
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
                                  {selectedCar ? getCarLabel(selectedCar) : 'Selectează mașina'}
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
                )}

                {!typeInfo.requiresCustomer && !typeInfo.requiresCar && (
                  <p className="text-muted-foreground text-sm">
                    Acest tip de document nu necesită selectarea unui client sau a unei mașini.
                  </p>
                )}
              </div>
            )}

            {/* Step 3: Details */}
            {step === 3 && typeInfo && (
              <div className="space-y-4">
                {/* Date field for all contract types */}
                <FormField
                  control={form.control}
                  name="signed_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data Document</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Sale contract / offer specific fields */}
                {(selectedType === 'cvcs' ||
                  selectedType === 'cvc_cadru' ||
                  selectedType === 'oferta') && (
                  <>
                    <FormField
                      control={form.control}
                      name="sale_price"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Preț Vânzare (EUR)</FormLabel>
                          <FormControl>
                            <Input type="number" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="down_payment"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Avans (EUR)</FormLabel>
                          <FormControl>
                            <Input type="number" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="discount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Discount (EUR)</FormLabel>
                          <FormControl>
                            <Input type="number" placeholder="0" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* TVA Calculator */}
                    {(() => {
                      const salePrice = form.watch('sale_price') || 0;
                      const discount = form.watch('discount') || 0;
                      const finalPrice = salePrice - discount;
                      const priceWithoutVAT = finalPrice / 1.19;
                      const vatAmount = finalPrice - priceWithoutVAT;

                      if (salePrice <= 0) return null;

                      return (
                        <div className="rounded-md border bg-muted/30 p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">Calculator TVA</span>
                          </div>
                          <div className="space-y-2 text-sm">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Preț Vânzare:</span>
                              <span>
                                {new Intl.NumberFormat('ro-RO', {
                                  style: 'currency',
                                  currency: 'EUR',
                                }).format(salePrice)}
                              </span>
                            </div>
                            {discount > 0 && (
                              <div className="flex justify-between text-red-500">
                                <span>Discount:</span>
                                <span>
                                  -
                                  {new Intl.NumberFormat('ro-RO', {
                                    style: 'currency',
                                    currency: 'EUR',
                                  }).format(discount)}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between font-medium">
                              <span>Preț Final:</span>
                              <span>
                                {new Intl.NumberFormat('ro-RO', {
                                  style: 'currency',
                                  currency: 'EUR',
                                }).format(finalPrice)}
                              </span>
                            </div>
                            <div className="border-t pt-2 space-y-1">
                              <div className="flex justify-between text-muted-foreground">
                                <span>Preț fără TVA:</span>
                                <span>
                                  {new Intl.NumberFormat('ro-RO', {
                                    style: 'currency',
                                    currency: 'EUR',
                                  }).format(priceWithoutVAT)}
                                </span>
                              </div>
                              <div className="flex justify-between text-muted-foreground">
                                <span>TVA 19%:</span>
                                <span>
                                  {new Intl.NumberFormat('ro-RO', {
                                    style: 'currency',
                                    currency: 'EUR',
                                  }).format(vatAmount)}
                                </span>
                              </div>
                              <div className="flex justify-between font-semibold text-base border-t pt-1">
                                <span>TOTAL cu TVA:</span>
                                <span>
                                  {new Intl.NumberFormat('ro-RO', {
                                    style: 'currency',
                                    currency: 'EUR',
                                  }).format(finalPrice)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    <FormField
                      control={form.control}
                      name="payment_method"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Metodă Plată</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Selectează metoda" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="cash">Numerar</SelectItem>
                              <SelectItem value="rate">Rate</SelectItem>
                              <SelectItem value="leasing">Leasing</SelectItem>
                              <SelectItem value="credit_bancar">Credit Bancar</SelectItem>
                              <SelectItem value="rate_dealer">Rate Dealer</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}

                {/* Test drive specific fields */}
                {selectedType === 'test_drive' && (
                  <>
                    <FormField
                      control={form.control}
                      name="test_drive_date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Data și Ora Test-Drive</FormLabel>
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

                    {/* Duration dropdown */}
                    <FormField
                      control={form.control}
                      name="test_drive_duration"
                      render={({ field }) => (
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
                              {Array.from({ length: 12 }, (_, i) => (i + 1) * 5).map((min) => (
                                <SelectItem key={min} value={String(min)}>
                                  {min} minute
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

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

                    {/* Km at start */}
                    <FormField
                      control={form.control}
                      name="test_drive_km_start"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Km la plecare</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              placeholder="ex: 45230"
                              {...field}
                              onChange={(e) =>
                                field.onChange(e.target.value ? Number(e.target.value) : 0)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Agent assignment */}
                    <FormField
                      control={form.control}
                      name="assigned_agent_id"
                      render={({ field }) => {
                        const selectedAgent = teamMembers.find((m) => m.id === field.value);
                        const getAgentLabel = (m: (typeof teamMembers)[0]) =>
                          m.full_name ||
                          `${m.first_name || ''} ${m.last_name || ''}`.trim() ||
                          m.email;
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
                                    {selectedAgent
                                      ? getAgentLabel(selectedAgent)
                                      : 'Selectează agentul'}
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
                  </>
                )}

                {/* Notes for all types */}
                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Observații</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Observații adiționale..."
                          className="resize-none"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}

            {/* Navigation buttons */}
            <div className="flex justify-between pt-4 border-t">
              <div>
                {!(step === 1 || (isEditMode && step === 2)) && (
                  <Button type="button" variant="outline" onClick={handlePrevStep}>
                    Înapoi
                  </Button>
                )}
              </div>

              {step < totalSteps || (isEditMode && step < 3) ? (
                <div key="continue-section" className="flex gap-3">
                  <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                    Anulează
                  </Button>
                  {isEditMode && (
                    <Button type="submit" variant="default" disabled={isPending}>
                      {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      <Save className="mr-2 h-4 w-4" />
                      Actualizează
                    </Button>
                  )}
                  <Button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNextStep();
                    }}
                  >
                    Continuă
                  </Button>
                </div>
              ) : (
                <div key="submit-section" className="flex gap-3">
                  <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                    Anulează
                  </Button>
                  {PDF_SUPPORTED_TYPES.includes(selectedType) && (
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => {
                        previewAfterCreate.current = true;
                      }}
                    >
                      {isPending && previewAfterCreate.current && (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      )}
                      {isEditMode ? 'Salvează și Previzualizează' : 'Previzualizează'}
                    </Button>
                  )}
                  <Button type="submit" disabled={isPending}>
                    {isPending && !previewAfterCreate.current && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    {isEditMode ? 'Salvează' : 'Adaugă Document'}
                  </Button>
                </div>
              )}
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
