import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Building2,
  Car,
  Check,
  ChevronsUpDown,
  CreditCard,
  Fingerprint,
  Landmark,
  Loader2,
  MapPin,
  Megaphone,
  NotebookPen,
  Pencil,
  Phone,
  ShieldCheck,
  Save,
  Search,
  Target,
  Trash2,
  User2,
  UserCheck,
  X,
} from 'lucide-react';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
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
    // Vehicle interest
    model_interes: z.string().optional(),
    buget: z.coerce.number().optional(),
    tip_finantare: z.string().optional(),
    trade_in: z.boolean().default(false),
    trade_in_descriere: z.string().optional(),
    competitor: z.string().optional(),
    data_estimata_cumparare: z.string().optional(),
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
      } else if (data.cnp && data.cnp.length === 13) {
        const result = validateCnp(data.cnp);
        if (!result.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: result.error || 'CNP invalid',
            path: ['cnp'],
          });
        }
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
      } else if (!validateCuiFormat(data.cui.trim())) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Format CUI invalid', path: ['cui'] });
      }
      // Representative CNP validation
      if (data.representative_cnp && data.representative_cnp.length === 13) {
        const result = validateCnp(data.representative_cnp);
        if (!result.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: result.error || 'CNP reprezentant invalid',
            path: ['representative_cnp'],
          });
        }
      }
    }
    // IBAN validation (both PF and PJ)
    if (data.iban && data.iban.trim()) {
      const ibanClean = data.iban.trim().toUpperCase().replace(/\s/g, '');
      if (!/^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(ibanClean)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'IBAN invalid. Format: RO49AAAA1B31007593840000',
          path: ['iban'],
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
  defaultType?: 'individual' | 'business';
  onTabChange?: (tab: string) => void;
  onTypeChange?: (type: string) => void;
}

export const CustomerFormDialog = ({
  open,
  onOpenChange,
  customer,
  onSubmit,
  isSubmitting,
  mode = 'dialog',
  defaultTab,
  defaultType,
  onTabChange: onTabChangeExternal,
  onTypeChange: onTypeChangeExternal,
}: CustomerFormDialogProps) => {
  const [activeTab, setActiveTab] = useState<TabValue>(
    defaultTab && (TABS as readonly string[]).includes(defaultTab)
      ? (defaultTab as TabValue)
      : 'contact'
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
  // Type pre-step: 'select' = type-selection cards; 'form' = actual form
  // Only used in page mode for new customers. Edit/dialog mode always starts at 'form'.
  const [typeStep, setTypeStep] = useState<'select' | 'form'>(
    mode === 'page' && !customer ? 'select' : 'form'
  );
  // Tracks which card is highlighted on the pre-step screen (null = nothing selected)
  const [preStepChoice, setPreStepChoice] = useState<'individual' | 'business' | null>(null);
  // Confirmation dialog for "Schimbă tipul" escape hatch
  const [showTypeChangeConfirm, setShowTypeChangeConfirm] = useState(false);
  // Confirmation dialog for closing with dirty data
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  // Confirmation dialog for duplicate CNP/CUI
  const [showDuplicateConfirm, setShowDuplicateConfirm] = useState(false);
  const [duplicateMessage, setDuplicateMessage] = useState('');
  const duplicateResolveRef = useRef<((confirmed: boolean) => void) | null>(null);
  // Confirmation dialog for deleting a note
  const [showDeleteNoteConfirm, setShowDeleteNoteConfirm] = useState(false);
  const [deleteNoteId, setDeleteNoteId] = useState<string | null>(null);

  const form = useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      customer_type: defaultType || getSavedCustomerType(),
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
      model_interes: '',
      buget: undefined,
      tip_finantare: '',
      trade_in: false,
      trade_in_descriere: '',
      competitor: '',
      data_estimata_cumparare: '',
    },
  });

  const [cnpStatus, setCnpStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [cnpError, setCnpError] = useState('');
  const [repCnpStatus, setRepCnpStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [repCnpError, setRepCnpError] = useState('');
  const lastCuiLookupRef = useRef<number>(0);

  const handleCheckCui = useCallback(async (): Promise<boolean> => {
    const now = Date.now();
    if (now - lastCuiLookupRef.current < 3000) {
      toast.error('Așteptați câteva secunde între căutări');
      return false;
    }
    lastCuiLookupRef.current = now;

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
    // Set type in URL but don't set tab yet — CUI lookup comes first for business
    onTypeChangeExternal?.(type);
    if (type !== 'business') {
      onTabChangeExternal?.('contact');
    }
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
    // Clear URL params — back to clean /customers/new
    onTypeChangeExternal?.('');
  };

  /** Intercept close — confirm if form is dirty */
  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && form.formState.isDirty) {
      setShowCloseConfirm(true);
    } else {
      onOpenChange(newOpen);
    }
  };

  // Effect 1: Initialize on open/close — NO defaultTab in deps to prevent reset on tab navigation
  useEffect(() => {
    if (open) {
      setCuiCheckStatus('idle');
      setCuiInput('');
      savedCnpRef.current = '';
      savedCuiRef.current = '';
      // Type pre-step: new customers in page mode start at type selection
      // Skip pre-step if defaultType is provided via URL params
      if (mode === 'page' && !customer && !defaultType) {
        setTypeStep('select');
        setPreStepChoice(null);
      } else if (mode === 'page' && !customer && defaultType) {
        // URL has ?type= — go directly to form (or CUI lookup for business)
        setTypeStep('form');
        form.setValue('customer_type', defaultType, { shouldDirty: false });
        if (defaultType === 'business') {
          setCuiPhase('cui');
        } else {
          setCuiPhase('form');
        }
      } else {
        setTypeStep('form');
        if (!customer && form.getValues('customer_type') === 'business') {
          setCuiPhase('cui');
        } else {
          setCuiPhase('form');
        }
      }
    } else {
      form.reset();
    }
  }, [open, customer, mode]);

  // Effect 2: Sync activeTab with URL tab param only
  useEffect(() => {
    if (open && defaultTab && (TABS as readonly string[]).includes(defaultTab)) {
      setActiveTab(defaultTab as TabValue);
    }
  }, [defaultTab, open]);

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
        model_interes: ((customer as Record<string, unknown>).model_interes as string) || '',
        buget: ((customer as Record<string, unknown>).buget as number) || undefined,
        tip_finantare: ((customer as Record<string, unknown>).tip_finantare as string) || '',
        trade_in: ((customer as Record<string, unknown>).trade_in as boolean) || false,
        trade_in_descriere:
          ((customer as Record<string, unknown>).trade_in_descriere as string) || '',
        competitor: ((customer as Record<string, unknown>).competitor as string) || '',
        data_estimata_cumparare:
          ((customer as Record<string, unknown>).data_estimata_cumparare as string) || '',
      });
    } else {
      form.reset({
        customer_type: defaultType || getSavedCustomerType(),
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
        model_interes: '',
        buget: undefined,
        tip_finantare: '',
        trade_in: false,
        trade_in_descriere: '',
        competitor: '',
        data_estimata_cumparare: '',
      });
      setCnpStatus('idle');
      setCnpError('');
      setRepCnpStatus('idle');
      setRepCnpError('');
    }
  }, [customer, form]);

  // Reactive sync: when checkbox is checked, keep contact fields in sync with representative fields
  const contactSameAsRep = form.watch('contact_same_as_representative');
  const repFirstName = form.watch('representative_first_name');
  const repLastName = form.watch('representative_last_name');

  useEffect(() => {
    if (contactSameAsRep) {
      form.setValue('first_name', repFirstName || '', { shouldDirty: true });
      form.setValue('last_name', repLastName || '', { shouldDirty: true });
    }
  }, [contactSameAsRep, repFirstName, repLastName, form]);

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
      marketing_consent_date: data.marketing_consent
        ? (customer?.marketing_consent_date ?? new Date().toISOString())
        : null,
      marketing_consent_channels:
        data.marketing_consent && data.marketing_consent_channels.length > 0
          ? data.marketing_consent_channels
          : null,
      lead_status: data.lead_status || 'nou',
      lead_source: data.lead_source || null,
      notes: !customer && data.notes?.trim() ? data.notes.trim() : null,
    } as Record<string, unknown> as Omit<CustomerInsert, 'dealership_id' | 'added_by'>;

    // Vehicle interest fields
    (submitData as Record<string, unknown>).model_interes = data.model_interes?.trim() || null;
    (submitData as Record<string, unknown>).buget = data.buget || null;
    (submitData as Record<string, unknown>).tip_finantare = data.tip_finantare || null;
    (submitData as Record<string, unknown>).trade_in = data.trade_in || false;
    (submitData as Record<string, unknown>).trade_in_descriere = data.trade_in
      ? data.trade_in_descriere?.trim() || null
      : null;
    (submitData as Record<string, unknown>).competitor = data.competitor?.trim() || null;
    (submitData as Record<string, unknown>).data_estimata_cumparare =
      data.data_estimata_cumparare || null;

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
          const userConfirmed = await new Promise<boolean>((resolve) => {
            setDuplicateMessage(
              `Există deja un client cu acest ${column.toUpperCase()}: "${name}". Vrei să continui cu adăugarea?`
            );
            duplicateResolveRef.current = resolve;
            setShowDuplicateConfirm(true);
          });
          if (!userConfirmed) return;
        }
      }
    }

    await onSubmit(submitData);
    onOpenChange(false);
  };

  const formContent = (
    <Form {...form}>
      <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
        {/* Customer Type Toggle — only for dialog mode add (page mode uses breadcrumb pill) */}
        {!customer && mode !== 'page' && (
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
          <div className="pt-6 pb-10 min-h-[50vh] flex items-start justify-center">
            <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-sm space-y-5">
              {/* Header */}
              <div className="flex items-start gap-3">
                <div className="mt-0.5 w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                  <Building2 className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold leading-tight">Introduceți CUI-ul firmei</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    pentru autocompletare câmpuri
                  </p>
                </div>
              </div>

              {/* Auto-fill preview chips */}
              <div className="flex flex-wrap gap-1.5">
                {['Denumire', 'Reg. Comerț', 'Adresă', 'Localitate', 'Județ', 'TVA'].map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground"
                  >
                    {f}
                  </span>
                ))}
              </div>

              {/* Search input dock */}
              <div className="space-y-2">
                <div className="relative flex items-center rounded-md border border-border bg-background transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-0">
                  <div className="pl-3 shrink-0">
                    {cuiCheckStatus === 'loading' ? (
                      <Loader2 className="h-4 w-4 text-muted-foreground animate-spin" />
                    ) : (
                      <Search className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                  <input
                    id="cui_lookup"
                    type="text"
                    placeholder="RO12345678 sau 12345678"
                    value={cuiInput}
                    onChange={(e) => setCuiInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && cuiCheckStatus !== 'loading') {
                        e.preventDefault();
                        if (cuiInput.trim()) {
                          form.setValue('cui', cuiInput.trim());
                          handleCheckCui().then((found) => {
                            setCuiPhase(found ? 'form' : 'cui');
                            if (found) {
                              setActiveTab('contact');
                              onTabChangeExternal?.('contact');
                            }
                          });
                        }
                      }
                    }}
                    disabled={cuiCheckStatus === 'loading'}
                    className="h-9 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
                    autoFocus
                  />
                  {cuiInput && (
                    <button
                      type="button"
                      onClick={() => setCuiInput('')}
                      className="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      tabIndex={-1}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {cuiCheckStatus === 'invalid' && (
                  <p className="text-xs text-destructive animate-in fade-in duration-200">
                    CUI invalid sau firma negăsită în ANAF
                  </p>
                )}
                {cuiCheckStatus === 'valid' && (
                  <p className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-500 animate-in fade-in duration-200">
                    <Check className="h-3.5 w-3.5" />
                    Câmpuri completate automat
                  </p>
                )}
              </div>

              {/* Actions */}
              <div className="space-y-2">
                <Button
                  type="button"
                  className="w-full h-9 text-sm"
                  disabled={cuiCheckStatus === 'loading' || !cuiInput.trim()}
                  onClick={() => {
                    form.setValue('cui', cuiInput.trim());
                    handleCheckCui().then((found) => {
                      setCuiPhase(found ? 'form' : 'cui');
                      if (found) {
                        setActiveTab('contact');
                        onTabChangeExternal?.('contact');
                      }
                    });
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
                      Caută și completează
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="link"
                  onClick={() => {
                    setCuiPhase('form');
                    setActiveTab('contact');
                    onTabChangeExternal?.('contact');
                  }}
                  className="w-full text-xs text-muted-foreground hover:text-foreground h-auto py-1"
                >
                  Completează manual →
                </Button>
              </div>
            </div>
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
                            <Input
                              {...field}
                              className="h-10 text-sm"
                              placeholder="RO12345678"
                              autoComplete="off"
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
                        <FormLabel className="text-xs">Oraș *</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Cluj-Napoca" />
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
                        <FormLabel className="text-xs">Județ *</FormLabel>
                        <Popover open={countyOpen} onOpenChange={setCountyOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                type="button"
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  'w-full h-10 text-sm justify-between font-normal',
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
                        <FormLabel className="text-xs">Stradă</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            className="h-10 text-sm"
                            placeholder="Str. Mihai Eminescu"
                          />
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
                        <FormLabel className="text-xs">Nr.</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="12" />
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
                        <FormLabel className="text-xs">Bloc</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="A1" />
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
                        <FormLabel className="text-xs">Scară</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="1" />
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
                        <FormLabel className="text-xs">Etaj</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="3" />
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
                        <FormLabel className="text-xs">Apartament</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="12" />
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
                        <FormLabel className="text-xs">Cod Poștal</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="400001" />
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
                        <FormLabel className="text-xs">Țară</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-10 text-sm" placeholder="Romania" />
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
                        <FormLabel className="text-xs">Sursă Lead</FormLabel>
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
                        <FormLabel className="text-xs">Status Lead</FormLabel>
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

              {/* Interes Vehicul */}
              <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Car className="h-4 w-4 text-primary" />
                  Interes Vehicul
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="model_interes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Model interes</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            className="h-10 text-sm"
                            placeholder="ex: Dacia Duster 2024"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="buget"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Buget (RON)</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            className="h-10 text-sm"
                            placeholder="ex: 15000"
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
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="tip_finantare"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Tip finanțare</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-10 text-sm">
                              <SelectValue placeholder="Selectează..." />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="cash">Cash</SelectItem>
                            <SelectItem value="leasing">Leasing</SelectItem>
                            <SelectItem value="credit_auto">Credit Auto</SelectItem>
                            <SelectItem value="rate_dealer">Rate Dealer</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="data_estimata_cumparare"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Data estimată cumpărare</FormLabel>
                        <FormControl>
                          <Input {...field} type="date" className="h-10 text-sm" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="competitor"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Competitor</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            className="h-10 text-sm"
                            placeholder="alt dealer/ofertă"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="trade_in"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-transparent select-none">Trade-in</FormLabel>
                        <label
                          className={`flex items-center gap-3 rounded-md border h-10 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-white shadow-sm dark:bg-background dark:border-foreground/60' : 'border-border/60 bg-white hover:border-border hover:bg-muted/20 dark:bg-background dark:hover:bg-muted/30'}`}
                        >
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                          <span className="text-sm leading-none">
                            Clientul are vehicul de dat la schimb
                          </span>
                        </label>
                      </FormItem>
                    )}
                  />
                </div>
                {form.watch('trade_in') && (
                  <FormField
                    control={form.control}
                    name="trade_in_descriere"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Descriere trade-in</FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            className="text-sm min-h-[56px] resize-none"
                            placeholder="ex: Dacia Logan 2018, 80.000 km, stare bună"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>

              {/* GDPR Consent */}
              <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Protecția Datelor (GDPR)
                </p>
                <FormField
                  control={form.control}
                  name="gdpr_consent"
                  render={({ field }) => (
                    <FormItem>
                      <label
                        className={`block rounded-md border cursor-pointer transition-all p-4 ${gdprConsent ? 'border-foreground/80 bg-white shadow-sm dark:bg-background dark:border-foreground/60' : 'border-border/60 bg-white hover:border-border hover:bg-muted/20 dark:bg-background dark:hover:bg-muted/30'}`}
                      >
                        <div className="flex items-start space-x-3">
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            className="mt-0.5"
                          />
                          <div className="space-y-1">
                            <span className="text-sm font-medium leading-tight">
                              Consimțământ prelucrare date
                            </span>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                              Clientul acceptă prelucrarea datelor personale (inclusiv CNP, conform
                              Legii 190/2018) în scopul gestionării relației comerciale, ofertării
                              de vehicule și servicii post-vânzare. Consimțământul poate fi retras
                              oricând.
                            </p>
                            {gdprConsent && (
                              <p className="text-xs text-green-600 dark:text-green-400 font-medium flex items-center gap-1 mt-1">
                                <Check className="h-3 w-3" />
                                {customer?.gdpr_consent_date
                                  ? `Acord valabil din ${safeFormatDate(customer.gdpr_consent_date, 'dd MMMM yyyy')}`
                                  : 'Consimțământ acordat — se salvează la creare'}
                              </p>
                            )}
                          </div>
                        </div>
                      </label>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </TabsContent>

            {/* Documente Tab */}
            <TabsContent value="documents" className="space-y-5 mt-4">
              {customerType === 'individual' ? (
                <>
                  {/* Card: Date de Identificare */}
                  <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Fingerprint className="h-4 w-4 text-primary" />
                      Date de Identificare
                    </p>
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
                              {cnpStatus === 'invalid' && (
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
                              onChange={(e) => {
                                field.onChange(e);
                                const val = e.target.value;
                                if (!val || val.length !== 13) {
                                  setCnpStatus('idle');
                                  setCnpError('');
                                  if (val.length < 13) {
                                    form.setValue('birth_date', '', { shouldDirty: true });
                                  }
                                }
                              }}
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
                                  if (result.birthDate) {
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
                  </div>

                  {/* Card: Carte de Identitate */}
                  <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-primary" />
                      Carte de Identitate
                    </p>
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
                  </div>

                  {/* Card: Permis și Date Bancare */}
                  <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-primary" />
                      Permis și Date Bancare
                    </p>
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
                  </div>
                </>
              ) : (
                <>
                  {/* Card: Date Bancare Firmă */}
                  <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-primary" />
                      Date Bancare
                    </p>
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
                  </div>

                  {/* Card: Reprezentant Legal */}
                  <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-primary" />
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
                              <Input
                                {...field}
                                className="h-9 text-sm"
                                placeholder="Administrator"
                              />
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
                  </div>

                  {/* Card: Persoană de Contact */}
                  <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Phone className="h-4 w-4 text-primary" />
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
                                    form.getValues('representative_first_name') || '',
                                    { shouldDirty: true }
                                  );
                                  form.setValue(
                                    'last_name',
                                    form.getValues('representative_last_name') || '',
                                    { shouldDirty: true }
                                  );
                                  form.setValue(
                                    'contact_phone',
                                    form.getValues('contact_phone') || '',
                                    { shouldDirty: true }
                                  );
                                  form.setValue(
                                    'contact_email',
                                    form.getValues('contact_email') || '',
                                    { shouldDirty: true }
                                  );
                                } else {
                                  form.setValue('first_name', '', { shouldDirty: true });
                                  form.setValue('last_name', '', { shouldDirty: true });
                                  form.setValue('contact_phone', '', { shouldDirty: true });
                                  form.setValue('contact_email', '', { shouldDirty: true });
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
                              <Input
                                {...field}
                                className="h-9 text-sm"
                                placeholder="Alexandru"
                                disabled={form.watch('contact_same_as_representative')}
                              />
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
                              <Input
                                {...field}
                                className="h-9 text-sm"
                                placeholder="Marin"
                                disabled={form.watch('contact_same_as_representative')}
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
                        name="contact_phone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Telefon Contact</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                className="h-9 text-sm"
                                placeholder="0740123456"
                                disabled={form.watch('contact_same_as_representative')}
                              />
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
                                disabled={form.watch('contact_same_as_representative')}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                </>
              )}
            </TabsContent>

            {/* Marketing & Note Tab */}
            <TabsContent value="marketing" className="space-y-5 mt-4">
              {/* Card: Preferințe Marketing */}
              <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-primary" />
                  Preferințe Marketing
                </p>
                <FormField
                  control={form.control}
                  name="marketing_consent"
                  render={({ field }) => (
                    <FormItem>
                      <label
                        className={`block rounded-md border p-4 cursor-pointer transition-all ${marketingConsent ? 'border-foreground/80 bg-white shadow-sm dark:bg-background dark:border-foreground/60' : 'border-border/60 bg-white hover:border-border hover:bg-muted/20 dark:bg-background dark:hover:bg-muted/30'}`}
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

              {/* Card: Notițe — only for ADD (edit uses detail page Notes tab) */}
              {!customer && (
                <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
                  <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <NotebookPen className="h-4 w-4 text-primary" />
                    Notițe
                  </p>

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
                                      onClick={() => {
                                        setDeleteNoteId(note.id);
                                        setShowDeleteNoteConfirm(true);
                                      }}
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
                          <div className="flex justify-between">
                            <FormLabel>Notă inițială</FormLabel>
                            <span className="text-xs text-muted-foreground">
                              {form.watch('notes')?.length || 0}/2000
                            </span>
                          </div>
                          <FormControl>
                            <Textarea
                              {...field}
                              placeholder="Scrie o notă pentru acest client..."
                              rows={3}
                              maxLength={2000}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>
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
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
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
      <div className="space-y-3">
        {/* ── PAGE HEADER (breadcrumbs) ── */}
        <div className="flex items-center justify-between gap-2 text-sm h-9">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenChange(false)}
              className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded-md hover:bg-muted/50"
              title="Înapoi la Clienți"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleOpenChange(false)}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Clienți
            </button>
            <span className="text-muted-foreground/50">/</span>
            {customer ? (
              <>
                <span className="text-muted-foreground">
                  {customer.customer_type === 'business'
                    ? customer.company_name || '—'
                    : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—'}
                </span>
                <span className="text-muted-foreground/50">/</span>
                <span className="font-semibold text-foreground">Editează</span>
              </>
            ) : (
              <span className="font-semibold text-foreground">Adaugă Client Nou</span>
            )}
          </div>
          {typeStep === 'form' && !customer && (
            <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-9 text-sm">
              {customerType === 'individual' ? (
                <User2 className="h-3 w-3 text-muted-foreground shrink-0" />
              ) : (
                <Building2 className="h-3 w-3 text-muted-foreground shrink-0" />
              )}
              <span className="text-muted-foreground font-medium">
                {customerType === 'individual' ? 'Persoană Fizică' : 'Persoană Juridică'}
              </span>
              <span className="w-px h-4 bg-border mx-0.5" />
              <button
                type="button"
                onClick={handleRequestTypeChange}
                className="text-primary hover:text-primary/80 transition-colors font-medium"
              >
                Schimbă tipul
              </button>
            </div>
          )}
          {customer && (
            <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-9 text-sm">
              {customerType === 'individual' ? (
                <User2 className="h-3 w-3 text-muted-foreground shrink-0" />
              ) : (
                <Building2 className="h-3 w-3 text-muted-foreground shrink-0" />
              )}
              <span className="text-muted-foreground font-medium">
                {customerType === 'individual' ? 'Persoană Fizică' : 'Persoană Juridică'}
              </span>
            </div>
          )}
        </div>

        {/* ── TYPE SELECTION PRE-STEP ── */}
        {typeStep === 'select' && (
          <div className="pt-6 pb-10 min-h-[50vh] flex items-start justify-center">
            <div className="w-full max-w-lg space-y-8">
              <div className="text-center space-y-2">
                <h2 className="text-xl font-semibold text-foreground">Ce tip de client adaugi?</h2>
                <p className="text-sm text-muted-foreground">
                  Tipul determină câmpurile și documentele necesare.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Individual card */}
                <button
                  type="button"
                  onClick={() => handleTypeSelect('individual')}
                  className={cn(
                    'flex flex-col items-center gap-3 rounded-md border p-6 cursor-pointer transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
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
                    <p className="text-sm text-muted-foreground">CNP, CI, date personale</p>
                  </div>
                </button>

                {/* Business card */}
                <button
                  type="button"
                  onClick={() => handleTypeSelect('business')}
                  className={cn(
                    'flex flex-col items-center gap-3 rounded-md border p-6 cursor-pointer transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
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
                    <p className="text-sm text-muted-foreground">CUI, J, reprezentant legal</p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── FORM STEP ── */}
        {typeStep === 'form' && (
          <div className="pt-6 pb-6">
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

        {/* ── CLOSE CONFIRMATION ── */}
        <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
              <AlertDialogDescription>
                Datele introduse nu au fost salvate și vor fi pierdute.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setShowCloseConfirm(false);
                  form.reset();
                  onOpenChange(false);
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Închide fără salvare
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* ── DUPLICATE CNP/CUI CONFIRMATION ── */}
        <AlertDialog
          open={showDuplicateConfirm}
          onOpenChange={(open) => {
            setShowDuplicateConfirm(open);
            if (!open && duplicateResolveRef.current) {
              duplicateResolveRef.current(false);
              duplicateResolveRef.current = null;
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Client duplicat</AlertDialogTitle>
              <AlertDialogDescription>{duplicateMessage}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel
                onClick={() => {
                  duplicateResolveRef.current?.(false);
                  duplicateResolveRef.current = null;
                }}
              >
                Anulează
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setShowDuplicateConfirm(false);
                  duplicateResolveRef.current?.(true);
                  duplicateResolveRef.current = null;
                }}
              >
                Continuă oricum
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* ── DELETE NOTE CONFIRMATION ── */}
        <AlertDialog open={showDeleteNoteConfirm} onOpenChange={setShowDeleteNoteConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Șterge nota?</AlertDialogTitle>
              <AlertDialogDescription>
                Nota va fi ștearsă permanent. Această acțiune nu poate fi anulată.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setDeleteNoteId(null)}>Anulează</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (deleteNoteId) deleteNote.mutate(deleteNoteId);
                  setShowDeleteNoteConfirm(false);
                  setDeleteNoteId(null);
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Șterge nota
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{customer ? 'Editează Client' : 'Adaugă Client Nou'}</DialogTitle>
          </DialogHeader>
          {formContent}
        </DialogContent>
      </Dialog>

      {/* ── CLOSE CONFIRMATION (dialog mode) ── */}
      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
            <AlertDialogDescription>
              Datele introduse nu au fost salvate și vor fi pierdute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowCloseConfirm(false);
                form.reset();
                onOpenChange(false);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Închide fără salvare
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── DUPLICATE CNP/CUI CONFIRMATION (dialog mode) ── */}
      <AlertDialog
        open={showDuplicateConfirm}
        onOpenChange={(open) => {
          setShowDuplicateConfirm(open);
          if (!open && duplicateResolveRef.current) {
            duplicateResolveRef.current(false);
            duplicateResolveRef.current = null;
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Client duplicat</AlertDialogTitle>
            <AlertDialogDescription>{duplicateMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                duplicateResolveRef.current?.(false);
                duplicateResolveRef.current = null;
              }}
            >
              Anulează
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowDuplicateConfirm(false);
                duplicateResolveRef.current?.(true);
                duplicateResolveRef.current = null;
              }}
            >
              Continuă oricum
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── DELETE NOTE CONFIRMATION (dialog mode) ── */}
      <AlertDialog open={showDeleteNoteConfirm} onOpenChange={setShowDeleteNoteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge nota?</AlertDialogTitle>
            <AlertDialogDescription>
              Nota va fi ștearsă permanent. Această acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteNoteId(null)}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteNoteId) deleteNote.mutate(deleteNoteId);
                setShowDeleteNoteConfirm(false);
                setDeleteNoteId(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Șterge nota
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
