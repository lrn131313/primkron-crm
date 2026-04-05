import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check, ChevronsUpDown, Pencil, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { cn, safeFormatDate } from '@/lib/utils';
import { validateCnp } from '@/lib/validateCnp';

const romanianPhoneRegex = /^(\+40|0)(2|3|7)\d{8}$/;

const customerFormSchema = z
  .object({
    customer_type: z.enum(['individual', 'business']),
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    cnp: z.string().optional(),
    cui: z.string().optional(),
    id_series: z.string().optional(),
    id_number: z.string().optional(),
    id_issued_by: z.string().optional(),
    id_issue_date: z.string().optional(),
    id_expiry_date: z.string().optional(),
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
    email: z.string().email('Email invalid'),
    phone: z
      .string()
      .min(1, 'Telefonul este obligatoriu')
      .refine((val) => romanianPhoneRegex.test(val.replace(/\s/g, '')), {
        message: 'Număr de telefon invalid. Folosește formatul: 07XXXXXXXX',
      }),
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
    driving_license_number: z.string().optional(),
    birth_date: z.string().optional(),
    gdpr_consent: z.boolean().default(false),
    marketing_consent: z.boolean().default(false),
    marketing_consent_channels: z.array(z.string()).default([]),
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

const TABS = ['contact', 'documente', 'marketing'] as const;
type TabValue = (typeof TABS)[number];

interface CustomerEditFormProps {
  customer: Customer | null;
  onSubmit: (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
  onTabChange?: (tab: string) => void;
}

export const CustomerEditForm = ({
  customer,
  onSubmit,
  onCancel,
  isSubmitting,
  onTabChange: onTabChangeExternal,
}: CustomerEditFormProps) => {
  const isNew = !customer;
  const [activeTab, setActiveTab] = useState<TabValue>('contact');
  const [countyOpen, setCountyOpen] = useState(false);
  const {
    notes: customerNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useCustomerNotes(customer?.id || null);
  const { profile } = useAuth();
  const [newNoteText, setNewNoteText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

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

  const customerType = form.watch('customer_type');
  const gdprConsent = form.watch('gdpr_consent');
  const marketingConsent = form.watch('marketing_consent');
  const marketingChannels = form.watch('marketing_consent_channels');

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
        birth_date: (customer.birth_date || '').split('T')[0],
        gdpr_consent: customer.gdpr_consent || false,
        marketing_consent: customer.marketing_consent || false,
        marketing_consent_channels: customer.marketing_consent_channels || [],
        lead_status: customer.lead_status || 'nou',
        lead_source: customer.lead_source || '',
        notes: '',
      });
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

  const goNext = async () => {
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

  const goBack = () => {
    if (activeTab === 'documente') {
      setActiveTab('contact');
      onTabChangeExternal?.('contact');
    } else if (activeTab === 'marketing') {
      setActiveTab('documente');
      onTabChangeExternal?.('documente');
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
        ? customer?.marketing_consent_date || new Date().toISOString()
        : null,
      marketing_consent_channels:
        data.marketing_consent && data.marketing_consent_channels.length > 0
          ? data.marketing_consent_channels
          : null,
      lead_status: data.lead_status || 'nou',
      lead_source: data.lead_source || null,
      notes: customer?.notes || (isNew && data.notes?.trim() ? data.notes.trim() : null),
    } as Omit<CustomerInsert, 'dealership_id' | 'added_by'>;

    // Insert note text as a new customer_note (for existing customers)
    if (data.notes?.trim() && customer?.id) {
      addNote.mutate(data.notes.trim());
    }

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

    await onSubmit(submitData);
  };

  const tabIndex = TABS.indexOf(activeTab);
  const isFirst = tabIndex === 0;
  const isLast = tabIndex === TABS.length - 1;

  return (
    <div className="space-y-6">
      {/* Back Button */}
      <Button variant="default" size="sm" onClick={onCancel}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        {isNew ? 'Înapoi la clienți' : 'Înapoi la client'}
      </Button>

      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-xl font-bold">{isNew ? 'Adaugă Client Nou' : 'Editează Client'}</h1>
          <p className="text-sm text-muted-foreground">
            {isNew ? 'Completează datele noului client.' : 'Modifică datele clientului.'}
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
            {/* Customer Type Toggle */}
            <FormField
              control={form.control}
              name="customer_type"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      value={field.value}
                      className="flex gap-4"
                    >
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="individual" id="edit-individual" />
                        <Label htmlFor="edit-individual">Persoană Fizică</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="business" id="edit-business" />
                        <Label htmlFor="edit-business">Persoană Juridică</Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                </FormItem>
              )}
            />

            <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="contact">Contact & Locație</TabsTrigger>
                <TabsTrigger value="documents">Documente</TabsTrigger>
                <TabsTrigger value="marketing">Marketing & Note</TabsTrigger>
              </TabsList>

              {/* Contact & Locație Tab */}
              <TabsContent value="contact" className="space-y-4 mt-4">
                {customerType === 'individual' ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="first_name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Prenume *</FormLabel>
                            <FormControl>
                              <Input {...field} className="h-9 text-sm" placeholder="Ion" />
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
                              <Input {...field} className="h-9 text-sm" placeholder="Popescu" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email *</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                className="h-9 text-sm"
                                type="email"
                                placeholder="contact@email.com"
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
                            <FormLabel>Telefon *</FormLabel>
                            <FormControl>
                              <Input {...field} className="h-9 text-sm" placeholder="0740123456" />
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
                            <Input
                              {...field}
                              className="h-9 text-sm"
                              placeholder="Auto Service SRL"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="legal_form"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Formă Juridică</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl>
                                <SelectTrigger className="h-9 text-sm">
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
                            <FormLabel>CUI *</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                className="h-9 text-sm"
                                placeholder="RO12345678"
                                autoComplete="off"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email *</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                className="h-9 text-sm"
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
                            <FormLabel>Telefon *</FormLabel>
                            <FormControl>
                              <Input {...field} className="h-9 text-sm" placeholder="0740123456" />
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
                            <Input {...field} className="h-9 text-sm" placeholder="J40/1234/2026" />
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
                  </>
                )}

                {/* Address fields */}
                <Separator />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="city"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Oraș *</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-9 text-sm" placeholder="Cluj-Napoca" />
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
                                  'w-full h-9 text-sm justify-between font-normal',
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
                          <Input
                            {...field}
                            className="h-9 text-sm"
                            placeholder="Strada Principală"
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
                      <FormItem className="col-span-2 sm:col-span-1">
                        <FormLabel>Număr</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-9 text-sm" placeholder="10" />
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
                          <Input {...field} className="h-9 text-sm" placeholder="A1" />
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
                          <Input {...field} className="h-9 text-sm" placeholder="B" />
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
                          <Input {...field} className="h-9 text-sm" placeholder="3" />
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
                          <Input {...field} className="h-9 text-sm" placeholder="12" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="postal_code"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Cod Poștal</FormLabel>
                        <FormControl>
                          <Input {...field} className="h-9 text-sm" placeholder="400001" />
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
                          <Input {...field} className="h-9 text-sm" placeholder="Romania" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* Lead Source */}
                <Separator />
                <FormField
                  control={form.control}
                  name="lead_source"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sursă Lead</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-9 text-sm">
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

                {/* Lead Status */}
                <FormField
                  control={form.control}
                  name="lead_status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status Lead</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-9 text-sm">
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

                {/* GDPR Consent */}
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                              {marketingConsent && customer?.marketing_consent_date && (
                                <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                                  Acord dat la:{' '}
                                  {safeFormatDate(customer.marketing_consent_date, 'dd MMMM yyyy')}
                                </p>
                              )}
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
                        <label
                          key={channel.value}
                          className="flex items-center gap-2 cursor-pointer"
                        >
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
                              <p className="text-sm whitespace-pre-line break-words">
                                {note.content}
                              </p>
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

            {/* Navigation + Actions */}
            <div className="flex justify-between pt-4 border-t">
              <div>
                {!isFirst && (
                  <Button type="button" variant="outline" onClick={goBack}>
                    Înapoi
                  </Button>
                )}
              </div>
              <div className="flex gap-3">
                <Button type="button" variant="outline" onClick={onCancel}>
                  Anulează
                </Button>
                {!isNew && !isLast && (
                  <Button type="submit" disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : 'Actualizează'}
                  </Button>
                )}
                {isLast ? (
                  <Button key="submit-btn" type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Se salvează...' : isNew ? 'Adaugă Client' : 'Salvează'}
                  </Button>
                ) : (
                  <Button key="continue-btn" type="button" onClick={goNext}>
                    Continuă
                  </Button>
                )}
              </div>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
};
