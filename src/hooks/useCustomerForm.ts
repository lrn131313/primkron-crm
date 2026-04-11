import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { toast } from 'sonner';

import { useAuth } from '@/hooks/useAuth';
import { type Customer, type CustomerInsert, ROMANIAN_COUNTIES } from '@/hooks/useCustomers';
import { supabase } from '@/integrations/supabase/client';
import { validateCuiFormat } from '@/lib/efactura/validateCui';
import { validateCnp } from '@/lib/validateCnp';

/** Shape returned by the find_duplicate_customers RPC */
export interface DuplicateMatch {
  id: string;
  customer_type: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  cnp: string | null;
  cui: string | null;
  match_reasons: string[];
  match_score: number; // cumulative weight (double precision from DB)
}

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

export function saveCustomerType(type: 'individual' | 'business') {
  try {
    localStorage.setItem(LAST_CUSTOMER_TYPE_KEY, type);
  } catch {
    /* ignore storage errors */
  }
}

// Romanian phone validation: 10 digits, starts with 07, 02, 03, or +40
const romanianPhoneRegex = /^(\+40|0)(2|3|7)\d{8}$/;

export const customerFormSchema = z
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
    iban: z
      .string()
      .optional()
      .transform((val) => {
        const cleaned = val?.trim().toUpperCase().replace(/\s/g, '');
        return cleaned || undefined;
      }),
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
    secondary_phone: z.string().optional(),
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
      if (data.representative_cnp && data.representative_cnp.length !== 13) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CNP reprezentant trebuie să aibă 13 cifre',
          path: ['representative_cnp'],
        });
      } else if (data.representative_cnp && data.representative_cnp.length === 13) {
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
    // IBAN validation (both PF and PJ) — already normalized by .transform()
    if (data.iban && !/^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(data.iban)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'IBAN invalid. Format: RO49AAAA1B31007593840000',
        path: ['iban'],
      });
    }
  });

export type CustomerFormData = z.infer<typeof customerFormSchema>;

export const TABS = ['contact', 'documente', 'marketing'] as const;
export type TabValue = (typeof TABS)[number];

export const STEPS: { value: TabValue; label: string; sublabel: string }[] = [
  { value: 'contact', label: 'Contact', sublabel: '& Locație' },
  { value: 'documente', label: 'Documente', sublabel: 'și ID' },
  { value: 'marketing', label: 'Marketing', sublabel: '& Note' },
];

const EMPTY_FORM_VALUES: CustomerFormData = {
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
  secondary_phone: '',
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
};

interface UseCustomerFormParams {
  customer: Customer | null;
  onSubmit: (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => Promise<void>;
  onClose: () => void;
  defaultType?: 'individual' | 'business';
  defaultTab?: string;
  /** True for edit pages — customer may be null while loading but will arrive */
  isEditMode?: boolean;
  onTabChangeExternal?: (tab: string) => void;
  /** Called when user selects an existing duplicate — context decides navigation strategy */
  onNavigateToDuplicate?: (customerId: string) => void;
}

export function useCustomerForm({
  customer,
  onSubmit,
  onClose,
  defaultType,
  defaultTab,
  isEditMode,
  onTabChangeExternal,
  onNavigateToDuplicate,
}: UseCustomerFormParams) {
  const { profile } = useAuth();

  // ── CNP/CUI validation state ──
  const [cnpStatus, setCnpStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [cnpError, setCnpError] = useState('');
  const [repCnpStatus, setRepCnpStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [repCnpError, setRepCnpError] = useState('');

  // ── CUI lookup state ──
  const [cuiCheckStatus, setCuiCheckStatus] = useState<'idle' | 'loading' | 'valid' | 'invalid'>(
    'idle'
  );
  const [cuiPhase, setCuiPhase] = useState<'cui' | 'form'>(() =>
    !isEditMode && defaultType === 'business' && !defaultTab ? 'cui' : 'form'
  );
  const [cuiInput, setCuiInput] = useState('');
  const lastCuiLookupRef = useRef<number>(0);

  // ── Type refs ──
  const savedCnpRef = useRef('');
  const savedCuiRef = useRef('');

  // ── Confirmation state ──
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [showDuplicateConfirm, setShowDuplicateConfirm] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>([]);
  const duplicateResolveRef = useRef<((result: 'continue' | 'cancel' | string) => void) | null>(
    null
  );

  // ── Cleanup pending duplicate promise on unmount ──
  useEffect(() => {
    return () => {
      if (duplicateResolveRef.current) {
        duplicateResolveRef.current('cancel');
        duplicateResolveRef.current = null;
      }
    };
  }, []);

  // ── Tab state ──
  // Determine initial tab: respect URL tab only if data supports it.
  // For EDIT: always respect (data is populated from DB).
  // For ADD: respect only if contact fields are filled (user was here before refresh),
  //          otherwise force 'contact' to prevent validation bypass.
  const getInitialTab = (): TabValue => {
    if (!defaultTab || !(TABS as readonly string[]).includes(defaultTab)) return 'contact';
    // EDIT mode: respect URL tab (customer loads async, data will populate)
    if (isEditMode || customer) return defaultTab as TabValue;
    // ADD mode: force 'contact' to prevent validation bypass
    return 'contact';
  };
  const [activeTab, setActiveTab] = useState<TabValue>(getInitialTab());
  const [countyOpen, setCountyOpen] = useState(false);

  // Sync URL tab on mount: set default tab if missing, or reset bypass on ADD
  useEffect(() => {
    if (!defaultTab) {
      // No tab in URL — set it to match active tab
      onTabChangeExternal?.(activeTab);
    } else if (!isEditMode && !customer && defaultTab !== 'contact' && activeTab === 'contact') {
      // ADD mode bypass attempt — force back to contact
      onTabChangeExternal?.('contact');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // only on mount

  // ── Form ──
  const form = useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      ...EMPTY_FORM_VALUES,
      customer_type: defaultType || getSavedCustomerType(),
    },
  });

  const customerType = form.watch('customer_type');
  const gdprConsent = form.watch('gdpr_consent');
  const marketingConsent = form.watch('marketing_consent');
  const marketingChannels = form.watch('marketing_consent_channels');

  // ── Populate form for EDIT ──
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
        representative_birth_date: (customer.representative_birth_date || '').split('T')[0],
        representative_driving_license: customer.representative_driving_license || '',
        contact_phone: customer.contact_phone || '',
        contact_email: customer.contact_email || '',
        contact_same_as_representative: customer.contact_same_as_representative || false,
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
        secondary_phone: customer.secondary_phone || '',
        model_interes: customer.model_interes || '',
        buget: customer.buget ?? undefined,
        tip_finantare: customer.tip_finantare || '',
        trade_in: customer.trade_in || false,
        trade_in_descriere: customer.trade_in_descriere || '',
        competitor: customer.competitor || '',
        data_estimata_cumparare: (customer.data_estimata_cumparare || '').split('T')[0],
      });
      // Reset CNP status when customer changes
      setCnpStatus('idle');
      setCnpError('');
      setRepCnpStatus('idle');
      setRepCnpError('');
    } else {
      // In edit mode, customer is null while loading — don't reset to empty
      if (isEditMode) return;
      form.reset({
        ...EMPTY_FORM_VALUES,
        customer_type: defaultType || getSavedCustomerType(),
      });
      setCnpStatus('idle');
      setCnpError('');
      setRepCnpStatus('idle');
      setRepCnpError('');
    }
  }, [customer, form, defaultType]);

  // Sync contact person fields from representative/company when checkbox is active.
  // Called explicitly from onChange handlers — NOT from useEffect (avoids reset conflicts).
  // @param force — bypass checkbox check (used when checkbox itself is being toggled on)
  const syncContactFromRepresentative = useCallback(
    (force?: boolean) => {
      if (!force && !form.getValues('contact_same_as_representative')) return;
      form.setValue('first_name', form.getValues('representative_first_name') || '', {
        shouldDirty: true,
      });
      form.setValue('last_name', form.getValues('representative_last_name') || '', {
        shouldDirty: true,
      });
      form.setValue('contact_phone', form.getValues('phone') || '', { shouldDirty: true });
      form.setValue('contact_email', form.getValues('email') || '', { shouldDirty: true });
    },
    [form]
  );

  // ── CUI Lookup ──
  const handleCheckCui = useCallback(async (): Promise<boolean> => {
    const now = Date.now();
    if (now - lastCuiLookupRef.current < 3000) {
      return false;
    }
    lastCuiLookupRef.current = now;

    const cuiValue = (form.getValues('cui') || '').trim().toUpperCase().replace(/\s/g, '');
    if (!validateCuiFormat(cuiValue)) {
      setCuiCheckStatus('invalid');
      return false;
    }
    // Write the normalized value back so the input shows what we're querying
    form.setValue('cui', cuiValue, { shouldDirty: true });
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
      if (data.company_name)
        form.setValue('company_name', data.company_name, { shouldDirty: true });
      if (data.cui) form.setValue('cui', data.cui, { shouldDirty: true });
      if (data.reg_commerce)
        form.setValue('reg_commerce', data.reg_commerce, { shouldDirty: true });
      if (data.vat_payer !== undefined)
        form.setValue('vat_payer', data.vat_payer, { shouldDirty: true });
      if (data.address) form.setValue('street', data.address, { shouldDirty: true });
      if (data.city) form.setValue('city', data.city, { shouldDirty: true });
      if (data.county) {
        const matched = ROMANIAN_COUNTIES.find(
          (c) => c.toLowerCase() === data.county.toLowerCase()
        );
        if (matched) form.setValue('county', matched, { shouldDirty: true });
      }
      if (data.postal_code) form.setValue('postal_code', data.postal_code, { shouldDirty: true });
      if (data.phone && data.phone.length >= 10)
        form.setValue('phone', data.phone, { shouldDirty: true });
      if (data.email) form.setValue('email', data.email, { shouldDirty: true });
      return true;
    } catch {
      setCuiCheckStatus('invalid');
      return false;
    }
  }, [form]);

  // ── Tab navigation ──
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

    if (targetIdx > currentIdx && currentIdx === 0) {
      if (!(await validateContactTab())) return;
    }
    setActiveTab(target);
    onTabChangeExternal?.(target);
  };

  const handleContinue = async () => {
    if (activeTab === 'contact') {
      if (await validateContactTab()) {
        setActiveTab('documente');
        onTabChangeExternal?.('documente');
      }
    } else if (activeTab === 'documente') {
      setActiveTab('marketing');
      onTabChangeExternal?.('marketing');
    }
  };

  const handleBack = () => {
    if (activeTab === 'documente') {
      setActiveTab('contact');
      onTabChangeExternal?.('contact');
    } else if (activeTab === 'marketing') {
      setActiveTab('documente');
      onTabChangeExternal?.('documente');
    }
  };

  // ── Browser back/refresh protection ──
  const customerIsDirtyRef = useRef(false);
  customerIsDirtyRef.current = form.formState.isDirty;

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (customerIsDirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // ── Close handling ──
  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && form.formState.isDirty) {
      setShowCloseConfirm(true);
    } else if (!newOpen) {
      onClose();
    }
  };

  const confirmClose = () => {
    setShowCloseConfirm(false);
    form.reset();
    onClose();
  };

  // ── Submit ──
  const handleFormSubmit = async (data: CustomerFormData) => {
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
      secondary_phone: data.secondary_phone?.trim() || null,
      // Vehicle interest fields
      model_interes: data.model_interes?.trim() || null,
      buget: data.buget ?? null,
      tip_finantare: data.tip_finantare || null,
      trade_in: data.trade_in || false,
      trade_in_descriere: data.trade_in ? data.trade_in_descriere?.trim() || null : null,
      competitor: data.competitor?.trim() || null,
      data_estimata_cumparare: data.data_estimata_cumparare || null,
    };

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
      submitData.representative_birth_date = null;
      submitData.representative_driving_license = null;
      submitData.contact_phone = null;
      submitData.contact_email = null;
      submitData.contact_same_as_representative = false;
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
      submitData.representative_birth_date = data.representative_birth_date || null;
      submitData.representative_driving_license = data.representative_driving_license || null;
      submitData.contact_phone = data.contact_phone || null;
      submitData.contact_email = data.contact_email || null;
      submitData.contact_same_as_representative = data.contact_same_as_representative || false;
    }

    // Check for duplicate customers via multi-field RPC
    if (profile?.dealership_id) {
      const { data: duplicates, error: dupError } = await supabase.rpc(
        'find_duplicate_customers' as string,
        {
          p_dealership_id: profile.dealership_id,
          p_customer_type: data.customer_type,
          p_first_name: data.first_name || null,
          p_last_name: data.last_name || null,
          p_company_name: data.company_name || null,
          p_email: data.email || null,
          p_phone: data.phone || null,
          p_cnp: data.cnp || null,
          p_cui: data.cui || null,
          p_representative_cnp: data.representative_cnp || null,
          p_exclude_id: customer?.id || null,
        }
      );

      if (dupError) {
        console.error('Duplicate check failed:', dupError);
        toast.error('Verificarea duplicatelor a eșuat. Continuăm cu salvarea.');
      }

      if (duplicates && (duplicates as DuplicateMatch[]).length > 0) {
        setDuplicateMatches(duplicates as DuplicateMatch[]);
        setShowDuplicateConfirm(true);
        const userChoice = await new Promise<'continue' | 'cancel' | string>((resolve) => {
          duplicateResolveRef.current = resolve;
        });
        setShowDuplicateConfirm(false);
        setDuplicateMatches([]);

        if (userChoice === 'cancel') return;
        if (userChoice !== 'continue') {
          // userChoice is a customer ID — delegate navigation to parent context
          onNavigateToDuplicate?.(userChoice);
          return;
        }
      }
    }

    await onSubmit(submitData);
  };

  return {
    form,
    activeTab,
    setActiveTab,
    customerType,
    gdprConsent,
    marketingConsent,
    marketingChannels,
    countyOpen,
    setCountyOpen,
    // CNP
    cnpStatus,
    setCnpStatus,
    cnpError,
    setCnpError,
    repCnpStatus,
    setRepCnpStatus,
    repCnpError,
    setRepCnpError,
    // CUI
    cuiCheckStatus,
    setCuiCheckStatus,
    cuiPhase,
    setCuiPhase,
    cuiInput,
    setCuiInput,
    handleCheckCui,
    // Type refs
    savedCnpRef,
    savedCuiRef,
    // Confirmation
    showCloseConfirm,
    setShowCloseConfirm,
    showDuplicateConfirm,
    setShowDuplicateConfirm,
    duplicateMatches,
    duplicateResolveRef,
    // Handlers
    handleTabChange,
    handleContinue,
    handleBack,
    handleOpenChange,
    confirmClose,
    handleFormSubmit,
    validateContactTab,
    syncContactFromRepresentative,
    // Auth
    profile,
    customer,
  };
}
