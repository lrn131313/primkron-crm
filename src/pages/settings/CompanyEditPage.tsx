import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Building2, Landmark, Loader2, Mail, MapPin } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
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
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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

// Single combined schema — same fields as the 4 dialog schemas, merged.
const companyFormSchema = z.object({
  company_name: z.string().min(1, 'Denumirea firmei este obligatorie'),
  cui: z
    .string()
    .min(2, 'CUI-ul este obligatoriu')
    .max(10, 'CUI-ul nu poate avea mai mult de 10 caractere'),
  reg_commerce: z.string().nullable().optional(),
  email: z.string().email('Email invalid').or(z.literal('')).optional(),
  phone: z.string().nullable().optional(),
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

  const form = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: {
      company_name: '',
      cui: '',
      reg_commerce: '',
      email: '',
      phone: '',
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

  // Hydrate from server once it loads.
  useEffect(() => {
    if (!dealership) return;
    form.reset({
      company_name: dealership.company_name || '',
      cui: dealership.cui || '',
      reg_commerce: dealership.reg_commerce || '',
      email: dealership.email || '',
      phone: dealership.phone || '',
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

  const handleSubmit = (values: CompanyFormValues) => {
    if (!dealership) return;
    updateDealership.mutate(
      { id: dealership.id, ...values },
      {
        onSuccess: () => {
          toast.success('Datele firmei au fost actualizate');
          navigate('/setari/firma');
        },
      }
    );
  };

  if (isLoading || !dealership) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-10 w-full max-w-md" />
        <div className="space-y-3">
          <Skeleton className="h-9 w-full max-w-md" />
          <Skeleton className="h-9 w-full max-w-md" />
          <Skeleton className="h-9 w-full max-w-md" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Button
        variant="ghost"
        size="sm"
        className="h-8 -ml-2"
        onClick={() => navigate('/setari/firma')}
      >
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Înapoi la Firmă
      </Button>

      <div>
        <h1 className="text-xl font-bold">Editează datele firmei</h1>
        <p className="text-sm text-muted-foreground">
          Datele apar pe facturile fiscale, contracte și pe documentele generate de aplicație.
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
          <Tabs defaultValue="legal" className="w-full">
            <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 sm:w-auto">
              <TabsTrigger value="legal" className="gap-1.5">
                <Building2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Date Legale</span>
                <span className="sm:hidden">Legale</span>
              </TabsTrigger>
              <TabsTrigger value="contact" className="gap-1.5">
                <Mail className="h-3.5 w-3.5" />
                Contact
              </TabsTrigger>
              <TabsTrigger value="address" className="gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Adresă</span>
                <span className="sm:hidden">Adr.</span>
              </TabsTrigger>
              <TabsTrigger value="banking" className="gap-1.5">
                <Landmark className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Date Bancare</span>
                <span className="sm:hidden">Banca</span>
              </TabsTrigger>
            </TabsList>

            {/* Date Legale */}
            <TabsContent value="legal" className="mt-5 space-y-4 max-w-2xl">
              <FormField
                control={form.control}
                name="company_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Denumire Firmă *</FormLabel>
                    <FormControl>
                      <Input placeholder="S.C. Example S.R.L." className="h-8 text-sm" {...field} />
                    </FormControl>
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
                      <Input placeholder="RO12345678" className="h-8 text-sm" {...field} />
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
                    <FormLabel>Nr. Registrul Comerțului</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="J40/1234/2020"
                        className="h-8 text-sm"
                        {...field}
                        value={field.value ?? ''}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </TabsContent>

            {/* Contact */}
            <TabsContent value="contact" className="mt-5 space-y-4 max-w-2xl">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="contact@firma.ro"
                        className="h-8 text-sm"
                        {...field}
                        value={field.value ?? ''}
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
                        placeholder="0712 345 678"
                        className="h-8 text-sm"
                        {...field}
                        value={field.value ?? ''}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </TabsContent>

            {/* Adresă */}
            <TabsContent value="address" className="mt-5 space-y-4 max-w-2xl">
              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stradă, Număr</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Str. Principală, Nr. 10"
                        className="h-8 text-sm"
                        {...field}
                        value={field.value ?? ''}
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
                          placeholder="București"
                          className="h-8 text-sm"
                          {...field}
                          value={field.value ?? ''}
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
              <FormField
                control={form.control}
                name="country"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Țară</FormLabel>
                    <FormControl>
                      <Input className="h-8 text-sm" {...field} value={field.value ?? ''} />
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
                        placeholder="010000"
                        className="h-8 text-sm"
                        {...field}
                        value={field.value ?? ''}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </TabsContent>

            {/* Date Bancare */}
            <TabsContent value="banking" className="mt-5 space-y-4 max-w-2xl">
              <FormField
                control={form.control}
                name="iban"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>IBAN</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="RO49AAAA1B31007593840000"
                        className="h-8 text-sm font-mono"
                        {...field}
                        value={field.value ?? ''}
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
                          placeholder="Banca Transilvania"
                          className="h-8 text-sm"
                          {...field}
                          value={field.value ?? ''}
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
                          placeholder="Cluj-Napoca"
                          className="h-8 text-sm"
                          {...field}
                          value={field.value ?? ''}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex items-center justify-end gap-2 pt-4 border-t max-w-2xl">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => navigate('/setari/firma')}
              disabled={updateDealership.isPending}
            >
              Anulează
            </Button>
            <Button type="submit" size="sm" className="h-8" disabled={updateDealership.isPending}>
              {updateDealership.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Salvează
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
};

export default CompanyEditPage;
