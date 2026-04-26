import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Pencil, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { CarCombobox } from '@/components/cars/CarCombobox';
import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
import { Button } from '@/components/ui/button';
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
import { useCarById } from '@/hooks/useCars';
import { useCustomerById } from '@/hooks/useCustomers';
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
        notes: '',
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

  // Watch the selected customer/car IDs so we can resolve their labels
  // for deal_name auto-generation at submit time. React Query shares the
  // cache with CustomerCombobox/CarCombobox, so no extra network requests.
  // Both hooks are gated by `enabled: !!id` — no query fires when unset.
  const watchedCustomerId = form.watch('customer_id');
  const watchedCarId = form.watch('car_id');
  const { customer: selectedCustomer } = useCustomerById(watchedCustomerId || undefined);
  const { car: selectedCar } = useCarById(watchedCarId || undefined);

  type CustomerLike = {
    customer_type?: string | null;
    company_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
  };

  const getCustomerLabel = (customer: CustomerLike) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || 'Companie';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim();
  };

  const handleSubmit = (values: DealFormValues) => {
    // Auto-generate deal_name from customer + car
    const customerLabel = selectedCustomer ? getCustomerLabel(selectedCustomer) : 'Client';
    const carLabel = selectedCar ? `${selectedCar.make} ${selectedCar.model}` : '';
    const dealName = carLabel ? `${customerLabel} - ${carLabel}` : customerLabel;

    onSubmit({
      deal_name: dealName,
      customer_id: values.customer_id,
      car_id: values.car_id || null,
      assigned_to: values.assigned_to,
      stage: values.stage,
      expected_price: values.expected_price || null,
      probability_percentage: values.probability_percentage || null,
      source: values.source || null,
      priority: values.priority || null,
      follow_up_date: values.follow_up_date || null,
    });
  };

  const formContent = (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4">
          <FormField
            control={form.control}
            name="customer_id"
            render={({ field }) => (
              <CustomerCombobox
                field={field}
                label="Client *"
                placeholder="Selectează client"
                disabled={!!deal || !!defaultCustomerId}
              />
            )}
          />

          <FormField
            control={form.control}
            name="car_id"
            render={({ field }) => (
              <CarCombobox
                field={field}
                label="Mașină (opțional)"
                placeholder="Fără mașină"
                disabled={!!defaultCarId}
                clearable
              />
            )}
          />
        </div>

        <div className="grid grid-cols-1 gap-4">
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
        <div className="grid grid-cols-1 gap-4">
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

        <div className="grid grid-cols-1 gap-4">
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
                    className="h-8 text-sm"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div />
        </div>

        {/* Notes — managed via detail page NotesTab (deal_notes table) */}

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
