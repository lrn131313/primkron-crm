import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check, ChevronsUpDown, Pencil, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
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
import { DatePicker } from '@/components/ui/date-picker';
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
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { useCars } from '@/hooks/useCars';
import { useCustomers } from '@/hooks/useCustomers';
import { useDealNotes } from '@/hooks/useDealNotes';
import {
  DEAL_PRIORITIES,
  type DealFormData,
  LEAD_SOURCES,
  PIPELINE_STAGES,
  type PipelineDeal,
} from '@/hooks/usePipeline';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn, safeFormatDate } from '@/lib/utils';

const dealSchema = z.object({
  customer_id: z.string().min(1, 'Clientul este obligatoriu'),
  car_id: z.string().optional().nullable(),
  assigned_to: z.string().min(1, 'Agentul este obligatoriu'),
  stage: z.string().min(1, 'Stage-ul este obligatoriu'),
  expected_price: z.coerce.number().min(0).optional().nullable(),
  probability_percentage: z.number().min(0).max(100).optional().nullable(),
  notes: z.string().optional().nullable(),
  source: z.string().optional().nullable(),
  priority: z.string().optional().nullable(),
  follow_up_date: z.string().optional().nullable(),
});

type DealFormValues = z.infer<typeof dealSchema>;

interface DealFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: PipelineDeal | null;
  defaultStage?: string;
  defaultCustomerId?: string;
  defaultCarId?: string;
  onSubmit: (data: DealFormData) => void;
  isLoading?: boolean;
  mode?: 'dialog' | 'page';
}

export const DealFormDialog = ({
  open,
  onOpenChange,
  deal,
  defaultStage = 'nou',
  defaultCustomerId,
  defaultCarId,
  onSubmit,
  isLoading,
  mode = 'dialog',
}: DealFormDialogProps) => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { customers } = useCustomers({});
  const { cars } = useCars({});
  const { members: teamMembers } = useTeamMembers();
  const {
    notes: dealNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useDealNotes(deal?.id || null);
  const [newNoteText, setNewNoteText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
  const [carPopoverOpen, setCarPopoverOpen] = useState(false);

  const availableCars = cars.filter(
    (c) => c.status === 'available' || c.id === deal?.car_id || c.id === defaultCarId
  );

  const form = useForm<DealFormValues>({
    resolver: zodResolver(dealSchema),
    defaultValues: {
      customer_id: '',
      car_id: null,
      assigned_to: '',
      stage: defaultStage,
      expected_price: null,
      probability_percentage:
        PIPELINE_STAGES.find((s) => s.value === defaultStage)?.probability ?? 10,
      notes: '',
      source: null,
      priority: 'medium',
      follow_up_date: null,
    },
  });

  useEffect(() => {
    if (!open) {
      // Reset form on close to prevent stale data when reopening
      form.reset();
      setNewNoteText('');
      setEditingNoteId(null);
      setEditingNoteContent('');
      return;
    }

    if (deal) {
      form.reset({
        customer_id: deal.customer_id,
        car_id: deal.car_id || null,
        assigned_to: deal.assigned_to,
        stage: deal.stage || 'nou',
        expected_price: deal.expected_price,
        probability_percentage: deal.probability_percentage,
        notes: deal.notes || '',
        source: deal.source || null,
        priority: deal.priority || 'medium',
        follow_up_date: deal.follow_up_date || null,
      });
    } else {
      form.reset({
        customer_id: defaultCustomerId || '',
        car_id: defaultCarId || null,
        assigned_to: teamMembers[0]?.id || '',
        stage: defaultStage,
        expected_price: null,
        probability_percentage:
          PIPELINE_STAGES.find((s) => s.value === defaultStage)?.probability ?? 10,
        notes: '',
        source: null,
        priority: 'medium',
        follow_up_date: null,
      });
    }
  }, [open, deal, defaultStage, defaultCustomerId, defaultCarId, form, teamMembers]);

  const handleSubmit = (values: DealFormValues) => {
    // Auto-generate deal_name from customer + car
    const customer = customers.find((c) => c.id === values.customer_id);
    const car = availableCars.find((c) => c.id === values.car_id);
    const customerLabel = customer ? getCustomerLabel(customer) : 'Client';
    const carLabel = car ? `${car.make} ${car.model}` : '';
    const dealName = carLabel ? `${customerLabel} - ${carLabel}` : customerLabel;

    onSubmit({
      deal_name: dealName,
      customer_id: values.customer_id,
      car_id: values.car_id || null,
      assigned_to: values.assigned_to,
      stage: values.stage,
      expected_price: values.expected_price || null,
      probability_percentage: values.probability_percentage || null,
      notes: values.notes || null,
      source: values.source || null,
      priority: values.priority || null,
      follow_up_date: values.follow_up_date || null,
    });
  };

  const getCustomerLabel = (customer: (typeof customers)[0]) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || 'Companie';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim();
  };

  const formContent = (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="customer_id"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Client *</FormLabel>
                <Popover
                  open={!defaultCustomerId && customerPopoverOpen}
                  onOpenChange={setCustomerPopoverOpen}
                >
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        disabled={!!deal || !!defaultCustomerId}
                        className={cn(
                          'w-full justify-between font-normal h-10',
                          !field.value && 'text-muted-foreground'
                        )}
                      >
                        <span className="truncate">
                          {field.value
                            ? getCustomerLabel(customers.find((c) => c.id === field.value)!)
                            : 'Selectează client'}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Caută client..." />
                      <CommandList>
                        <CommandEmpty>Niciun client găsit.</CommandEmpty>
                        <CommandGroup>
                          {customers.map((customer) => (
                            <CommandItem
                              key={customer.id}
                              value={getCustomerLabel(customer)}
                              onSelect={() => {
                                field.onChange(customer.id);
                                setCustomerPopoverOpen(false);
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
            )}
          />

          <FormField
            control={form.control}
            name="car_id"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Mașină (opțional)</FormLabel>
                <Popover open={!defaultCarId && carPopoverOpen} onOpenChange={setCarPopoverOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        disabled={!!defaultCarId}
                        className={cn(
                          'w-full justify-between font-normal h-10',
                          !field.value && 'text-muted-foreground'
                        )}
                      >
                        <span className="truncate">
                          {field.value
                            ? (() => {
                                const car = cars.find((c) => c.id === field.value);
                                return car
                                  ? `${car.make} ${car.model} ${car.year} - ${car.stock_number}`
                                  : 'Selectează mașină';
                              })()
                            : 'Fără mașină'}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Caută mașină..." />
                      <CommandList>
                        <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            value="fara-masina"
                            onSelect={() => {
                              field.onChange(null);
                              setCarPopoverOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                'mr-2 h-4 w-4',
                                !field.value ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            Fără mașină
                          </CommandItem>
                          {availableCars.map((car) => {
                            const carLabel = `${car.make} ${car.model} ${car.year} - ${car.stock_number}`;
                            return (
                              <CommandItem
                                key={car.id}
                                value={carLabel}
                                onSelect={() => {
                                  field.onChange(car.id);
                                  setCarPopoverOpen(false);
                                }}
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

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="assigned_to"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Agent *</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Agent" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {(teamMembers || [])
                      .filter((member) => member.id && member.id.trim() !== '')
                      .map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.full_name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="stage"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Stage *</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Stage" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {PIPELINE_STAGES.map((stage) => (
                      <SelectItem key={stage.value} value={stage.value}>
                        {stage.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Source / Priority / Follow-up date */}
        <div className="grid grid-cols-3 gap-4">
          <FormField
            control={form.control}
            name="source"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Sursă</FormLabel>
                <Select
                  onValueChange={(value) => field.onChange(value === 'none' ? null : value)}
                  value={field.value || 'none'}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Sursă" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="none">Fără sursă</SelectItem>
                    {LEAD_SOURCES.map((source) => (
                      <SelectItem key={source.value} value={source.value}>
                        {source.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="priority"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Prioritate</FormLabel>
                <Select onValueChange={field.onChange} value={field.value || 'medium'}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Prioritate" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {DEAL_PRIORITIES.map((priority) => (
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

          <FormField
            control={form.control}
            name="expected_price"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Valoare așteptată (€)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="0"
                    {...field}
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="probability_percentage"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Probabilitate: {field.value ?? 0}%</FormLabel>
              <FormControl>
                <Slider
                  min={0}
                  max={100}
                  step={5}
                  value={[field.value ?? 0]}
                  onValueChange={([value]) => field.onChange(value)}
                  className="py-4"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="follow_up_date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Data Follow-up</FormLabel>
                <FormControl>
                  <DatePicker
                    value={field.value || ''}
                    onChange={(date) => field.onChange(date || null)}
                    placeholder="Selectează data"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div />
        </div>

        <Separator />

        {/* Notițe */}
        <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
          NOTIȚE
        </h4>

        {deal?.id ? (
          <>
            {/* Add note form */}
            <div className="space-y-2">
              <Textarea
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder="Scrie o notă nouă pentru acest lead..."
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
            </div>

            {/* Existing notes as cards */}
            {notesLoading && dealNotes.length === 0 ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full rounded-md" />
                <Skeleton className="h-12 w-full rounded-md" />
              </div>
            ) : dealNotes.length > 0 ? (
              <div className="space-y-3">
                {dealNotes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-md border p-3 space-y-2 bg-white dark:bg-background overflow-hidden"
                  >
                    {editingNoteId === note.id ? (
                      <div className="space-y-2">
                        <Textarea
                          value={editingNoteContent}
                          onChange={(e) => setEditingNoteContent(e.target.value)}
                          rows={3}
                        />
                        <div className="flex gap-2 justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7"
                            onClick={() => setEditingNoteId(null)}
                          >
                            <X className="h-3 w-3 mr-1" />
                            Anulează
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="h-7"
                            disabled={!editingNoteContent.trim() || updateNote.isPending}
                            onClick={() => {
                              updateNote.mutate(
                                { noteId: note.id, content: editingNoteContent.trim() },
                                { onSuccess: () => setEditingNoteId(null) }
                              );
                            }}
                          >
                            <Check className="h-3 w-3 mr-1" />
                            {updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
                    )}
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {note.author?.full_name || 'Necunoscut'} &middot;{' '}
                        {safeFormatDate(note.created_at, 'dd MMM yyyy, HH:mm') || ''}
                        {note.updated_at && note.updated_at !== note.created_at && ' (editat)'}
                      </span>
                      {note.created_by === profile?.id && editingNoteId !== note.id && (
                        <div className="flex gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2"
                            onClick={() => {
                              setEditingNoteId(note.id);
                              setEditingNoteContent(note.content);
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
                            onClick={() => deleteNote.mutate(note.id)}
                            disabled={deleteNote.isPending}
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
            ) : null}
          </>
        ) : (
          <FormField
            control={form.control}
            name="notes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Notă inițială</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Scrie o notă pentru acest lead..."
                    {...field}
                    value={field.value ?? ''}
                    rows={3}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <div className={cn('flex justify-between pt-4 border-t', mode === 'page' ? '' : '')}>
          <div />
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Anulează
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Se salvează...' : deal ? 'Salvează' : 'Adaugă Lead'}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );

  if (mode === 'page') {
    return (
      <div className="space-y-6">
        <Button variant="default" size="sm" onClick={() => navigate('/pipeline')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Înapoi la lead-uri
        </Button>
        <div className="max-w-3xl mx-auto space-y-6">
          <div>
            <h1 className="text-xl font-bold">{deal ? 'Editează Lead' : 'Adaugă Lead Nou'}</h1>
            <p className="text-sm text-muted-foreground">Completează detaliile lead-ului</p>
          </div>
          {formContent}
        </div>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md [&>*]:min-w-0 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{deal ? 'Editează Deal' : 'Adaugă Deal'}</DialogTitle>
        </DialogHeader>
        {formContent}
      </DialogContent>
    </Dialog>
  );
};
