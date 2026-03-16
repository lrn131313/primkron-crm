import { zodResolver } from '@hookform/resolvers/zod';
import { Check, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { useUpdateDealership } from '@/hooks/useDealershipSettings';
import { checkCuiOnAnaf, validateCuiFormat } from '@/lib/efactura/validateCui';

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

// Schemas for each section
const legalSchema = z.object({
  company_name: z.string().min(1, 'Denumirea firmei este obligatorie'),
  cui: z
    .string()
    .min(2, 'CUI-ul este obligatoriu')
    .max(10, 'CUI-ul nu poate avea mai mult de 10 caractere'),
  reg_commerce: z.string().optional().nullable(),
});

const contactSchema = z.object({
  email: z.string().email('Email invalid'),
  phone: z.string().optional().nullable(),
});

const addressSchema = z.object({
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  county: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
});

const bankingSchema = z.object({
  postal_code: z.string().optional().nullable(),
  iban: z.string().optional().nullable(),
  bank_name: z.string().optional().nullable(),
  bank_branch: z.string().optional().nullable(),
});

type LegalFormValues = z.infer<typeof legalSchema>;
type ContactFormValues = z.infer<typeof contactSchema>;
type AddressFormValues = z.infer<typeof addressSchema>;
type BankingFormValues = z.infer<typeof bankingSchema>;

export type EditSection = 'legal' | 'contact' | 'address' | 'banking';

interface DealershipInfo {
  id: string;
  company_name: string;
  cui: string;
  reg_commerce?: string | null;
  email: string;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  county?: string | null;
  country?: string | null;
  postal_code?: string | null;
  iban?: string | null;
  bank_name?: string | null;
  bank_branch?: string | null;
}

interface CompanyInfoEditDialogProps {
  section: EditSection;
  dealership: DealershipInfo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SECTION_CONFIG = {
  legal: {
    title: 'Editează Date Legale',
    description: 'Modifică informațiile fiscale și de identificare ale firmei',
    schema: legalSchema,
  },
  contact: {
    title: 'Editează Contact',
    description: 'Modifică informațiile de contact ale dealership-ului',
    schema: contactSchema,
  },
  address: {
    title: 'Editează Adresă',
    description: 'Modifică adresa sediului social',
    schema: addressSchema,
  },
  banking: {
    title: 'Editează Date Bancare',
    description: 'IBAN, bancă și cod poștal pentru documente',
    schema: bankingSchema,
  },
};

export function CompanyInfoEditDialog({
  section,
  dealership,
  open,
  onOpenChange,
}: CompanyInfoEditDialogProps) {
  const updateDealership = useUpdateDealership();
  const config = SECTION_CONFIG[section];

  // Create form based on section - use any to allow dynamic schema
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<any>({
    resolver: zodResolver(config.schema),
    defaultValues: getDefaultValues(section, dealership),
  });

  // Reset form when dialog opens or dealership changes
  useEffect(() => {
    if (open) {
      form.reset(getDefaultValues(section, dealership));
    }
  }, [open, section, dealership, form]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onSubmit = (values: any) => {
    updateDealership.mutate(
      { id: dealership.id, ...values },
      {
        onSuccess: () => {
          onOpenChange(false);
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>{config.title}</DialogTitle>
          <DialogDescription>{config.description}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {section === 'legal' && <LegalFields form={form} />}
            {section === 'contact' && <ContactFields form={form} />}
            {section === 'address' && <AddressFields form={form} />}
            {section === 'banking' && <BankingFields form={form} />}

            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Anulează
              </Button>
              <Button type="submit" disabled={updateDealership.isPending}>
                {updateDealership.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvează
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function getDefaultValues(section: EditSection, dealership: DealershipInfo) {
  switch (section) {
    case 'legal':
      return {
        company_name: dealership.company_name || '',
        cui: dealership.cui || '',
        reg_commerce: dealership.reg_commerce || '',
      };
    case 'contact':
      return {
        email: dealership.email || '',
        phone: dealership.phone || '',
      };
    case 'address':
      return {
        address: dealership.address || '',
        city: dealership.city || '',
        county: dealership.county || '',
        country: dealership.country || 'Romania',
      };
    case 'banking':
      return {
        postal_code: dealership.postal_code || '',
        iban: dealership.iban || '',
        bank_name: dealership.bank_name || '',
        bank_branch: dealership.bank_branch || '',
      };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function LegalFields({ form }: { form: any }) {
  const [cuiCheckStatus, setCuiCheckStatus] = useState<'idle' | 'loading' | 'valid' | 'invalid'>(
    'idle'
  );

  const handleCheckCui = useCallback(async () => {
    const cuiValue = form.getValues('cui') || '';
    if (!validateCuiFormat(cuiValue)) {
      setCuiCheckStatus('invalid');
      return;
    }
    setCuiCheckStatus('loading');
    try {
      const result = await checkCuiOnAnaf(cuiValue);
      if (result.valid) {
        setCuiCheckStatus('valid');
        if (result.name) {
          form.setValue('company_name', result.name, { shouldDirty: true });
        }
      } else {
        setCuiCheckStatus('invalid');
      }
    } catch (error) {
  console.error("Caught error:", error);
      setCuiCheckStatus('invalid');
    }
  }, [form]);

  return (
    <>
      <FormField
        control={form.control}
        name="company_name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Denumire Firmă *</FormLabel>
            <FormControl>
              <Input placeholder="S.C. Example S.R.L." {...field} />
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
            <div className="flex gap-2">
              <FormControl>
                <Input
                  placeholder="RO12345678"
                  {...field}
                  onChange={(e) => {
                    field.onChange(e);
                    setCuiCheckStatus('idle');
                  }}
                />
              </FormControl>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 gap-1.5 h-9"
                disabled={cuiCheckStatus === 'loading' || !field.value}
                onClick={handleCheckCui}
              >
                {cuiCheckStatus === 'loading' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {cuiCheckStatus === 'valid' && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                )}
                {cuiCheckStatus === 'invalid' && <XCircle className="h-3.5 w-3.5 text-red-600" />}
                {cuiCheckStatus === 'idle' && <Check className="h-3.5 w-3.5" />}
                Verifică
              </Button>
            </div>
            {cuiCheckStatus === 'valid' && (
              <p className="text-xs text-green-600 mt-1">
                CUI valid - denumirea a fost actualizată automat.
              </p>
            )}
            {cuiCheckStatus === 'invalid' && (
              <p className="text-xs text-red-600 mt-1">CUI invalid sau inexistent în baza ANAF.</p>
            )}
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
              <Input placeholder="J40/1234/2020" {...field} value={field.value || ''} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ContactFields({ form }: { form: any }) {
  return (
    <>
      <FormField
        control={form.control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Email *</FormLabel>
            <FormControl>
              <Input type="email" placeholder="contact@firma.ro" {...field} />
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
              <Input placeholder="+40 721 234 567" {...field} value={field.value || ''} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function BankingFields({ form }: { form: any }) {
  return (
    <>
      <FormField
        control={form.control}
        name="postal_code"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Cod Poștal</FormLabel>
            <FormControl>
              <Input placeholder="500449" {...field} value={field.value || ''} />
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
                placeholder="RO61 BTRL RONC RT0C Q716 1901"
                {...field}
                value={field.value || ''}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="bank_name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Nume Bancă</FormLabel>
            <FormControl>
              <Input placeholder="Banca Transilvania" {...field} value={field.value || ''} />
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
              <Input placeholder="Sucursala Brașov" {...field} value={field.value || ''} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function AddressFields({ form }: { form: any }) {
  return (
    <>
      <FormField
        control={form.control}
        name="address"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Stradă, Număr</FormLabel>
            <FormControl>
              <Input placeholder="Str. Exemplu nr. 10" {...field} value={field.value || ''} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="city"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Oraș</FormLabel>
            <FormControl>
              <Input placeholder="București" {...field} value={field.value || ''} />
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
            <Select onValueChange={field.onChange} value={field.value || ''}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Selectează județul" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {ROMANIAN_COUNTIES.map((county) => (
                  <SelectItem key={county} value={county}>
                    {county}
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
        name="country"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Țară</FormLabel>
            <FormControl>
              <Input {...field} value={field.value || 'Romania'} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
