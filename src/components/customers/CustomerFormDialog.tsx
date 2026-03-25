import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronsUpDown,
  Loader2,
  MapPin,
  Pencil,
  Save,
  Search,
  Target,
  Trash2,
  User2,
  X,
} from 'lucide-react';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
import { Tabs, TabsContent } from '@/components/ui/tabs';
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

// localStorage key for remembering the last-used customer type across sessions
const LAST_CUSTOMER_TYPE_KEY = 'crm:last_customer_type';

/** Returns the customer type last selected by the user, defaulting to 'individual'. */
export function getSavedCustomerType(): 'individual' | 'business' {
  try {
    const saved = localStorage.getItem(LAST_CUSTOMER_TYPE_KEY);
    return saved === 'business' ? 'business' : 'individual';
  } catch {
    return 'individual';
  }
}

// Romanian phone validation: 10 digits, starts with 07, 02, 03, or +40
const romanianPhoneRegex = /^(\+40|0)(2|3|7)\d{8}$/;

const customerFormSchema = z
  .object({
    customer_type: z.enum(['individual', 'business']),
    // Individual fields
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    cnp: z.string().optional(),
    cui: z.string().optional(),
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
    representative_position: z.string().optional(),
    representative_cnp: z.string().optional(),
    representative_id_series: z.string().optional(),
    representative_id_number: z.string().optional(),
    representative_id_issued_by: z.string().optional(),
    representative_id_issue_date: z.string().optional(),
    representative_id_expiry_date: z.string().optional(),
    representative_birth_date: z.string().optional(),
    representative_driving_license: z.string().optional(),
    contact_phone: z.string().optional(),
    contact_email: z.string().optional(),
    contact_same_as_representative: z.boolean().default(false),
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
      if (data.cnp && data.cnp.length !== 13) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CNP trebuie să aibă 13 cifre',
          path: ['cnp'],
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
      if (!data.cui || data.cui.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CUI este obligatoriu',
          path: ['cui'],
        });
      } else if (data.cui.length < 2 || data.cui.length > 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CUI trebuie să aibă între 2 și 10 caractere',
          path: ['cui'],
        });
      }
    }
  });

type CustomerFormData = z.infer<typeof customerFormSchema>;

const TABS = ['contact', 'documents', 'marketing'] as const;
type TabValue = (typeof TABS)[number];

const STEPS: { value: TabValue; label: string; sublabel: string }[] = [
  { value: 'contact', label: 'Contact', sublabel: '& Locație' },
  { value: 'documents', label: 'Documente', sublabel: 'și ID' },
  { value: 'marketing', label: 'Marketing', sublabel: '& Note' },
];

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
  const [activeTab, setActiveTab] = useState<TabValue>(
    defaultTab && (TABS as readonly string[]).includes(defaultTab)
      ? (defaultTab as TabValue)
      : 'contact'
  );
  const [countyOpen, setCountyOpen] = useState(false);
  const { profile } = useAuth();

  // Full-bleed: strip main's padding/scrollbar-gutter when in page mode
  useEffect(() => {
    if (mode !== 'page') return;
    const main = document.querySelector('main');
    if (!main) return;
    const origPadding = main.style.padding;
    const origScrollbarGutter = main.style.scrollbarGutter;
    main.style.padding = '0';
    main.style.scrollbarGutter = 'auto';
    return () => {
      main.style.padding = origPadding;
      main.style.scrollbarGutter = origScrollbarGutter;
    };
  }, [mode]);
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
  // Type pre-step: 'select' = type-selection cards; 'form' = actual form
  // Only used in page mode for new customers. Edit/dialog mode always starts at 'form'.
  const [typeStep, setTypeStep] = useState<'select' | 'form'>(
    mode === 'page' && !customer ? 'select' : 'form'
  );
  // Tracks which card is highlighted on the pre-step screen (null = nothing selected)
  const [preStepChoice, setPreStepChoice] = useState<'individual' | 'business' | null>(null);
  // Confirmation dialog for "Schimbă tipul" escape hatch
  const [showTypeChangeConfirm, setShowTypeChangeConfirm] = useState(false);

  const form = useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      customer_type: 'individual',
      first_name: '',
      last_name: '',
      cnp: '',
      cui: '',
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
      representative_position: '',
      representative_cnp: '',
      representative_id_series: '',
      representative_id_number: '',
      representative_id_issued_by: '',
      representative_id_issue_date: '',
      representative_id_expiry_date: '',
      representative_birth_date: '',
      representative_driving_license: '',
      contact_phone: '',
      contact_email: '',
      contact_same_as_representative: false,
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
  const [repCnpStatus, setRepCnpStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [repCnpError, setRepCnpError] = useState('');

  const handleCheckCui = useCallback(async (): Promise<boolean> => {
    const cuiValue = form.getValues('cui') || '';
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
        form.setValue('cui', data.cui, { shouldDirty: true });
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

  // ── Type pre-step handlers (page mode, new customers only) ──────────────

  /** Called when user clicks a type card on the pre-step screen */
  const handleTypeSelect = (type: 'individual' | 'business') => {
    setPreStepChoice(type);
    form.setValue('customer_type', type, { shouldDirty: false });
    try {
      localStorage.setItem(LAST_CUSTOMER_TYPE_KEY, type);
    } catch {
      /* ignore storage errors */
    }
    if (type === 'business') {
      setCuiPhase('cui'); // trigger existing CUI lookup flow
    } else {
      setCuiPhase('form');
    }
    setTypeStep('form');
  };

  /** Called from "Schimbă" badge in sticky header */
  const handleRequestTypeChange = () => {
    if (form.formState.isDirty) {
      setShowTypeChangeConfirm(true);
    } else {
      handleConfirmTypeChange();
    }
  };

  /** Confirmed type change — reset all data and return to pre-step */
  const handleConfirmTypeChange = () => {
    form.reset();
    // Clear saved refs so old CNP/CUI don't restore after reset
    savedCnpRef.current = '';
    savedCuiRef.current = '';
    setShowTypeChangeConfirm(false);
    setTypeStep('select');
    setPreStepChoice(null); // no card pre-selected after reset
    setCuiPhase('form');
    setCuiInput('');
    setCuiCheckStatus('idle');
  };

  useEffect(() => {
    if (open) {
      setActiveTab(
        defaultTab && (TABS as readonly string[]).includes(defaultTab)
          ? (defaultTab as TabValue)
          : 'contact'
      );
      setCuiCheckStatus('idle');
      setCuiInput('');
      savedCnpRef.current = '';
      savedCuiRef.current = '';
      // Type pre-step: new customers in page mode start at type selection
      if (mode === 'page' && !customer) {
        setTypeStep('select');
        setPreStepChoice(null); // no card pre-selected
      } else {
        setTypeStep('form');
        // Only auto-init cuiPhase for dialog/edit mode.
        // In page mode for new customers, handleTypeSelect sets cuiPhase.
        if (!customer && form.getValues('customer_type') === 'business') {
          setCuiPhase('cui');
        } else {
          setCuiPhase('form');
        }
      }
    } else {
      // Reset form on close to prevent stale data when reopening
      form.reset();
    }
  }, [open, customer, form, defaultTab, mode]);

  useEffect(() => {
    if (customer) {
      form.reset({
        customer_type: customer.customer_type as 'individual' | 'business',
        first_name: customer.first_name || '',
        last_name: customer.last_name || '',
        cnp: (customer.customer_type === 'individual' ? customer.cnp : '') || '',
        cui: (customer.customer_type === 'business' ? customer.cui : '') || '',
        id_series: customer.id_series || '',
        id_number: customer.id_number || '',
        id_issued_by: customer.id_issued_by || '',
        id_issue_date: (customer.id_issue_date || '').split('T')[0],
        id_expiry_date: (customer.id_expiry_date || '').split('T')[0],
        company_name: customer.company_name || '',
        legal_form: customer.legal_form || '',
        vat_payer: customer.vat_payer || false,
        bank: customer.bank || '',
        iban: customer.iban || '',
        reg_commerce: customer.reg_commerce || '',
        representative_first_name: customer.representative_first_name || '',
        representative_last_name: customer.representative_last_name || '',
        representative_position: customer.representative_position || '',
        representative_cnp: customer.representative_cnp || '',
        representative_id_series: customer.representative_id_series || '',
        representative_id_number: customer.representative_id_number || '',
        representative_id_issued_by: customer.representative_id_issued_by || '',
        representative_id_issue_date: (customer.representative_id_issue_date || '').split('T')[0],
        representative_id_expiry_date: (customer.representative_id_expiry_date || '').split('T')[0],
        representative_birth_date: (
          ((customer as Record<string, unknown>).representative_birth_date as string) || ''
        ).split('T')[0],
        representative_driving_license:
          ((customer as Record<string, unknown>).representative_driving_license as string) || '',
        contact_phone: ((customer as Record<string, unknown>).contact_phone as string) || '',
        contact_email: ((customer as Record<string, unknown>).contact_email as string) || '',
        contact_same_as_representative: false,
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
        cnp: '',
        cui: '',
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
        representative_position: '',
        representative_cnp: '',
        representative_id_series: '',
        representative_id_number: '',
        representative_id_issued_by: '',
        representative_id_issue_date: '',
        representative_id_expiry_date: '',
        representative_birth_date: '',
        representative_driving_license: '',
        contact_phone: '',
        contact_email: '',
        contact_same_as_representative: false,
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
      setRepCnpStatus('idle');
      setRepCnpError('');
    }
  }, [customer, form]);

  const validateContactTab = async (): Promise<boolean> => {
    const fields: (keyof CustomerFormData)[] = ['email', 'phone', 'city', 'county'];
    if (customerType === 'individual') {
      fields.push('first_name', 'last_name');
    } else {
      fields.push('company_name', 'cui');
    }
    return form.trigger(fields);
  };

  const handleTabChange = async (tab: string) => {
    const target = tab as TabValue;
    const targetIdx = TABS.indexOf(target);
    const currentIdx = TABS.indexOf(activeTab);

    // Going forward — validate contact tab first
    if (targetIdx > currentIdx && currentIdx === 0) {
      if (!(await validateContactTab())) return;
    }
    setActiveTab(target);
    onTabChangeExternal?.(target);
  };

  const handleContinue = async () => {
    if (activeTab === 'contact') {
      if (await validateContactTab()) {
        setActiveTab('documents');
        onTabChangeExternal?.('documents');
      }
    } else if (activeTab === 'documents') {
      setActiveTab('marketing');
      onTabChangeExternal?.('marketing');
    }
  };

  const handleBack = () => {
    if (activeTab === 'documents') {
      setActiveTab('contact');
      onTabChangeExternal?.('contact');
    } else if (activeTab === 'marketing') {
      setActiveTab('documents');
      onTabChangeExternal?.('documents');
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
      gdpr_consent_date: data.gdpr_consent
        ? (customer?.gdpr_consent_date ?? new Date().toISOString())
        : null,
      marketing_consent: data.marketing_consent,
      marketing_consent_date: data.marketing_consent ? new Date().toISOString() : null,
      marketing_consent_channels:
        data.marketing_consent && data.marketing_consent_channels.length > 0
          ? data.marketing_consent_channels
          : null,
      lead_status: data.lead_status || 'nou',
      lead_source: data.lead_source || null,
      notes: customer?.notes || (!customer && data.notes?.trim() ? data.notes.trim() : null),
    } as Omit<CustomerInsert, 'dealership_id' | 'added_by'>;

    if (data.customer_type === 'individual') {
      submitData.first_name = data.first_name || null;
      submitData.last_name = data.last_name || null;
      submitData.cnp = data.cnp || null;
      submitData.cui = null;
      submitData.representative_cnp = null;
      submitData.representative_id_series = null;
      submitData.representative_id_number = null;
      submitData.representative_id_issued_by = null;
      submitData.representative_id_issue_date = null;
      submitData.representative_id_expiry_date = null;
      submitData.id_series = data.id_series || null;
      submitData.id_number = data.id_number || null;
      submitData.id_issued_by = data.id_issued_by || null;
      submitData.id_issue_date = data.id_issue_date || null;
      submitData.id_expiry_date = data.id_expiry_date || null;
      submitData.company_name = null;
      submitData.legal_form = null;
      submitData.vat_payer = false;
      submitData.bank = data.bank || null;
      submitData.iban = data.iban || null;
      submitData.reg_commerce = null;
      submitData.representative_first_name = null;
      submitData.representative_last_name = null;
      submitData.representative_position = null;
      (submitData as Record<string, unknown>).representative_birth_date = null;
      (submitData as Record<string, unknown>).representative_driving_license = null;
      (submitData as Record<string, unknown>).contact_phone = null;
      (submitData as Record<string, unknown>).contact_email = null;
    } else {
      submitData.company_name = data.company_name || null;
      submitData.legal_form = data.legal_form || null;
      submitData.cui = data.cui || null;
      submitData.cnp = null;
      submitData.representative_cnp = data.representative_cnp || null;
      submitData.representative_id_series = data.representative_id_series?.toUpperCase() || null;
      submitData.representative_id_number = data.representative_id_number || null;
      submitData.representative_id_issued_by = data.representative_id_issued_by || null;
      submitData.representative_id_issue_date = data.representative_id_issue_date || null;
      submitData.representative_id_expiry_date = data.representative_id_expiry_date || null;
      submitData.vat_payer = data.vat_payer || false;
      submitData.bank = data.bank || null;
      submitData.iban = data.iban || null;
      submitData.reg_commerce = data.reg_commerce || null;
      submitData.representative_first_name = data.representative_first_name || null;
      submitData.representative_last_name = data.representative_last_name || null;
      submitData.representative_position = data.representative_position || null;
      submitData.first_name = data.first_name || null;
      submitData.last_name = data.last_name || null;
      submitData.id_series = null;
      submitData.id_number = null;
      submitData.id_issued_by = null;
      submitData.id_issue_date = null;
      submitData.id_expiry_date = null;
      (submitData as Record<string, unknown>).representative_birth_date =
        data.representative_birth_date || null;
      (submitData as Record<string, unknown>).representative_driving_license =
        data.representative_driving_license || null;
      (submitData as Record<string, unknown>).contact_phone = data.contact_phone || null;
      (submitData as Record<string, unknown>).contact_email = data.contact_email || null;
    }

    // Check CNP/CUI uniqueness per dealership (only for new customers)
    if (!customer && profile?.dealership_id) {
      const identifier = data.customer_type === 'individual' ? data.cnp : data.cui;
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
        {/* Customer Type Toggle — hidden for new customers in page mode (type chosen at pre-step) */}
        {(mode !== 'page' || !!customer) && (
          <FormField
            control={form.control}
            name="customer_type"
            render={({ field }) => {
              const handleChange = (val: string) => {
                const prevType = field.value;
                field.onChange(val);
                if (prevType === 'individual') {
                  savedCnpRef.current = form.getValues('cnp') || '';
                } else {
                  savedCuiRef.current = form.getValues('cui') || '';
                }
                if (val === 'individual') {
                  form.setValue('cnp', savedCnpRef.current);
                } else {
                  form.setValue('cui', savedCuiRef.current);
                }
                if (val === 'business' && !customer && !savedCuiRef.current) {
                  setCuiPhase('cui');
                } else {
                  setCuiPhase('form');
                }
              };
              return (
                <FormItem>
                  <FormControl>
                    <div className="relative inline-flex p-1 bg-muted rounded-xl">
                      {/* Animated sliding background */}
                      <div
                        className="absolute inset-y-1 w-[calc(50%-4px)] bg-background rounded-lg shadow-sm transition-transform duration-300 ease-out"
                        style={{
                          transform: `translateX(${field.value === 'business' ? 'calc(100% + 8px)' : '0%'})`,
                        }}
                      />
                      {(['individual', 'business'] as const).map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => handleChange(val)}
                          className={cn(
                            'relative z-10 flex items-center gap-2 px-5 py-2 text-sm font-medium transition-colors duration-300 rounded-lg',
                            field.value === val
                              ? 'text-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {val === 'individual' ? (
                            <User2 className="h-4 w-4" />
                          ) : (
                            <Building2 className="h-4 w-4" />
                          )}
                          {val === 'individual' ? 'Persoană Fizică' : 'Persoană Juridică'}
                        </button>
                      ))}
                    </div>
                  </FormControl>
                </FormItem>
              );
            }}
          />
        )}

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
                      form.setValue('cui', cuiInput.trim());
                      handleCheckCui().then((found) => setCuiPhase(found ? 'form' : 'cui'));
                    }
                  }
                }}
                disabled={cuiCheckStatus === 'loading'}
                className="text-center text-lg h-12"
                autoFocus
              />
            </div>

            {/* Skeleton loading while fetching ANAF */}
            {cuiCheckStatus === 'loading' && (
              <div className="space-y-3 animate-in fade-in duration-300">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Se preiau date de la ANAF...
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-10 rounded-lg bg-muted animate-pulse" />
                  ))}
                </div>
              </div>
            )}

            {cuiCheckStatus === 'valid' && (
              <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-500 animate-in slide-in-from-top-2 duration-300">
                <Check className="h-4 w-4" />
                Datele firmei au fost completate automat
              </div>
            )}

            <Button
              type="button"
              className="w-full h-11"
              disabled={cuiCheckStatus === 'loading' || !cuiInput.trim()}
              onClick={() => {
                form.setValue('cui', cuiInput.trim());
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
          <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
            {/* Step Indicator */}
            <div className="flex items-start justify-between mb-2">
              {STEPS.map((step, idx) => {
                const stepIdx = TABS.indexOf(step.value);
                const currentIdx = TABS.indexOf(activeTab);
                const isCompleted = stepIdx < currentIdx;
                const isActive = stepIdx === currentIdx;
                return (
                  <Fragment key={step.value}>
                    <button
                      type="button"
                      onClick={() => handleTabChange(step.value)}
                      className="flex flex-col items-center gap-1.5 min-w-[64px]"
                    >
                      <div
                        className={cn(
                          'w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200',
                          isCompleted && 'bg-primary text-primary-foreground',
                          isActive &&
                            'bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2 ring-offset-background',
                          !isCompleted && !isActive && 'bg-muted text-muted-foreground'
                        )}
                      >
                        {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </div>
                      <p
                        className={cn(
                          'text-xs transition-colors text-center',
                          isActive
                            ? 'text-foreground font-semibold'
                            : 'text-muted-foreground font-medium'
                        )}
                      >
                        {step.label} {step.sublabel}
                      </p>
                    </button>
                    {idx < STEPS.length - 1 && (
                      <div
                        className={cn(
                          'flex-1 h-px mt-4 mx-3 transition-colors duration-300',
                          stepIdx < currentIdx ? 'bg-primary' : 'bg-border'
                        )}
                      />
                    )}
                  </Fragment>
                );
              })}
            </div>

            {/* Contact & Locație Tab */}
            <TabsContent value="contact" className="space-y-5 mt-4">
              {/* PF Section */}
              {customerType === 'individual' ? (
                <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                  <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <User2 className="h-4 w-4 text-primary" />
                    Persoană Fizică
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="first_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Prenume *</FormLabel>
                          <FormControl>
                            <Input {...field} className="h-10 text-sm" placeholder="Ion" />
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
                          <FormLabel className="text-xs">Nume *</FormLabel>
                          <FormControl>
                            <Input {...field} className="h-10 text-sm" placeholder="Popescu" />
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
                          <FormLabel className="text-xs">Email *</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              className="h-10 text-sm"
                              type="email"
                              placeholder="ion@email.com"
                            />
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
                          <FormLabel className="text-xs">Telefon *</FormLabel>
                          <FormControl>
                            <Input {...field} className="h-10 text-sm" placeholder="0740123456" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              ) : (
                /* PJ Section */
                <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                  <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" />
                    Persoană Juridică
                  </p>
                  <FormField
                    control={form.control}
                    name="company_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Denumire Firmă *</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            className="h-10 text-sm"
                            placeholder="Auto Service SRL"
                          />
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
                          <FormLabel className="text-xs">Formă Juridică</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger className="h-10 text-sm">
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
                      name="cui"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">CUI *</FormLabel>
                          <FormControl>
                            <Input {...field} className="h-10 text-sm" placeholder="RO12345678" />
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
                          <FormLabel className="text-xs">Email *</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              className="h-10 text-sm"
                              type="email"
                              placeholder="office@firma.ro"
                            />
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
                          <FormLabel className="text-xs">Telefon *</FormLabel>
                          <FormControl>
                            <Input {...field} className="h-10 text-sm" placeholder="0740123456" />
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
                        <FormLabel className="text-xs">Nr. Reg. Comerțului</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="J40/1234/2026" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="vat_payer"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border border-border/60 p-3 bg-background">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <FormLabel className="font-medium leading-none cursor-pointer select-none text-sm">
                          Plătitor TVA
                        </FormLabel>
                      </FormItem>
                    )}
                  />
                </div>
              )}

              {/* Address Section */}
              <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-primary" />
                  Adresă
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="city"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Oraș *" />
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
                        <Popover open={countyOpen} onOpenChange={setCountyOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                type="button"
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  'w-full h-8 text-sm justify-between font-normal',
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
                <div className="grid grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="street"
                    render={({ field }) => (
                      <FormItem className="col-span-3">
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Stradă" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="street_number"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Nr." />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="grid grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="building"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Bloc" />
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
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Sc." />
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
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Etaj" />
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
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Ap." />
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
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Cod Poștal" />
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
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Țară" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Lead Section */}
              <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Target className="h-4 w-4 text-primary" />
                  Lead
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="lead_source"
                    render={({ field }) => (
                      <FormItem>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-10 text-sm">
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
                  <FormField
                    control={form.control}
                    name="lead_status"
                    render={({ field }) => (
                      <FormItem>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-10 text-sm">
                              <SelectValue placeholder="Selectează status" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {CUSTOMER_STATUSES.map((s) => (
                              <SelectItem key={s.value} value={s.value}>
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* GDPR Consent */}
              <FormField
                control={form.control}
                name="gdpr_consent"
                render={({ field }) => (
                  <FormItem>
                    <label
                      className={`block rounded-lg border cursor-pointer transition-colors ${gdprConsent ? 'border-green-500 bg-green-500/5 dark:border-green-700' : 'border-border/50 bg-muted/20 hover:bg-muted/40'} p-4`}
                    >
                      <div className="flex items-start space-x-3">
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          className="mt-0.5"
                        />
                        <div className="space-y-1">
                          <span className="text-sm font-medium leading-tight">
                            Consimțământ prelucrare date (GDPR)
                          </span>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            Clientul a acceptat prelucrarea datelor personale conform Regulamentului
                            (UE) 2016/679.
                          </p>
                          {gdprConsent && (
                            <p className="text-xs text-green-600 dark:text-green-400 font-medium">
                              Acord dat la:{' '}
                              {customer?.gdpr_consent_date
                                ? safeFormatDate(customer.gdpr_consent_date, 'dd MMMM yyyy')
                                : safeFormatDate(new Date().toISOString(), 'dd MMMM yyyy')}
                            </p>
                          )}
                        </div>
                      </div>
                    </label>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </TabsContent>

            {/* Documente Tab */}
            <TabsContent value="documents" className="space-y-4 mt-4">
              {customerType === 'individual' ? (
                <>
                  <FormField
                    control={form.control}
                    name="cnp"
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
                            className="h-9 text-sm"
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
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="id_series"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Serie CI</FormLabel>
                          <FormControl>
                            <Input {...field} className="h-9 text-sm" placeholder="CJ" />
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
                            <Input {...field} className="h-9 text-sm" placeholder="123456" />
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
                            <Input
                              {...field}
                              className="h-9 text-sm"
                              placeholder="ex: SPCLEP Brașov"
                            />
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
                            <Input {...field} className="h-9 text-sm" type="date" />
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
                            <Input {...field} className="h-9 text-sm" type="date" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="driving_license_number"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nr. Permis Auto</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-9 text-sm" placeholder="B-123456" />
                        </FormControl>
                        <FormMessage />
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
                            <Input {...field} className="h-9 text-sm" placeholder="BCR" />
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
                            <Input
                              {...field}
                              className="h-9 text-sm"
                              placeholder="RO49AAAA1B31007593840000"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="bank"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bancă</FormLabel>
                          <FormControl>
                            <Input {...field} className="h-9 text-sm" placeholder="BCR" />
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
                          <FormLabel>IBAN firmă</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              className="h-9 text-sm"
                              placeholder="RO49AAAA1B31007593840000"
                            />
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
                            <Input {...field} className="h-9 text-sm" placeholder="Ion" />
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
                            <Input {...field} className="h-9 text-sm" placeholder="Popescu" />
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
                            <Input {...field} className="h-9 text-sm" placeholder="Administrator" />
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
                          <div className="flex items-center gap-1.5">
                            <FormLabel>CNP Reprezentant</FormLabel>
                            {repCnpStatus === 'valid' && (
                              <Check className="h-3.5 w-3.5 text-green-600" />
                            )}
                            {repCnpStatus === 'invalid' && (
                              <X className="h-3.5 w-3.5 text-red-500" />
                            )}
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
                            className="h-9 text-sm"
                            placeholder="1850612123456"
                            maxLength={13}
                            onBlur={(e) => {
                              field.onBlur();
                              const val = e.target.value;
                              if (!val || val.length !== 13) {
                                setRepCnpStatus('idle');
                                setRepCnpError('');
                                return;
                              }
                              const result = validateCnp(val);
                              if (result.valid) {
                                setRepCnpStatus('valid');
                                setRepCnpError('');
                                if (
                                  result.birthDate &&
                                  !form.getValues('representative_birth_date')
                                ) {
                                  const bd = result.birthDate;
                                  const yyyy = bd.getFullYear();
                                  const mm = String(bd.getMonth() + 1).padStart(2, '0');
                                  const dd = String(bd.getDate()).padStart(2, '0');
                                  form.setValue(
                                    'representative_birth_date',
                                    `${yyyy}-${mm}-${dd}`,
                                    {
                                      shouldDirty: true,
                                    }
                                  );
                                }
                              } else {
                                setRepCnpStatus('invalid');
                                setRepCnpError(result.error || 'CNP invalid');
                              }
                            }}
                          />
                        </FormControl>
                        {repCnpStatus === 'invalid' && repCnpError && (
                          <p className="text-xs text-red-500">{repCnpError}</p>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="representative_birth_date"
                    render={({ field }) => (
                      <FormItem className="min-w-0 overflow-hidden">
                        <FormLabel>Data Naștere Reprezentant</FormLabel>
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
                              className="h-9 text-sm"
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
                              className="h-9 text-sm"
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
                            <Input
                              {...field}
                              className="h-9 text-sm"
                              placeholder="ex: SPCLEP Brașov"
                            />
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
                            <Input {...field} className="h-9 text-sm" type="date" />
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
                            <Input {...field} className="h-9 text-sm" type="date" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="representative_driving_license"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nr. Permis Auto Reprezentant</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-9 text-sm" placeholder="B-123456" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <p className="text-xs font-medium text-muted-foreground pt-2 border-t">
                    Persoană de Contact
                  </p>
                  <FormField
                    control={form.control}
                    name="contact_same_as_representative"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 bg-background">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(checked) => {
                              field.onChange(checked);
                              if (checked) {
                                form.setValue(
                                  'first_name',
                                  form.getValues('representative_first_name'),
                                  { shouldDirty: true }
                                );
                                form.setValue(
                                  'last_name',
                                  form.getValues('representative_last_name'),
                                  { shouldDirty: true }
                                );
                              }
                            }}
                          />
                        </FormControl>
                        <FormLabel className="font-medium leading-none cursor-pointer select-none">
                          Aceeași cu reprezentantul legal
                        </FormLabel>
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="first_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Prenume</FormLabel>
                          <FormControl>
                            <Input {...field} className="h-9 text-sm" placeholder="Alexandru" />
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
                            <Input {...field} className="h-9 text-sm" placeholder="Marin" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="contact_phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Telefon Contact</FormLabel>
                          <FormControl>
                            <Input {...field} className="h-9 text-sm" placeholder="0740123456" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="contact_email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email Contact</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              className="h-9 text-sm"
                              type="email"
                              placeholder="contact@firma.ro"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </>
              )}
            </TabsContent>

            {/* Marketing & Note Tab */}
            <TabsContent value="marketing" className="space-y-4 mt-4">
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
              {activeTab !== 'contact' && (
                <Button type="button" variant="outline" onClick={handleBack}>
                  Înapoi
                </Button>
              )}
            </div>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Anulează
              </Button>
              {customer && activeTab !== 'marketing' && (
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
              {activeTab === 'marketing' ? (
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
      <div>
        {/* ── STICKY PAGE HEADER ── */}
        <div className="sticky top-0 z-10 bg-red-500 text-white px-3 md:px-6 py-2.5 border-b border-red-600 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="flex items-center gap-1.5 text-white/80 hover:text-white transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">Clienți</span>
            </button>
            <span className="text-white/50 hidden xs:inline">/</span>
            <span className="font-medium text-white truncate">
              {customer ? 'Editează Client' : 'Adaugă Client Nou'}
            </span>
          </div>

          {/* Type badge — visible only in form step for new customers */}
          {typeStep === 'form' && !customer && (
            <button
              type="button"
              onClick={handleRequestTypeChange}
              className="flex items-center gap-1.5 text-xs text-white/80 hover:text-white transition-colors border border-white/30 hover:border-white/60 rounded-md px-2 py-1 shrink-0"
              title="Schimbă tipul clientului"
            >
              {customerType === 'individual' ? (
                <User2 className="h-3 w-3" />
              ) : (
                <Building2 className="h-3 w-3" />
              )}
              <span className="font-medium">{customerType === 'individual' ? 'PF' : 'PJ'}</span>
              <span className="text-white/50 hidden sm:inline">· Schimbă</span>
            </button>
          )}
        </div>

        {/* ── TYPE SELECTION PRE-STEP ── */}
        {typeStep === 'select' && (
          <div className="px-4 md:px-6 pt-10 pb-10 min-h-[60vh] flex items-start justify-center">
            <div className="w-full max-w-lg space-y-8">
              <div className="text-center space-y-2">
                <h2 className="text-xl font-semibold text-foreground">Ce tip de client adaugi?</h2>
                <p className="text-sm text-muted-foreground">
                  Tipul determină câmpurile și documentele necesare.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Individual card */}
                <button
                  type="button"
                  onClick={() => handleTypeSelect('individual')}
                  className={cn(
                    'flex flex-col items-center gap-3 rounded-xl border-2 p-6 transition-all hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    preStepChoice === 'individual'
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-card'
                  )}
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                    <User2 className="h-7 w-7 text-primary" />
                  </div>
                  <div className="text-center space-y-1">
                    <p className="font-semibold text-foreground">Persoană Fizică</p>
                    <p className="text-xs text-muted-foreground">CNP, CI, date personale</p>
                  </div>
                </button>

                {/* Business card */}
                <button
                  type="button"
                  onClick={() => handleTypeSelect('business')}
                  className={cn(
                    'flex flex-col items-center gap-3 rounded-xl border-2 p-6 transition-all hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    preStepChoice === 'business'
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-card'
                  )}
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                    <Building2 className="h-7 w-7 text-primary" />
                  </div>
                  <div className="text-center space-y-1">
                    <p className="font-semibold text-foreground">Persoană Juridică</p>
                    <p className="text-xs text-muted-foreground">CUI, J, reprezentant legal</p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── FORM STEP ── */}
        {typeStep === 'form' && (
          <div className="px-3 md:px-6 pt-6 pb-6">
            <div className="max-w-3xl mx-auto">{formContent}</div>
          </div>
        )}

        {/* ── TYPE CHANGE CONFIRMATION ── */}
        <AlertDialog open={showTypeChangeConfirm} onOpenChange={setShowTypeChangeConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Schimbă tipul clientului?</AlertDialogTitle>
              <AlertDialogDescription>
                Datele introduse vor fi șterse. Această acțiune nu poate fi anulată.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Anulează</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmTypeChange}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Schimbă tipul
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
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
