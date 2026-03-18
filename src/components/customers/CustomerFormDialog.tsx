import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Check,
  ChevronsUpDown,
  Loader2,
  Pencil,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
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
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerNotes } from '@/hooks/useCustomerNotes';
import {
  CUSTOMER_STATUSES,
  type Customer,
  type CustomerInsert,
  LEAD_SOURCES,
  ROMANIAN_COUNTIES,
} from '@/hooks/useCustomers';
import { supabase } from '@/integrations/supabase/client';
import { validateCuiFormat } from '@/lib/efactura/validateCui';
import { cn, safeFormatDate } from '@/lib/utils';
import { validateCnp } from '@/lib/validateCnp';

// Romanian phone validation: 10 digits, starts with 07, 02, 03, or +40
const romanianPhoneRegex = /^(\+40|0)(2|3|7)\d{8}$/;

const customerFormSchema = z
  .object({
    customer_type: z.enum(['individual', 'business']),
    // Individual fields
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    cnp_cui: z.string().optional(),
    id_series: z.string().optional(),
    id_number: z.string().optional(),
    id_issued_by: z.string().optional(),
    id_issue_date: z.string().optional(),
    id_expiry_date: z.string().optional(),
    // Business fields
    company_name: z.string().optional(),
    legal_form: z.string().optional(),
    vat_payer: z.boolean().default(false),
    bank: z.string().optional(),
    iban: z.string().optional(),
    reg_commerce: z.string().optional(),
    representative_first_name: z.string().optional(),
    representative_last_name: z.string().optional(),
    representative_name: z.string().optional(),
    representative_position: z.string().optional(),
    representative_cnp: z.string().optional(),
    representative_id_series: z.string().optional(),
    representative_id_number: z.string().optional(),
    representative_id_issued_by: z.string().optional(),
    representative_id_issue_date: z.string().optional(),
    representative_id_expiry_date: z.string().optional(),
    // Contact
    email: z.string().email('Email invalid'),
    phone: z
      .string()
      .min(1, 'Telefonul este obligatoriu')
      .refine((val) => romanianPhoneRegex.test(val.replace(/\s/g, '')), {
        message: 'Număr de telefon invalid. Folosește formatul: 07XXXXXXXX',
      }),
    // Address
    city: z.string().min(1, 'Orașul este obligatoriu'),
    county: z.string().min(1, 'Județul este obligatoriu'),
    street: z.string().optional(),
    street_number: z.string().optional(),
    building: z.string().optional(),
    staircase: z.string().optional(),
    floor: z.string().optional(),
    apartment: z.string().optional(),
    postal_code: z.string().optional(),
    country: z.string().default('Romania'),
    // Extra fields
    driving_license_number: z.string().optional(),
    birth_date: z.string().optional(),
    // GDPR
    gdpr_consent: z.boolean().default(false),
    // Marketing consent
    marketing_consent: z.boolean().default(false),
    marketing_consent_channels: z.array(z.string()).default([]),
    // Lead info
    lead_status: z.string().default('nou'),
    lead_source: z.string().optional(),
    notes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.customer_type === 'individual') {
      if (!data.first_name || data.first_name.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Prenumele este obligatoriu',
          path: ['first_name'],
        });
      }
      if (!data.last_name || data.last_name.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Numele este obligatoriu',
          path: ['last_name'],
        });
      }
      if (data.cnp_cui && data.cnp_cui.length !== 13) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CNP trebuie să aibă 13 cifre',
          path: ['cnp_cui'],
        });
      }
    } else {
      if (!data.company_name || data.company_name.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Denumirea firmei este obligatorie',
          path: ['company_name'],
        });
      }
      if (!data.cnp_cui || data.cnp_cui.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CUI este obligatoriu',
          path: ['cnp_cui'],
        });
      } else if (data.cnp_cui.length < 2 || data.cnp_cui.length > 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CUI trebuie să aibă între 2 și 10 caractere',
          path: ['cnp_cui'],
        });
      }
    }
  });

type CustomerFormData = z.infer<typeof customerFormSchema>;

// Fields per tab for validation
const _mainTabFields = [
  'first_name',
  'last_name',
  'company_name',
  'cnp_cui',
  'email',
  'phone',
] as const;
const _addressTabFields = ['city'] as const;

interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer | null;
  onSubmit: (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => Promise<void>;
  isSubmitting: boolean;
  mode?: 'dialog' | 'page';
  defaultTab?: string;
  onTabChange?: (tab: string) => void;
}

export const CustomerFormDialog = ({
  open,
  onOpenChange,
  customer,
  onSubmit,
  isSubmitting,
  mode = 'dialog',
  defaultTab,
  onTabChange: onTabChangeExternal,
}: CustomerFormDialogProps) => {
  const VALID_TABS = ['main', 'address', 'lead'] as const;
  const [activeTab, setActiveTab] = useState(
    defaultTab && (VALID_TABS as readonly string[]).includes(defaultTab) ? defaultTab : 'main'
  );
  const [countyOpen, setCountyOpen] = useState(false);
  const { profile } = useAuth();
  const {
    notes: customerNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useCustomerNotes(customer?.id || null);
  const [newNoteText, setNewNoteText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [cuiCheckStatus, setCuiCheckStatus] = useState<'idle' | 'loading' | 'valid' | 'invalid'>(
    'idle'
  );
  // 2-phase CUI lookup for new business customers
  const [cuiPhase, setCuiPhase] = useState<'cui' | 'form'>('form');
  const [cuiInput, setCuiInput] = useState('');
  // Separate storage for CNP (individual) vs CUI (business) so toggling doesn't mix them
  const savedCnpRef = useRef('');
  const savedCuiRef = useRef('');

  const form = useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      customer_type: 'individual',
      first_name: '',
      last_name: '',
      cnp_cui: '',
      id_series: '',
      id_number: '',
      id_issued_by: '',
      id_issue_date: '',
      id_expiry_date: '',
      company_name: '',
      legal_form: '',
      vat_payer: false,
      bank: '',
      iban: '',
      reg_commerce: '',
      representative_first_name: '',
      representative_last_name: '',
      representative_name: '',
      representative_position: '',
      representative_cnp: '',
      representative_id_series: '',
      representative_id_number: '',
      representative_id_issued_by: '',
      representative_id_issue_date: '',
      representative_id_expiry_date: '',
      email: '',
      phone: '',
      city: '',
      county: '',
      street: '',
      street_number: '',
      building: '',
      staircase: '',
      floor: '',
      apartment: '',
      postal_code: '',
      country: 'Romania',
      driving_license_number: '',
      birth_date: '',
      gdpr_consent: false,
      marketing_consent: false,
      marketing_consent_channels: [],
      lead_status: 'nou',
      lead_source: '',
      notes: '',
    },
  });

  const [cnpStatus, setCnpStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [cnpError, setCnpError] = useState('');

  const handleCheckCui = useCallback(async (): Promise<boolean> => {
    const cuiValue = form.getValues('cnp_cui') || '';
    if (!validateCuiFormat(cuiValue)) {
      setCuiCheckStatus('invalid');
      return false;
    }
    setCuiCheckStatus('loading');
    try {
      const { data, error } = await supabase.functions.invoke('lookup-cui', {
        body: { cui: cuiValue },
      });

      if (error || !data?.found) {
        setCuiCheckStatus('invalid');
        return false;
      }

      setCuiCheckStatus('valid');
      if (data.company_name) {
        form.setValue('company_name', data.company_name, { shouldDirty: true });
      }
      if (data.cui) {
        form.setValue('cnp_cui', data.cui, { shouldDirty: true });
      }
      if (data.reg_commerce) {
        form.setValue('reg_commerce', data.reg_commerce, { shouldDirty: true });
      }
      if (data.vat_payer !== undefined) {
        form.setValue('vat_payer', data.vat_payer, { shouldDirty: true });
      }
      if (data.address) {
        form.setValue('street', data.address, { shouldDirty: true });
      }
      if (data.city) {
        form.setValue('city', data.city, { shouldDirty: true });
      }
      if (data.county) {
        const matched = ROMANIAN_COUNTIES.find(
          (c) => c.toLowerCase() === data.county.toLowerCase()
        );
        if (matched) {
          form.setValue('county', matched, { shouldDirty: true });
        }
      }
      if (data.postal_code) {
        form.setValue('postal_code', data.postal_code, { shouldDirty: true });
      }
      if (data.phone && data.phone.length >= 10) {
        form.setValue('phone', data.phone, { shouldDirty: true });
      }
      if (data.email) {
        form.setValue('email', data.email, { shouldDirty: true });
      }
      return true;
    } catch {
      setCuiCheckStatus('invalid');
      return false;
    }
  }, [form]);

  const customerType = form.watch('customer_type');
  const gdprConsent = form.watch('gdpr_consent');
  const marketingConsent = form.watch('marketing_consent');
  const marketingChannels = form.watch('marketing_consent_channels');

  useEffect(() => {
    if (open) {
      setActiveTab(
        defaultTab && (VALID_TABS as readonly string[]).includes(defaultTab) ? defaultTab : 'main'
      );
      setCuiCheckStatus('idle');
      setCuiInput('');
      savedCnpRef.current = '';
      savedCuiRef.current = '';
      // New business customer → start with CUI phase; edit mode → skip to form
      if (!customer && form.getValues('customer_type') === 'business') {
        setCuiPhase('cui');
      } else {
        setCuiPhase('form');
      }
    } else {
      // Reset form on close to prevent stale data when reopening
      form.reset();
    }
  }, [open, customer, form, defaultTab]);

  useEffect(() => {
    if (customer) {
      form.reset({
        customer_type: customer.customer_type as 'individual' | 'business',
        first_name: customer.first_name || '',
        last_name: customer.last_name || '',
        cnp_cui:
          (customer.customer_type === 'individual'
            ? (customer as any).cnp || customer.cnp_cui
            : (customer as any).cui || customer.cnp_cui) || '',
        id_series: customer.id_series || '',
        id_number: customer.id_number || '',
        id_issued_by: (customer as any).id_issued_by || '',
        id_issue_date: ((customer as any).id_issue_date || '').split('T')[0],
        id_expiry_date: ((customer as any).id_expiry_date || '').split('T')[0],
        company_name: customer.company_name || '',
        legal_form: (customer as any).legal_form || '',
        vat_payer: customer.vat_payer || false,
        bank: customer.bank || '',
        iban: customer.iban || '',
        reg_commerce: customer.reg_commerce || '',
        representative_first_name:
          (customer as any).representative_first_name ||
          (customer.representative_name
            ? customer.representative_name.split(' ').slice(0, -1).join(' ') ||
              customer.representative_name
            : ''),
        representative_last_name:
          (customer as any).representative_last_name ||
          (customer.representative_name
            ? customer.representative_name.split(' ').slice(-1)[0] || ''
            : ''),
        representative_name: customer.representative_name || '',
        representative_position: customer.representative_position || '',
        representative_cnp: (customer as any).representative_cnp || '',
        representative_id_series: (customer as any).representative_id_series || '',
        representative_id_number: (customer as any).representative_id_number || '',
        representative_id_issued_by: (customer as any).representative_id_issued_by || '',
        representative_id_issue_date: ((customer as any).representative_id_issue_date || '').split(
          'T'
        )[0],
        representative_id_expiry_date: (
          (customer as any).representative_id_expiry_date || ''
        ).split('T')[0],
        email: customer.email,
        phone: customer.phone,
        city: customer.city,
        county: customer.county || '',
        street: customer.street || '',
        street_number: customer.street_number || '',
        building: customer.building || '',
        staircase: customer.staircase || '',
        floor: customer.floor || '',
        apartment: customer.apartment || '',
        postal_code: customer.postal_code || '',
        country: customer.country || 'Romania',
        driving_license_number: customer.driving_license_number || '',
        birth_date: customer.birth_date || '',
        gdpr_consent: customer.gdpr_consent || false,
        marketing_consent: customer.marketing_consent || false,
        marketing_consent_channels: customer.marketing_consent_channels || [],
        lead_status: customer.lead_status || 'nou',
        lead_source: customer.lead_source || '',
        notes: '',
      });
    } else {
      form.reset({
        customer_type: 'individual',
        first_name: '',
        last_name: '',
        cnp_cui: '',
        id_series: '',
        id_number: '',
        id_issued_by: '',
        id_issue_date: '',
        id_expiry_date: '',
        company_name: '',
        legal_form: '',
        vat_payer: false,
        bank: '',
        iban: '',
        reg_commerce: '',
        representative_first_name: '',
        representative_last_name: '',
        representative_name: '',
        representative_position: '',
        representative_cnp: '',
        representative_id_series: '',
        representative_id_number: '',
        representative_id_issued_by: '',
        representative_id_issue_date: '',
        representative_id_expiry_date: '',
        email: '',
        phone: '',
        city: '',
        county: '',
        street: '',
        street_number: '',
        building: '',
        staircase: '',
        floor: '',
        apartment: '',
        postal_code: '',
        country: 'Romania',
        driving_license_number: '',
        birth_date: '',
        gdpr_consent: false,
        marketing_consent: false,
        marketing_consent_channels: [],
        lead_status: 'nou',
        lead_source: '',
        notes: '',
      });
      setCnpStatus('idle');
      setCnpError('');
    }
  }, [customer, form]);

  const validateMainTab = async (): Promise<boolean> => {
    const currentType = form.getValues('customer_type');
    const fieldsToValidate: (keyof CustomerFormData)[] = ['email', 'phone'];

    if (currentType === 'individual') {
      fieldsToValidate.push('first_name', 'last_name');
    } else {
      fieldsToValidate.push('company_name', 'cnp_cui');
    }

    const result = await form.trigger(fieldsToValidate);
    return result;
  };

  const validateAddressTab = async (): Promise<boolean> => {
    const result = await form.trigger(['city', 'county']);
    return result;
  };

  const handleContinue = async () => {
    if (activeTab === 'main') {
      const isValid = await validateMainTab();
      if (isValid) {
        setActiveTab('address');
      }
    } else if (activeTab === 'address') {
      const isValid = await validateAddressTab();
      if (isValid) {
        setActiveTab('lead');
      }
    }
  };

  const handleBack = () => {
    if (activeTab === 'address') {
      setActiveTab('main');
    } else if (activeTab === 'lead') {
      setActiveTab('address');
    }
  };

  const handleSubmit = async (data: CustomerFormData) => {
    const submitData: Omit<CustomerInsert, 'dealership_id' | 'added_by'> = {
      customer_type: data.customer_type,
      email: data.email,
      phone: data.phone.replace(/\s/g, ''),
      city: data.city,
      county: data.county || null,
      street: data.street || null,
      street_number: data.street_number || null,
      building: data.building || null,
      staircase: data.staircase || null,
      floor: data.floor || null,
      apartment: data.apartment || null,
      postal_code: data.postal_code || null,
      country: data.country || 'Romania',
      driving_license_number: data.driving_license_number || null,
      birth_date: data.birth_date || null,
      gdpr_consent: data.gdpr_consent,
      gdpr_consent_date: data.gdpr_consent ? new Date().toISOString() : null,
      marketing_consent: data.marketing_consent,
      marketing_consent_date: data.marketing_consent ? new Date().toISOString() : null,
      marketing_consent_channels:
        data.marketing_consent && data.marketing_consent_channels.length > 0
          ? data.marketing_consent_channels
          : null,
      lead_status: data.lead_status || 'nou',
      lead_source: data.lead_source || null,
      notes: data.notes?.trim() ? data.notes.trim() : customer?.notes || null,
    } as Omit<CustomerInsert, 'dealership_id' | 'added_by'>;

    if (data.customer_type === 'individual') {
      submitData.first_name = data.first_name || null;
      submitData.last_name = data.last_name || null;
      submitData.cnp_cui = data.cnp_cui || null;
      (submitData as any).cnp = data.cnp_cui || null;
      (submitData as any).cui = null;
      (submitData as any).representative_cnp = null;
      (submitData as any).representative_id_series = null;
      (submitData as any).representative_id_number = null;
      (submitData as any).representative_id_issued_by = null;
      (submitData as any).representative_id_issue_date = null;
      (submitData as any).representative_id_expiry_date = null;
      submitData.id_series = data.id_series || null;
      submitData.id_number = data.id_number || null;
      (submitData as any).id_issued_by = data.id_issued_by || null;
      (submitData as any).id_issue_date = data.id_issue_date || null;
      (submitData as any).id_expiry_date = data.id_expiry_date || null;
      submitData.company_name = null;
      (submitData as any).legal_form = null;
      submitData.vat_payer = false;
      submitData.bank = data.bank || null;
      submitData.iban = data.iban || null;
      submitData.reg_commerce = null;
      (submitData as any).representative_first_name = null;
      (submitData as any).representative_last_name = null;
      submitData.representative_name = null;
      submitData.representative_position = null;
    } else {
      submitData.company_name = data.company_name || null;
      (submitData as any).legal_form = data.legal_form || null;
      submitData.cnp_cui = data.cnp_cui || null;
      (submitData as any).cui = data.cnp_cui || null;
      (submitData as any).cnp = null;
      (submitData as any).representative_cnp = data.representative_cnp || null;
      (submitData as any).representative_id_series =
        data.representative_id_series?.toUpperCase() || null;
      (submitData as any).representative_id_number = data.representative_id_number || null;
      (submitData as any).representative_id_issued_by = data.representative_id_issued_by || null;
      (submitData as any).representative_id_issue_date = data.representative_id_issue_date || null;
      (submitData as any).representative_id_expiry_date =
        data.representative_id_expiry_date || null;
      submitData.vat_payer = data.vat_payer || false;
      submitData.bank = data.bank || null;
      submitData.iban = data.iban || null;
      submitData.reg_commerce = data.reg_commerce || null;
      (submitData as any).representative_first_name = data.representative_first_name || null;
      (submitData as any).representative_last_name = data.representative_last_name || null;
      submitData.representative_name =
        `${data.representative_first_name || ''} ${data.representative_last_name || ''}`.trim() ||
        null;
      submitData.representative_position = data.representative_position || null;
      submitData.first_name = data.first_name || null;
      submitData.last_name = data.last_name || null;
      submitData.id_series = null;
      submitData.id_number = null;
      (submitData as any).id_issued_by = null;
      (submitData as any).id_issue_date = null;
      (submitData as any).id_expiry_date = null;
    }

    // Check CNP/CUI uniqueness per dealership (only for new customers)
    if (!customer && profile?.dealership_id) {
      const identifier = data.customer_type === 'individual' ? data.cnp_cui : data.cnp_cui;
      if (identifier?.trim()) {
        const column = data.customer_type === 'individual' ? 'cnp' : 'cui';
        const { data: existing } = await supabase
          .from('customers')
          .select('id, first_name, last_name, company_name')
          .eq('dealership_id', profile.dealership_id)
          .eq(column, identifier.trim())
          .is('deleted_at', null)
          .limit(1)
          .maybeSingle();

        if (existing) {
          const name =
            data.customer_type === 'individual'
              ? `${existing.first_name || ''} ${existing.last_name || ''}`.trim()
              : existing.company_name || '';
          const confirmed = window.confirm(
            `Există deja un client cu acest ${column.toUpperCase()}: "${name}". Vrei să continui cu adăugarea?`
          );
          if (!confirmed) return;
        }
      }
    }

    await onSubmit(submitData);
    onOpenChange(false);
  };

  const formContent = (
    <Form {...form}>
      <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
        {/* Customer Type Toggle */}
        <FormField
          control={form.control}
          name="customer_type"
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <RadioGroup
                  onValueChange={(val) => {
                    const prevType = field.value;
                    field.onChange(val);

                    // Save cnp_cui to the correct backup before switching
                    const currentCnpCui = form.getValues('cnp_cui') || '';
                    if (prevType === 'individual') {
                      savedCnpRef.current = currentCnpCui;
                    } else {
                      savedCuiRef.current = currentCnpCui;
                    }

                    // Restore the other type's value
                    if (val === 'individual') {
                      form.setValue('cnp_cui', savedCnpRef.current);
                    } else {
                      form.setValue('cnp_cui', savedCuiRef.current);
                    }

                    // Only show CUI phase if switching to business on a NEW customer
                    // AND no CUI has been filled yet
                    if (val === 'business' && !customer && !savedCuiRef.current) {
                      setCuiPhase('cui');
                    } else {
                      setCuiPhase('form');
                    }
                  }}
                  value={field.value}
                  className="flex gap-4"
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="individual" id="individual" />
                    <Label htmlFor="individual">Persoană Fizică</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="business" id="business" />
                    <Label htmlFor="business">Persoană Juridică</Label>
                  </div>
                </RadioGroup>
              </FormControl>
            </FormItem>
          )}
        />

        {/* CUI Lookup Phase for new business customers */}
        {cuiPhase === 'cui' && customerType === 'business' && !customer ? (
          <div className="space-y-6 py-4">
            <div className="text-center space-y-2">
              <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                <Search className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-lg font-semibold">Introdu CUI-ul firmei</h3>
              <p className="text-sm text-muted-foreground">
                Completăm automat datele firmei din baza ANAF
              </p>
            </div>

            <div className="space-y-3">
              <Label htmlFor="cui_lookup">CUI (Cod Unic de Identificare)</Label>
              <Input
                id="cui_lookup"
                placeholder="RO12345678 sau 12345678"
                value={cuiInput}
                onChange={(e) => setCuiInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && cuiCheckStatus !== 'loading') {
                    e.preventDefault();
                    if (cuiInput.trim()) {
                      form.setValue('cnp_cui', cuiInput.trim());
                      handleCheckCui().then((found) => setCuiPhase(found ? 'form' : 'cui'));
                    }
                  }
                }}
                disabled={cuiCheckStatus === 'loading'}
                className="text-center text-lg h-12"
                autoFocus
              />
            </div>

            <Button
              type="button"
              className="w-full h-11"
              disabled={cuiCheckStatus === 'loading' || !cuiInput.trim()}
              onClick={() => {
                form.setValue('cnp_cui', cuiInput.trim());
                handleCheckCui().then((found) => setCuiPhase(found ? 'form' : 'cui'));
              }}
            >
              {cuiCheckStatus === 'loading' ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Se verifică...
                </>
              ) : (
                <>
                  <Search className="mr-2 h-4 w-4" />
                  Verifică și completează automat
                </>
              )}
            </Button>

            <button
              type="button"
              onClick={() => setCuiPhase('form')}
              className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Completează manual →
            </button>
          </div>
        ) : (
          <Tabs
            value={activeTab}
            onValueChange={(v) => {
              setActiveTab(v);
              onTabChangeExternal?.(v);
            }}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="main">Date Principale</TabsTrigger>
              <TabsTrigger value="address">Adresă</TabsTrigger>
              <TabsTrigger value="lead">Lead Info</TabsTrigger>
            </TabsList>

            {/* Main Data Tab */}
            <TabsContent value="main" className="space-y-4 mt-4">
              {customerType === 'individual' ? (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="first_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Prenume *</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="Ion" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="last_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nume *</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="Popescu" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email *</FormLabel>
                          <FormControl>
                            <Input {...field} type="email" placeholder="contact@email.com" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Telefon *</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="0740123456" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="cnp_cui"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex justify-between">
                          <div className="flex items-center gap-1.5">
                            <FormLabel>CNP</FormLabel>
                            {cnpStatus === 'valid' && (
                              <Check className="h-3.5 w-3.5 text-green-600" />
                            )}
                            {cnpStatus === 'invalid' && <X className="h-3.5 w-3.5 text-red-500" />}
                          </div>
                          <span
                            className={`text-xs ${field.value?.length === 13 ? 'text-green-600' : 'text-muted-foreground'}`}
                          >
                            {field.value?.length || 0}/13
                          </span>
                        </div>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder="1850612123456"
                            maxLength={13}
                            onBlur={(e) => {
                              field.onBlur();
                              const val = e.target.value;
                              if (!val || val.length !== 13) {
                                setCnpStatus('idle');
                                setCnpError('');
                                return;
                              }
                              const result = validateCnp(val);
                              if (result.valid) {
                                setCnpStatus('valid');
                                setCnpError('');
                                // Auto-fill birth_date if empty
                                if (result.birthDate && !form.getValues('birth_date')) {
                                  const bd = result.birthDate;
                                  const yyyy = bd.getFullYear();
                                  const mm = String(bd.getMonth() + 1).padStart(2, '0');
                                  const dd = String(bd.getDate()).padStart(2, '0');
                                  form.setValue('birth_date', `${yyyy}-${mm}-${dd}`, {
                                    shouldDirty: true,
                                  });
                                }
                              } else {
                                setCnpStatus('invalid');
                                setCnpError(result.error || 'CNP invalid');
                              }
                            }}
                          />
                        </FormControl>
                        {cnpStatus === 'invalid' && cnpError && (
                          <p className="text-xs text-red-500">{cnpError}</p>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="id_series"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Serie CI</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="CJ" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="id_number"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Număr CI</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="123456" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <FormField
                      control={form.control}
                      name="id_issued_by"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Emis de</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="ex: SPCLEP Brașov" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="id_issue_date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Data emiterii</FormLabel>
                          <FormControl>
                            <Input {...field} type="date" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="id_expiry_date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Data expirării</FormLabel>
                          <FormControl>
                            <Input {...field} type="date" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="driving_license_number"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nr. Permis Auto</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="B-123456" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="birth_date"
                      render={({ field }) => (
                        <FormItem className="min-w-0 overflow-hidden">
                          <FormLabel>Data Naștere</FormLabel>
                          <FormControl>
                            <DatePicker
                              value={field.value}
                              onChange={field.onChange}
                              placeholder="Selectează data"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="bank"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bancă</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="BCR" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="iban"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>IBAN</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="RO49AAAA1B31007593840000" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </>
              ) : (
                <>
                  <FormField
                    control={form.control}
                    name="company_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Denumire Firmă *</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Auto Service SRL" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="legal_form"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Formă Juridică</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Selectează" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {[
                                'SRL',
                                'SA',
                                'SNC',
                                'SCS',
                                'PFA',
                                'II',
                                'IF',
                                'SCA',
                                'RA',
                                'ONG',
                              ].map((lf) => (
                                <SelectItem key={lf} value={lf}>
                                  {lf}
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
                      name="cnp_cui"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>CUI *</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="RO12345678" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email *</FormLabel>
                          <FormControl>
                            <Input {...field} type="email" placeholder="office@firma.ro" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Telefon *</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="0740123456" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="reg_commerce"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nr. Reg. Comerțului</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="J40/1234/2026" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="vat_payer"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <FormLabel className="font-medium leading-none cursor-pointer select-none">
                          Plătitor TVA
                        </FormLabel>
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="bank"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bancă</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="BCR" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="iban"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>IBAN</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="RO49AAAA1B31007593840000" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <p className="text-xs font-medium text-muted-foreground pt-2 border-t">
                    Reprezentant Legal
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="representative_first_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Prenume</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="Ion" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="representative_last_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nume</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="Popescu" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="representative_position"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Funcție</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="Administrator" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="representative_cnp"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex justify-between">
                          <FormLabel>CNP Reprezentant</FormLabel>
                          <span
                            className={`text-xs ${field.value?.length === 13 ? 'text-green-600' : 'text-muted-foreground'}`}
                          >
                            {field.value?.length || 0}/13
                          </span>
                        </div>
                        <FormControl>
                          <Input {...field} placeholder="1850612123456" maxLength={13} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="representative_id_series"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Serie CI</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              placeholder="BV"
                              maxLength={2}
                              onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="representative_id_number"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nr. CI</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              placeholder="123456"
                              maxLength={6}
                              onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ''))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <FormField
                      control={form.control}
                      name="representative_id_issued_by"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Emis de</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="ex: SPCLEP Brașov" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="representative_id_issue_date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Data emiterii</FormLabel>
                          <FormControl>
                            <Input {...field} type="date" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="representative_id_expiry_date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Data expirării</FormLabel>
                          <FormControl>
                            <Input {...field} type="date" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <p className="text-xs font-medium text-muted-foreground pt-2 border-t">
                    Persoană de Contact
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="first_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Prenume</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="Alexandru" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="last_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nume</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="Marin" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </>
              )}

              <FormField
                control={form.control}
                name="lead_status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status Lead</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CUSTOMER_STATUSES.map((status) => (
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
            </TabsContent>

            {/* Address Tab */}
            <TabsContent value="address" className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="city"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Oraș *</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Cluj-Napoca" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="county"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Județ *</FormLabel>
                      <Popover open={countyOpen} onOpenChange={setCountyOpen}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              type="button"
                              variant="outline"
                              role="combobox"
                              className={cn(
                                'w-full h-10 justify-between font-normal',
                                !field.value && 'text-muted-foreground'
                              )}
                            >
                              {field.value || 'Selectează județ'}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent
                          className="w-[--radix-popover-trigger-width] p-0"
                          align="start"
                        >
                          <Command>
                            <CommandInput placeholder="Caută județ..." />
                            <CommandList>
                              <CommandEmpty>Nu s-a găsit.</CommandEmpty>
                              <CommandGroup>
                                {ROMANIAN_COUNTIES.map((county) => (
                                  <CommandItem
                                    key={county}
                                    value={county}
                                    onSelect={() => {
                                      field.onChange(county);
                                      setCountyOpen(false);
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        'mr-2 h-4 w-4',
                                        field.value === county ? 'opacity-100' : 'opacity-0'
                                      )}
                                    />
                                    {county}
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
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="street"
                  render={({ field }) => (
                    <FormItem className="col-span-2 sm:col-span-3">
                      <FormLabel>Stradă</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Strada Principală" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="street_number"
                  render={({ field }) => (
                    <FormItem className="col-span-2 sm:col-span-1">
                      <FormLabel>Număr</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="10" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="building"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bloc</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="A1" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="staircase"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Scara</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="B" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="floor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Etaj</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="3" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="apartment"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Apartament</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="12" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="postal_code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cod Poștal</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="400001" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="country"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Țară</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Romania" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </TabsContent>

            {/* Lead Info Tab */}
            <TabsContent value="lead" className="space-y-4 mt-4">
              <FormField
                control={form.control}
                name="lead_source"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sursă Lead</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selectează sursa" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {LEAD_SOURCES.map((source) => (
                          <SelectItem key={source} value={source}>
                            {source}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {/* GDPR Consent (contractual) */}
              <FormField
                control={form.control}
                name="gdpr_consent"
                render={({ field }) => (
                  <FormItem>
                    <label
                      className={`block rounded-md border p-4 cursor-pointer transition-colors bg-white dark:bg-background ${gdprConsent ? 'border-green-500 dark:border-green-700' : 'border-border hover:bg-gray-50 dark:hover:bg-muted/50'}`}
                    >
                      <div className="flex items-start space-x-3">
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          className="mt-0.5"
                        />
                        <div className="space-y-1">
                          <span className="text-sm font-medium leading-tight">
                            Consimțământ prelucrare date (contractual)
                          </span>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            Clientul și-a exprimat acordul pentru prelucrarea datelor cu caracter
                            personal în conformitate cu Regulamentul (UE) 2016/679 (GDPR). Datele
                            vor fi utilizate exclusiv în scopul gestionării relației comerciale.
                          </p>
                          {gdprConsent && (
                            <p className="text-xs text-green-600 dark:text-green-400 font-medium">
                              Acord dat la:{' '}
                              {safeFormatDate(new Date().toISOString(), 'dd MMMM yyyy')}
                            </p>
                          )}
                        </div>
                      </div>
                    </label>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Marketing Consent */}
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                  PREFERINȚE MARKETING
                </h4>
                <FormField
                  control={form.control}
                  name="marketing_consent"
                  render={({ field }) => (
                    <FormItem>
                      <label
                        className={`block rounded-md border p-4 cursor-pointer transition-colors bg-white dark:bg-background ${marketingConsent ? 'border-blue-500 dark:border-blue-700' : 'border-border hover:bg-gray-50 dark:hover:bg-muted/50'}`}
                      >
                        <div className="flex items-start space-x-3">
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(checked) => {
                              field.onChange(checked);
                              if (!checked) {
                                form.setValue('marketing_consent_channels', []);
                              }
                            }}
                            className="mt-0.5"
                          />
                          <div className="space-y-1">
                            <span className="text-sm font-medium leading-tight">
                              Accept comunicări de marketing
                            </span>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                              Clientul acceptă să primească comunicări promoționale și oferte
                              comerciale.
                            </p>
                          </div>
                        </div>
                      </label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {marketingConsent && (
                  <div className="ml-7 space-y-2">
                    <p className="text-xs text-muted-foreground font-medium">Canale acceptate:</p>
                    {[
                      { value: 'email', label: 'Email' },
                      { value: 'sms', label: 'SMS' },
                      { value: 'phone', label: 'Telefon' },
                    ].map((channel) => (
                      <label key={channel.value} className="flex items-center gap-2 cursor-pointer">
                        <Checkbox
                          checked={marketingChannels?.includes(channel.value) || false}
                          onCheckedChange={(checked) => {
                            const current = form.getValues('marketing_consent_channels') || [];
                            if (checked) {
                              form.setValue('marketing_consent_channels', [
                                ...current,
                                channel.value,
                              ]);
                            } else {
                              form.setValue(
                                'marketing_consent_channels',
                                current.filter((c) => c !== channel.value)
                              );
                            }
                          }}
                        />
                        <span className="text-sm">{channel.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <Separator />

              {/* Notițe */}
              <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                NOTIȚE
              </h4>

              {customer?.id ? (
                <>
                  {/* Add note form */}
                  <div className="space-y-2">
                    <Textarea
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      placeholder="Scrie o notă nouă pentru acest client..."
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
                  {notesLoading ? (
                    <div className="space-y-2">
                      <div className="h-12 rounded-md bg-muted animate-pulse" />
                      <div className="h-12 rounded-md bg-muted animate-pulse" />
                    </div>
                  ) : customerNotes.length > 0 ? (
                    <div className="space-y-3">
                      {customerNotes.map((note) => (
                        <div
                          key={note.id}
                          className="rounded-md border p-3 space-y-2 bg-white dark:bg-background"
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
                            <p className="text-sm whitespace-pre-line">{note.content}</p>
                          )}
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>
                              {note.author?.full_name || 'Necunoscut'} &middot;{' '}
                              {safeFormatDate(note.created_at, 'dd MMM yyyy, HH:mm') || ''}
                              {note.updated_at &&
                                note.updated_at !== note.created_at &&
                                ' (editat)'}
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
                          {...field}
                          placeholder="Scrie o notă pentru acest client..."
                          rows={3}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </TabsContent>
          </Tabs>
        )}

        {/* Action buttons — only show when in form phase */}
        {(cuiPhase === 'form' || customerType !== 'business' || !!customer) && (
          <div className="flex justify-between pt-4 border-t">
            <div>
              {activeTab !== 'main' && (
                <Button type="button" variant="outline" onClick={handleBack}>
                  Înapoi
                </Button>
              )}
            </div>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Anulează
              </Button>
              {customer && activeTab !== 'lead' && (
                <Button
                  type="button"
                  variant="default"
                  onClick={form.handleSubmit(handleSubmit)}
                  disabled={isSubmitting}
                >
                  <Save className="h-4 w-4 mr-2" />
                  {isSubmitting ? 'Se salvează...' : 'Actualizează'}
                </Button>
              )}
              {activeTab === 'lead' ? (
                <Button
                  key="submit-btn"
                  type="button"
                  onClick={form.handleSubmit(handleSubmit)}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Se salvează...' : customer ? 'Salvează' : 'Adaugă Client'}
                </Button>
              ) : (
                <Button key="continue-btn" type="button" onClick={handleContinue}>
                  Continuă
                </Button>
              )}
            </div>
          </div>
        )}
      </form>
    </Form>
  );

  if (mode === 'page') {
    if (!open) return null;
    return (
      <div className="space-y-6">
        <Button variant="default" size="sm" onClick={() => onOpenChange(false)}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Înapoi la clienți
        </Button>
        <div className="max-w-3xl mx-auto space-y-6">
          <div>
            <h1 className="text-xl font-bold">
              {customer ? 'Editează Client' : 'Adaugă Client Nou'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {customer
                ? `${customer.customer_type === 'business' ? customer.company_name : `${customer.first_name} ${customer.last_name}`}`
                : 'Completează datele pentru a adăuga un client nou.'}
            </p>
          </div>
          {formContent}
        </div>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{customer ? 'Editează Client' : 'Adaugă Client Nou'}</DialogTitle>
        </DialogHeader>
        {formContent}
      </DialogContent>
    </Dialog>
  );
};
