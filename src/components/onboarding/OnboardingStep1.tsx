import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { romanianCounties } from '@/lib/romanianCounties';

const step1Schema = z.object({
  company_name: z.string().min(2, 'Denumirea companiei este obligatorie'),
  cui: z
    .string()
    .min(2, 'CUI-ul este obligatoriu')
    .regex(/^(RO)?[0-9]{6,10}$/i, 'CUI trebuie să aibă formatul RO123456 sau 123456 (6-10 cifre)'),
  reg_commerce: z.string().optional(),
  vat_payer: z.boolean().optional(),
  phone: z.string().regex(/^(\+40|0)[1-9]\d{8}$/, 'Format valid: 0721234567 sau +40721234567'),
  email: z.string().email('Adresa de email nu este validă'),
  address: z.string().min(5, 'Adresa este obligatorie'),
  city: z.string().min(2, 'Orașul este obligatoriu'),
  county: z.string().min(2, 'Județul este obligatoriu'),
  postal_code: z.string().optional(),
  website: z.string().optional(),
});

const cuiSchema = z.object({
  cui: z
    .string()
    .min(2, 'CUI-ul este obligatoriu')
    .regex(/^(RO)?[0-9]{6,10}$/i, 'CUI trebuie să aibă formatul RO123456 sau 123456 (6-10 cifre)'),
});

export type Step1Data = z.infer<typeof step1Schema>;

interface OnboardingStep1Props {
  defaultValues?: Partial<Step1Data>;
  onNext: (data: Step1Data) => void;
  isLoading?: boolean;
}

export const OnboardingStep1 = ({ defaultValues, onNext, isLoading }: OnboardingStep1Props) => {
  const [phase, setPhase] = useState<'cui' | 'details'>(
    defaultValues?.company_name ? 'details' : 'cui'
  );
  const [cuiInput, setCuiInput] = useState(defaultValues?.cui || '');
  const [cuiError, setCuiError] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupElapsed, setLookupElapsed] = useState(0);
  const lookupTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [lookupStatus, setLookupStatus] = useState<'none' | 'found' | 'not_found' | 'manual'>(
    defaultValues?.company_name ? 'found' : 'none'
  );

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (lookupTimerRef.current) clearInterval(lookupTimerRef.current);
    };
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    clearErrors,
    formState: { errors },
  } = useForm<Step1Data>({
    resolver: zodResolver(step1Schema),
    defaultValues: {
      company_name: defaultValues?.company_name || '',
      cui: defaultValues?.cui || '',
      reg_commerce: defaultValues?.reg_commerce || '',
      vat_payer: defaultValues?.vat_payer || false,
      phone: defaultValues?.phone || '',
      email: defaultValues?.email || '',
      address: defaultValues?.address || '',
      city: defaultValues?.city || '',
      county: defaultValues?.county || '',
      postal_code: defaultValues?.postal_code || '',
      website: defaultValues?.website || '',
    },
  });

  const vatPayer = watch('vat_payer');
  const county = watch('county');

  const handleCuiLookup = async () => {
    setCuiError('');

    const result = cuiSchema.safeParse({ cui: cuiInput });
    if (!result.success) {
      setCuiError(result.error.errors[0].message);
      return;
    }

    setIsLookingUp(true);
    setLookupStatus('none');
    setLookupElapsed(0);

    // Start elapsed timer (updates every 1s)
    const startTime = Date.now();
    lookupTimerRef.current = setInterval(() => {
      setLookupElapsed(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    try {
      // 10s client-side timeout via Promise.race
      const invokePromise = supabase.functions.invoke('lookup-cui', {
        body: { cui: cuiInput },
      });
      let timeoutId: ReturnType<typeof setTimeout>;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('TIMEOUT')), 10_000);
      });
      const { data, error } = await Promise.race([invokePromise, timeoutPromise]);
      clearTimeout(timeoutId!);

      if (error) {
        toast.error('Eroare la verificarea CUI. Completează manual.');
        setLookupStatus('not_found');
        setValue('cui', cuiInput);
        setPhase('details');
        return;
      }

      if (data?.found) {
        setLookupStatus('found');
        // Auto-fill all fields
        setValue('company_name', data.company_name || '');
        setValue('cui', data.cui || cuiInput);
        setValue('reg_commerce', data.reg_commerce || '');
        setValue('vat_payer', data.vat_payer || false);
        setValue('address', data.address || '');
        setValue('city', data.city || '');
        if (data.phone && data.phone.length >= 10) {
          setValue('phone', data.phone);
        }
        setValue('email', data.email || '');
        setValue('postal_code', data.postal_code || '');

        // Match county from romanianCounties list
        if (data.county) {
          const matchedCounty = romanianCounties.find(
            (c) => c.toLowerCase() === data.county.toLowerCase()
          );
          if (matchedCounty) {
            setValue('county', matchedCounty);
          }
        }
      } else {
        setLookupStatus('not_found');
        setValue('cui', cuiInput);
      }

      setPhase('details');
    } catch {
      toast.error('Verificarea a durat prea mult. Completează manual.');
      setLookupStatus('not_found');
      setValue('cui', cuiInput);
      setPhase('details');
    } finally {
      if (lookupTimerRef.current) {
        clearInterval(lookupTimerRef.current);
        lookupTimerRef.current = null;
      }
      setIsLookingUp(false);
    }
  };

  const handleSkipLookup = () => {
    setLookupStatus('manual');
    setValue('cui', cuiInput || '');
    setPhase('details');
  };

  // Phase 1: CUI input only
  if (phase === 'cui') {
    return (
      <div className="space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
            <Search className="h-6 w-6 text-primary" />
          </div>
          <h3 className="text-lg font-semibold">Introdu CUI-ul companiei</h3>
          <p className="text-sm text-muted-foreground">
            Vom completa automat datele firmei din baza de date ANAF
          </p>
        </div>

        <div className="space-y-3">
          <Label htmlFor="cui_input">CUI (Cod Unic de Identificare) *</Label>
          <Input
            id="cui_input"
            placeholder="RO12345678 sau 12345678"
            value={cuiInput}
            onChange={(e) => {
              setCuiInput(e.target.value);
              setCuiError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCuiLookup();
              }
            }}
            disabled={isLookingUp}
            className="text-center text-sm h-8"
            autoFocus={
              typeof window === 'undefined' ||
              !('ontouchstart' in window || navigator.maxTouchPoints > 0)
            }
          />
          {cuiError && <p className="text-sm text-destructive">{cuiError}</p>}
        </div>

        <Button
          onClick={handleCuiLookup}
          className="w-full h-8"
          disabled={isLookingUp || !cuiInput.trim()}
        >
          {isLookingUp ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Se verifică... {lookupElapsed > 0 ? `${lookupElapsed.toFixed(0)}s` : ''}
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
          onClick={handleSkipLookup}
          className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          Completează manual →
        </button>
      </div>
    );
  }

  // Phase 2: Full form with pre-filled data
  return (
    <form onSubmit={handleSubmit(onNext)} className="space-y-6">
      {/* Status banner */}
      <div aria-live="polite">
        {lookupStatus === 'found' && (
          <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-700 text-sm">
            <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
            <span>Datele au fost completate automat. Verifică și completează ce lipsește.</span>
          </div>
        )}
        {lookupStatus === 'not_found' && (
          <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-md text-amber-700 text-sm">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span>CUI-ul nu a fost găsit în baza ANAF. Completează datele manual.</span>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {/* Back to CUI input */}
        <button
          type="button"
          onClick={() => {
            setPhase('cui');
            setLookupStatus('none');
            // Clear all auto-filled fields to prevent stale data
            setValue('company_name', '');
            setValue('address', '');
            setValue('city', '');
            setValue('county', '');
            setValue('reg_commerce', '');
            setValue('phone', '');
            setValue('email', '');
            setValue('postal_code', '');
            setValue('vat_payer', false);
            clearErrors();
          }}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3 w-3" />
          Schimbă CUI-ul
        </button>

        {/* Company identification */}
        <div className="space-y-2">
          <Label htmlFor="company_name">Denumire companie *</Label>
          <Input
            id="company_name"
            placeholder="SC Exemplu SRL"
            {...register('company_name')}
            disabled={isLoading}
            className="h-8 text-sm"
          />
          {errors.company_name && (
            <p className="text-sm text-destructive">{errors.company_name.message}</p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="cui">CUI *</Label>
            <Input
              id="cui"
              placeholder="RO12345678 sau 12345678"
              {...register('cui')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.cui && <p className="text-sm text-destructive">{errors.cui.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="reg_commerce">Nr. Reg. Comerț</Label>
            <Input
              id="reg_commerce"
              placeholder="J40/1234/2020"
              {...register('reg_commerce')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Checkbox
            id="vat_payer"
            checked={vatPayer}
            onCheckedChange={(checked) =>
              setValue('vat_payer', !!checked, { shouldValidate: true })
            }
            disabled={isLoading}
          />
          <Label htmlFor="vat_payer" className="cursor-pointer">
            Plătitor de TVA
          </Label>
        </div>

        {/* Separator */}
        <div className="relative py-2">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-2 text-muted-foreground">Contact</span>
          </div>
        </div>

        {/* Contact info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="phone">Telefon companie *</Label>
            <Input
              id="phone"
              placeholder="0721 234 567"
              {...register('phone')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.phone && <p className="text-sm text-destructive">{errors.phone.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email companie *</Label>
            <Input
              id="email"
              type="email"
              placeholder="contact@companie.ro"
              {...register('email')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="website">Website</Label>
          <Input
            id="website"
            placeholder="www.companie.ro"
            {...register('website')}
            disabled={isLoading}
            className="h-8 text-sm"
          />
        </div>

        {/* Separator */}
        <div className="relative py-2">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-2 text-muted-foreground">Sediu social</span>
          </div>
        </div>

        {/* Address */}
        <div className="space-y-2">
          <Label htmlFor="address">Adresă *</Label>
          <Input
            id="address"
            placeholder="Str. Exemplu nr. 123"
            {...register('address')}
            disabled={isLoading}
            className="h-8 text-sm"
          />
          {errors.address && <p className="text-sm text-destructive">{errors.address.message}</p>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label htmlFor="city">Oraș *</Label>
            <Input
              id="city"
              placeholder="București"
              {...register('city')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.city && <p className="text-sm text-destructive">{errors.city.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="county">Județ *</Label>
            <Select
              value={county}
              onValueChange={(value) => setValue('county', value, { shouldValidate: true })}
              disabled={isLoading}
            >
              <SelectTrigger className="h-8 text-sm">
                <SelectValue placeholder="Selectează județul" />
              </SelectTrigger>
              <SelectContent>
                {romanianCounties.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.county && <p className="text-sm text-destructive">{errors.county.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="postal_code">Cod poștal</Label>
            <Input
              id="postal_code"
              placeholder="010101"
              {...register('postal_code')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
          </div>
        </div>
      </div>

      <Button type="submit" className="w-full h-8" disabled={isLoading}>
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Se salvează...
          </>
        ) : (
          'Continuă'
        )}
      </Button>

      {Object.keys(errors).length > 0 && (
        <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-md">
          <div className="flex items-center gap-2 text-destructive text-sm">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span>Completează câmpurile obligatorii marcate cu * pentru a continua.</span>
          </div>
        </div>
      )}
    </form>
  );
};
