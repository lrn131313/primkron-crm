import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Building2, Landmark, Mail, MapPin, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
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
import {
  MAX_BANK_ACCOUNTS,
  normalizeIban,
  parseBankAccounts,
  ROMANIAN_IBAN,
} from '@/lib/bankAccounts';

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

/**
 * Ce pas deține fiecare câmp — folosit ca să sară pe pasul cu prima eroare când
 * „Salvează" e apăsat de pe alt pas. Cheile sunt `keyof CompanyFormValues`
 * INTENȚIONAT: TypeScript refuză atunci să compileze un câmp nou de schemă pe
 * care nimeni nu l-a repartizat unui pas, deci rutarea erorilor nu poate rămâne
 * tăcut în urmă. Aceeași formă ca `TAB_BY_FIELD` din formularul de documente.
 */
const STEP_BY_FIELD: Record<keyof CompanyFormValues, string> = {
  company_name: 'legal',
  cui: 'legal',
  reg_commerce: 'legal',
  capital_social: 'legal',
  representative_name: 'legal',
  representative_title: 'legal',
  representative_id_series: 'legal',
  representative_id_number: 'legal',
  email: 'contact',
  phone: 'contact',
  website: 'contact',
  address: 'address',
  city: 'address',
  county: 'address',
  country: 'address',
  postal_code: 'address',
  bank_accounts: 'banking',
};

const companyFormSchema = z.object({
  company_name: z.string().min(1, 'Denumirea firmei este obligatorie'),
  cui: z
    .string()
    .min(2, 'CUI-ul este obligatoriu')
    .max(10, 'CUI-ul nu poate avea mai mult de 10 caractere'),
  reg_commerce: z.string().nullable().optional(),
  // Nullable: rândurile vechi n-au valoare şi NU se ghiceşte una. Dar dacă se
  // scrie ceva, trebuie să fie un capital real — zero n-are sens juridic.
  capital_social: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce
      .number({ invalid_type_error: 'Capitalul social trebuie să fie un număr' })
      .gt(0, 'Capitalul social trebuie să fie mai mare ca zero')
      .nullable()
  ),
  representative_name: z.string().nullable().optional(),
  representative_title: z.string().nullable().optional(),
  representative_id_series: z.string().nullable().optional(),
  representative_id_number: z.string().nullable().optional(),
  email: z.string().email('Email invalid').or(z.literal('')).optional(),
  phone: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  county: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  postal_code: z.string().nullable().optional(),
  // Conturile bancare. Până acum era UN cont în trei câmpuri fără NICIO
  // validare — se putea salva „asdf" ca IBAN și ajungea pe subsolul fiecărui
  // document. Acum e o listă, iar un rând început trebuie completat corect.
  // Lista GOALĂ rămâne validă: firma poate exista fără cont trecut (onboarding-ul
  // e cel care îl cere obligatoriu).
  bank_accounts: z
    .array(
      z.object({
        iban: z
          .string()
          .min(1, 'IBAN-ul este obligatoriu')
          .refine(
            (val) => ROMANIAN_IBAN.test(normalizeIban(val)),
            'Format valid: RO49 AAAA 1B31 0075 9384 0000 (24 caractere)'
          ),
        bank_name: z.string().trim().min(2, 'Banca este obligatorie'),
        bank_branch: z.string().optional(),
      })
    )
    .max(MAX_BANK_ACCOUNTS)
    .superRefine((accounts, ctx) => {
      // Același IBAN de două ori ar tipări pe subsol „Cont BT: RO61… • Cont BT:
      // RO61…". Baza nu poate prinde asta (ar cere subinterogare într-un CHECK),
      // deci gardul stă aici.
      const seen = new Set<string>();
      accounts.forEach((account, index) => {
        const iban = normalizeIban(account.iban);
        if (!iban) return;
        if (seen.has(iban)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [index, 'iban'],
            message: 'Contul acesta e deja adăugat mai sus',
          });
          return;
        }
        seen.add(iban);
      });
    }),
});

type CompanyFormValues = z.infer<typeof companyFormSchema>;

const CompanyEditPage = () => {
  const navigate = useNavigate();
  const { data: dealership, isLoading } = useDealershipInfo();

  /**
   * Câmpul ăsta e deja completat, deci e ÎNCUIAT?
   *
   * 🟥 Regula ownerului (20 aug 2026): „odată setate niste date, ele raman
   * acolo neputand fi modificate. Daca vor modificari la firma sau
   * facturi/documente, ne cauta pe noi."
   *
   * Antetul de aici ajunge, cuvânt cu cuvânt, pe fiecare factură pe care
   * dealerul o dă unui cumpărător. Un câmp GOL se poate completa oricând; unul
   * deja scris se schimbă doar prin echipa Primkron.
   *
   * Ecranul doar OGLINDEŞTE regula — lacătul adevărat e în bază
   * (`dealerships_antetul_se_incuie`). Fără oglindă, omul ar completa liniştit
   * şi ar lua o eroare abia la „Salvează".
   *
   * `TEMP_…` şi „Companie nouă" sunt marcaje de la provizionare, nu date reale:
   * numără drept gol, exact ca în bază.
   */
  const incuiat = (valoare: string | number | null | undefined): boolean => {
    if (valoare === null || valoare === undefined) return false;
    if (typeof valoare === 'number') return valoare > 0;
    const curat = valoare.trim();
    if (curat === '' || curat === 'Companie nouă' || curat.startsWith('TEMP_')) return false;
    return true;
  };
  const updateDealership = useUpdateDealership();
  const [activeStep, setActiveStep] = useState<string>('legal');

  const form = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: {
      company_name: '',
      cui: '',
      reg_commerce: '',
      capital_social: null,
      representative_name: '',
      representative_title: '',
      representative_id_series: '',
      representative_id_number: '',
      email: '',
      phone: '',
      website: '',
      address: '',
      city: '',
      county: '',
      country: 'Romania',
      postal_code: '',
      bank_accounts: [],
    },
  });

  const bankAccounts = useFieldArray({ control: form.control, name: 'bank_accounts' });

  useEffect(() => {
    if (!dealership) return;
    form.reset({
      company_name: dealership.company_name || '',
      cui: dealership.cui || '',
      reg_commerce: dealership.reg_commerce || '',
      capital_social: dealership.capital_social ?? null,
      representative_name: dealership.representative_name || '',
      representative_title: dealership.representative_title || '',
      representative_id_series: dealership.representative_id_series || '',
      representative_id_number: dealership.representative_id_number || '',
      email: dealership.email || '',
      phone: dealership.phone || '',
      website: dealership.website || '',
      address: dealership.address || '',
      city: dealership.city || '',
      county: dealership.county || '',
      country: dealership.country || 'Romania',
      postal_code: dealership.postal_code || '',
      bank_accounts: parseBankAccounts(dealership.bank_accounts).map((account) => ({
        iban: account.iban,
        bank_name: account.bank_name,
        bank_branch: account.bank_branch ?? '',
      })),
    });
  }, [dealership, form]);

  const onClose = () => navigate('/setari/firma');

  const onSubmit = (values: CompanyFormValues) => {
    if (!dealership) return;
    const { bank_accounts, ...rest } = values;
    const accounts = bank_accounts.map((account) => ({
      iban: normalizeIban(account.iban),
      bank_name: account.bank_name.trim(),
      bank_branch: account.bank_branch?.trim() || null,
      currency: 'RON',
    }));
    updateDealership.mutate(
      {
        id: dealership.id,
        ...rest,
        bank_accounts: accounts,
      },
      { onSuccess: onClose }
    );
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
  /**
   * „Salvează" trăgea în gol când validarea pica pe un pas care nu era afișat:
   * `handleSubmit` refuza, mesajul se randa într-un bloc nemontat, iar butonul
   * părea mort. Până azi era teoretic — câmpurile bancare n-aveau nicio regulă.
   * Odată cu IBAN-ul obligatoriu pe fiecare cont adăugat, devine calea normală.
   * Aceeași soluție ca la formularul de documente: sari pe pasul cu prima
   * eroare, ca utilizatorul să vadă ce-l oprește.
   */
  const handleSave = () =>
    form.handleSubmit(onSubmit, (errors) => {
      const erroredSteps = new Set(
        Object.keys(errors).map((field) => STEP_BY_FIELD[field as keyof CompanyFormValues])
      );
      // În ordinea pașilor, nu în ordinea cheilor din `errors` — utilizatorul
      // vrea prima problemă din formular, nu prima pe care o enumeră React.
      const target = STEPS.find((step) => erroredSteps.has(step.value));
      if (target) setActiveStep(target.value);
    })();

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
                  {/* 🟥 Lacătul de antet (20 aug 2026, extins de la denumire+CUI
                      la tot ce se tipăreşte pe factură). Regula trăieşte în bază,
                      în declanşatorul `dealerships_antetul_se_incuie`; câmpurile
                      cenuşii de aici doar o oglindesc, ca omul să nu completeze
                      degeaba şi să ia eroare abia la Salvează. */}
                  <p className="text-xs text-muted-foreground -mt-1">
                    Datele astea se tipăresc pe fiecare factură pe care o emiți. Odată completate,
                    rămân — pentru modificări scrie-ne la{' '}
                    <a href="mailto:office@primkron.ro" className="underline underline-offset-2">
                      office@primkron.ro
                    </a>
                    . Câmpurile încă goale le poți completa oricând.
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
                            disabled={incuiat(dealership?.company_name)}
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
                              disabled={incuiat(dealership?.cui)}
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
                              disabled={incuiat(dealership?.reg_commerce)}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="J40/1234/2020"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    {/* Se tipăreşte pe fiecare factură a unui SRL
                        (L31/1990 art. 74). Rândurile vechi îl au gol — se
                        arată ca lipsă, nu ca zero. */}
                    <FormField
                      control={form.control}
                      name="capital_social"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Capital social (lei)</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              disabled={incuiat(dealership?.capital_social)}
                              type="number"
                              min="1"
                              step="0.01"
                              value={field.value ?? ''}
                              onChange={(e) =>
                                field.onChange(e.target.value === '' ? null : e.target.value)
                              }
                              className="h-8 text-sm"
                              placeholder="200"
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
                  {/* Actul de identitate al reprezentantului. Îl cere formularul
                      ITL 054 — cel care se depune la primărie pentru radiere sau
                      înmatriculare. Până acum rubrica ieșea cu puncte oricâte
                      date ar fi avut dealerul completate, fiindcă nu exista
                      coloană în bază; un formular cu rubrici goale poate fi
                      refuzat la ghișeu. */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="representative_id_series"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Serie act identitate reprezentant</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="BV"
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
                          <FormLabel>Număr act identitate reprezentant</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              value={field.value ?? ''}
                              className="h-8 text-sm"
                              placeholder="445566"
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
                              disabled={incuiat(dealership?.email)}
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
                              disabled={incuiat(dealership?.phone)}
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
                            disabled={incuiat(dealership?.address)}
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
                              disabled={incuiat(dealership?.city)}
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
                          <Select
                            onValueChange={field.onChange}
                            value={field.value ?? undefined}
                            disabled={incuiat(dealership?.county)}
                          >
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
                              disabled={incuiat(dealership?.postal_code)}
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

              {/* Date Bancare — listă de conturi. Ordinea contează: primul e
                contul principal (facturi, e-Factura, preambulul contractului
                cadru); subsolul documentelor le tipărește pe toate. */}
              {activeStep === 'banking' && (
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
                  <div className="flex items-center justify-between h-8">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-primary" />
                      Date Bancare
                    </h3>
                    {bankAccounts.fields.length < MAX_BANK_ACCOUNTS && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() =>
                          bankAccounts.append({ iban: '', bank_name: '', bank_branch: '' })
                        }
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Adaugă cont
                      </Button>
                    )}
                  </div>

                  {bankAccounts.fields.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Niciun cont bancar. Adaugă unul — se tipărește în subsolul fiecărui document
                      și pe facturi.
                    </p>
                  ) : (
                    bankAccounts.fields.map((row, index) => {
                      /* 🟥 Doar contul PRINCIPAL e încuiat — ăla se tipăreşte pe
                         factură. Al doilea, al treilea se adaugă şi se şterg
                         oricând: nu schimbă ce scrie pe hârtie. Lacătul adevărat
                         e în bază; asta e oglinda lui. */
                      const contPrincipalIncuiat =
                        index === 0 && parseBankAccounts(dealership?.bank_accounts).length > 0;
                      return (
                        <div
                          key={row.id}
                          className="flex flex-col gap-4 rounded-lg border border-border/60 bg-muted/20 p-4"
                        >
                          <div className="flex items-center justify-between h-8">
                            <span className="text-sm font-medium">
                              {index === 0 ? 'Cont principal' : `Cont ${index + 1}`}
                            </span>
                            {contPrincipalIncuiat ? (
                              <span className="text-xs text-muted-foreground">
                                Apare pe facturi — se schimbă prin echipa Primkron
                              </span>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 text-destructive hover:text-destructive"
                                onClick={() => bankAccounts.remove(index)}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Șterge
                              </Button>
                            )}
                          </div>
                          <FormField
                            control={form.control}
                            name={`bank_accounts.${index}.iban`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>IBAN *</FormLabel>
                                <FormControl>
                                  <Input
                                    {...field}
                                    value={field.value ?? ''}
                                    disabled={contPrincipalIncuiat}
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
                              name={`bank_accounts.${index}.bank_name`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Banca *</FormLabel>
                                  <FormControl>
                                    <Input
                                      {...field}
                                      value={field.value ?? ''}
                                      disabled={contPrincipalIncuiat}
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
                              name={`bank_accounts.${index}.bank_branch`}
                              render={({ field }) => (
                                <FormItem>
                                  {/* Aceeași etichetă ȘI același exemplu ca la
                                    onboarding (OnboardingStepDocuments.tsx).
                                    Ce se scrie aici se tipărește ca atare pe
                                    contractul cadru: „…deschis la Banca
                                    Transilvania, «sucursala»". Cu exemplul
                                    vechi („Cluj-Napoca", doar orașul) cele
                                    două formulare îl învățau pe dealer invers,
                                    iar actele ieșeau în două feluri. Draftul
                                    partenerului scrie „Sucursala Brasov", adică
                                    CU cuvântul, la fel ca 3 din cele 4 conturi
                                    din bază. */}
                                  <FormLabel>Sucursală</FormLabel>
                                  <FormControl>
                                    <Input
                                      {...field}
                                      value={field.value ?? ''}
                                      className="h-8 text-sm"
                                      placeholder="Sucursala București"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}

                  {bankAccounts.fields.length >= MAX_BANK_ACCOUNTS && (
                    <p className="text-xs text-muted-foreground">
                      Maximum {MAX_BANK_ACCOUNTS} conturi — atâtea încap pe un rând în subsolul
                      documentului. Al treilea l-ar împinge peste text.
                    </p>
                  )}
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
