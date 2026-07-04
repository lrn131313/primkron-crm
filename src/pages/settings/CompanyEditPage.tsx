import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Building2, Landmark, Mail, MapPin, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { FormStepper } from '@/components/ui/form-stepper';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDealershipInfo, useUpdateDealership } from '@/hooks/useDealershipSettings';

const ROMANIAN_COUNTIES = [
  'Alba',
  'Arad',
  'Argeș',
  'Bacău',
  'Bihor',
  'Bistrița-Năsăud',
  'Botoșani',
  'Brașov',
  'Brăila',
  'București',
  'Buzău',
  'Caraș-Severin',
  'Călărași',
  'Cluj',
  'Constanța',
  'Covasna',
  'Dâmbovița',
  'Dolj',
  'Galați',
  'Giurgiu',
  'Gorj',
  'Harghita',
  'Hunedoara',
  'Ialomița',
  'Iași',
  'Ilfov',
  'Maramureș',
  'Mehedinți',
  'Mureș',
  'Neamț',
  'Olt',
  'Prahova',
  'Satu Mare',
  'Sălaj',
  'Sibiu',
  'Suceava',
  'Teleorman',
  'Timiș',
  'Tulcea',
  'Vaslui',
  'Vâlcea',
  'Vrancea',
];

const STEPS = [
  { value: 'legal', label: 'Date Legale' },
  { value: 'contact', label: 'Contact' },
  { value: 'address', label: 'Adresă' },
  { value: 'banking', label: 'Date Bancare' },
];

const companyFormSchema = z.object({
  company_name: z.string().min(1, 'Denumirea firmei este obligatorie'),
  cui: z
    .string()
    .min(2, 'CUI-ul este obligatoriu')
    .max(10, 'CUI-ul nu poate avea mai mult de 10 caractere'),
  reg_commerce: z.string().nullable().optional(),
  representative_name: z.string().nullable().optional(),
  representative_title: z.string().nullable().optional(),
  email: z.string().email('Email invalid').or(z.literal('')).optional(),
  phone: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  county: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  postal_code: z.string().nullable().optional(),
  iban: z.string().nullable().optional(),
  bank_name: z.string().nullable().optional(),
  bank_branch: z.string().nullable().optional(),
});

type CompanyFormValues = z.infer<typeof companyFormSchema>;

const CompanyEditPage = () => {
  const navigate = useNavigate();
  const { data: dealership, isLoading } = useDealershipInfo();
  const updateDealership = useUpdateDealership();
  const [activeStep, setActiveStep] = useState<string>('legal');

  const form = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: {
      company_name: '',
      cui: '',
      reg_commerce: '',
      representative_name: '',
      representative_title: '',
      email: '',
      phone: '',
      website: '',
      address: '',
      city: '',
      county: '',
      country: 'Romania',
      postal_code: '',
      iban: '',
      bank_name: '',
      bank_branch: '',
    },
  });

  useEffect(() => {
    if (!dealership) return;
    form.reset({
      company_name: dealership.company_name || '',
      cui: dealership.cui || '',
      reg_commerce: dealership.reg_commerce || '',
      representative_name: dealership.representative_name || '',
      representative_title: dealership.representative_title || '',
      email: dealership.email || '',
      phone: dealership.phone || '',
      website: dealership.website || '',
      address: dealership.address || '',
      city: dealership.city || '',
      county: dealership.county || '',
      country: dealership.country || 'Romania',
      postal_code: dealership.postal_code || '',
      iban: dealership.iban || '',
      bank_name: dealership.bank_name || '',
      bank_branch: dealership.bank_branch || '',
    });
  }, [dealership, form]);

  const onClose = () => navigate('/setari/firma');

  const onSubmit = (values: CompanyFormValues) => {
    if (!dealership) return;
    updateDealership.mutate({ id: dealership.id, ...values }, { onSuccess: onClose });
  };

  const currentIdx = STEPS.findIndex((s) => s.value === activeStep);
  const isFirstStep = currentIdx === 0;
  const isLastStep = currentIdx === STEPS.length - 1;
  const onContinue = () => {
    if (!isLastStep) setActiveStep(STEPS[currentIdx + 1].value);
  };
  const onBack = () => {
    if (!isFirstStep) setActiveStep(STEPS[currentIdx - 1].value);
  };
  const handleSave = () => form.handleSubmit(onSubmit)();

  if (isLoading || !dealership) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-64" />
        <div className="max-w-3xl mx-auto w-full space-y-5">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* ── PAGE HEADER (breadcrumbs) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm min-h-8">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-1 pr-2 rounded-md hover:bg-muted/50"
            title="Înapoi la Firmă"
          >
            <ArrowLeft className="h-4 w-4" />
            Setări
          </button>
          <span className="text-muted-foreground/50">/</span>
          <span className="text-muted-foreground">{dealership.company_name || 'Firmă'}</span>
          <span className="text-muted-foreground/50">/</span>
          <span className="font-semibold text-foreground">Editează</span>
        </div>
      </div>

      {/* ── FORM BODY ── */}
      <div className="pb-6">
        <div className="max-w-3xl mx-auto">
          <Form {...form}>
            <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-5">
              <FormStepper steps={STEPS} activeStep={activeStep} onStepChange={setActiveStep} />

              {/* Date Legale */}
              {activeStep === 'legal' && (
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" />
                    Date Legale
                  </h3>
                  {/* Identity lock (2026-07-04): after onboarding, the tenant's
                      legal identity changes only through the Primkron team —
                      enforced in the DB by the dealerships_identity_lock
                      trigger; the disabled inputs just mirror that rule. */}
                  <p className="text-xs text-muted-foreground -mt-1">
                    Denumirea firmei și CUI-ul definesc identitatea contului — pentru modificări
                    contactează echipa Primkron.
                  </p>
                  <FormField
                    control={form.control}
                    name="company_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Denumire Firmă *</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            disabled
                            className="h-8 text-sm"
                            placeholder="S.C. Example S.R.L."
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="cui"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>CUI *</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              disabled
                              className="h-8 text-sm"
                              placeholder="RO12345678"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="reg_commerce"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nr. Reg. Comerț</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="J40/1234/2020"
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
                      name="representative_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Reprezentant legal</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="Ion Popescu"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="representative_title"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Funcția reprezentantului</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="Administrator"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              )}

              {/* Contact */}
              {activeStep === 'contact' && (
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Mail className="h-4 w-4 text-primary" />
                    Contact
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              type="email"
                              className="h-8 text-sm"
                              placeholder="contact@firma.ro"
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
                          <FormLabel>Telefon</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="0712 345 678"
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
                      name="website"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Website</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="https://www.firma.ro"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              )}

              {/* Adresă */}
              {activeStep === 'address' && (
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    Adresă
                  </h3>
                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Stradă, Număr</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            value={field.value ?? ''}
                            className="h-8 text-sm"
                            placeholder="Str. Principală, Nr. 10"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="city"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Oraș</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="București"
                            />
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
                          <FormLabel>Județ</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value ?? undefined}>
                            <FormControl>
                              <SelectTrigger className="h-8 text-sm">
                                <SelectValue placeholder="Alege județul" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {ROMANIAN_COUNTIES.map((c) => (
                                <SelectItem key={c} value={c}>
                                  {c}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="country"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Țară</FormLabel>
                          <FormControl>
                            <Input {...field} value={field.value ?? ''} className="h-8 text-sm" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="postal_code"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Cod Poștal</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="010000"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              )}

              {/* Date Bancare */}
              {activeStep === 'banking' && (
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-primary" />
                    Date Bancare
                  </h3>
                  <FormField
                    control={form.control}
                    name="iban"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>IBAN</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            value={field.value ?? ''}
                            className="h-8 text-sm font-mono"
                            placeholder="RO49AAAA1B31007593840000"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="bank_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Banca</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="Banca Transilvania"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="bank_branch"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Sucursală</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="Cluj-Napoca"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              )}

              {/* ── Action buttons ── */}
              <div className="flex justify-between">
                <div>
                  {!isFirstStep && (
                    <Button type="button" variant="outline" size="sm" onClick={onBack}>
                      Înapoi
                    </Button>
                  )}
                </div>
                <div className="flex gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onClose}
                    aria-label="Anulează"
                  >
                    <X className="h-4 w-4 sm:mr-2" />
                    <span className="hidden sm:inline">Anulează</span>
                  </Button>
                  {!isLastStep && (
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={handleSave}
                      disabled={updateDealership.isPending}
                    >
                      {updateDealership.isPending ? 'Se salvează...' : 'Salvează'}
                    </Button>
                  )}
                  {isLastStep ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSave}
                      disabled={updateDealership.isPending}
                    >
                      {updateDealership.isPending ? 'Se salvează...' : 'Salvează'}
                    </Button>
                  ) : (
                    <Button type="button" size="sm" onClick={onContinue}>
                      Continuă
                    </Button>
                  )}
                </div>
              </div>
            </form>
          </Form>
        </div>
      </div>
    </div>
  );
};

export default CompanyEditPage;
