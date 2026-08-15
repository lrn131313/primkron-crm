import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  campuriLipsaPasul1,
  ETICHETE_PASUL1,
  imbinaDateleRegistrului,
  type Nepotrivire,
  type Step1Data,
  step1Schema,
} from '@/lib/onboarding/pasul1';
import { potriveresteJudet, romanianCounties } from '@/lib/romanianCounties';

const cuiSchema = z.object({
  cui: z
    .string()
    .min(2, 'CUI-ul este obligatoriu')
    .regex(/^(RO)?[0-9]{2,10}$/i, 'CUI trebuie să aibă formatul RO123456 sau 123456 (2-10 cifre)'),
});

export type { Step1Data };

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
  /* Ce spune registrul altfel decât omul. Nu se aplică singur — el ştie
     varianta corectă (decizie owner, 13 aug 2026). */
  const [nepotriviri, setNepotriviri] = useState<Nepotrivire[]>([]);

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
      // `null`, nu `0`: rubrica trebuie să arate GOALĂ, nu ca un capital de
      // zero lei. Zero pe bani înseamnă „nesetat" în tot CRM-ul.
      capital_social: defaultValues?.capital_social ?? null,
      vat_payer: defaultValues?.vat_payer || false,
      phone: defaultValues?.phone || '',
      email: defaultValues?.email || '',
      address: defaultValues?.address || '',
      city: defaultValues?.city || '',
      // Şi valoarea deja salvată trece prin potrivire: rândurile scrise la
      // înregistrare au sedila registrului, iar lista de mai jos n-o are.
      county: potriveresteJudet(defaultValues?.county) ?? '',
      postal_code: defaultValues?.postal_code || '',
      website: defaultValues?.website || '',
    },
  });

  const vatPayer = watch('vat_payer');
  const county = watch('county');

  // Toate valorile, urmărite: golurile se recalculează pe măsură ce omul scrie,
  // aşa că evidenţierea se stinge singură câmp cu câmp.
  const valori = watch();

  /**
   * Câmpurile obligatorii care încă nu sunt bune.
   *
   * Se arată DOAR când formularul a venit precompletat — după plată sau după
   * căutarea CUI. Atunci omul nu completează un formular gol, ci **verifică
   * munca altcuiva**, şi are nevoie să vadă dintr-o privire ce lipseşte.
   * Pe un formular gol, început de la zero, ar fi doar zgomot: ştie şi el că
   * n-a scris încă nimic.
   */
  const aVenitPrecompletat = !!defaultValues?.company_name || !!defaultValues?.cui;
  const arataGolurile = aVenitPrecompletat || lookupStatus === 'found';

  const lipsesc = useMemo(() => campuriLipsaPasul1(valori), [valori]);

  /** Chihlimbariu = „mai ai de completat". Roşul rămâne pentru „ai greşit". */
  const clasaCamp = (camp: keyof Step1Data) =>
    arataGolurile && lipsesc.includes(camp)
      ? 'h-8 text-sm border-amber-400 bg-amber-50/50 focus-visible:ring-amber-400'
      : 'h-8 text-sm';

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

        /* 🟥 Se completează GOLURILE, nu se scrie peste om.
           Până la 13 aug 2026, butonul ăsta scria peste tot formularul —
           inclusiv cu şiruri goale, aşa că unde ANAF nu ştia, se ştergea ce
           scrisese omul. Acum ce a scris el rămâne, iar unde registrul spune
           altceva i se arată şi alege el. Vezi `imbinaDateleRegistrului`. */
        const imbinare = imbinaDateleRegistrului({ ...watch(), cui: cuiInput }, data);
        for (const { camp, valoare } of imbinare.completate) {
          setValue(camp, valoare as never, { shouldValidate: true });
        }
        if (!watch('cui')) {
          setValue('cui', data.cui || cuiInput);
        }
        setNepotriviri(imbinare.nepotriviri);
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

  /**
   * Caută singură, o dată, când formularul se deschide cu goluri.
   *
   * ## Ce se vedea
   *
   * Dealerul intra după plată, vedea denumirea firmei deja scrisă — şi
   * rubricile de telefon şi adresă goale şi galbene. Butonul „Verifică și
   * completează automat" e pe ecranul dinainte, la care el nu mai ajunge
   * niciodată: cine vine cu denumire de la înscriere aterizează direct pe
   * formularul plin. Aşa că butonul nu se apăsa nici o dată, deşi ANAF are
   * exact ce lipsea (probat pe ARTMEN: ANAF răspunde cu un telefon, în baza
   * noastră câmpul e gol).
   *
   * Comparaţie: ajutorul stătea într-o cameră prin care omul nu trecea.
   *
   * ## De ce e sigur acum, şi n-ar fi fost înainte
   *
   * Fiindcă `imbinaDateleRegistrului` completează DOAR golurile. Cât timp
   * căutarea scria peste tot formularul, o pornire automată ar fi şters în
   * tăcere ce scrisese omul.
   *
   * Se face O SINGURĂ dată (`cautatSingur`), altfel fiecare tastă ar chema
   * din nou ANAF.
   */
  const cautatSingur = useRef(false);
  /* Căutarea se reface la fiecare randare (închide peste starea formularului),
     deci nu poate sta în lista de dependenţe: efectul ar porni la fiecare
     tastă. Ţinem ULTIMA versiune într-un buzunar şi o chemăm de acolo. */
  const ultimaCautare = useRef(handleCuiLookup);
  ultimaCautare.current = handleCuiLookup;

  useEffect(() => {
    if (cautatSingur.current) return;
    if (phase !== 'details') return;
    if (lipsesc.length === 0) return;
    if (!cuiSchema.safeParse({ cui: cuiInput }).success) return;

    cautatSingur.current = true;
    void ultimaCautare.current();
  }, [phase, lipsesc.length, cuiInput]);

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
          <Label htmlFor="cui_input">
            CUI (Cod Unic de Identificare){' '}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
            <span className="sr-only">(obligatoriu)</span>
          </Label>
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
      <div aria-live="polite" className="space-y-3">
        {/* Ce lipseşte, numit pe nume. Stă primul fiindcă e singurul lucru care
            opreşte omul din drum — restul e informativ. */}
        {arataGolurile && lipsesc.length > 0 && (
          <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-md text-amber-800 text-sm">
            <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
            <span>
              Mai {lipsesc.length === 1 ? 'e nevoie de' : 'sunt necesare'}{' '}
              <strong>{lipsesc.map((camp) => ETICHETE_PASUL1[camp]).join(', ')}</strong>.{' '}
              {lipsesc.length === 1 ? 'Rubrica e marcată' : 'Rubricile sunt marcate'} mai jos.
            </span>
          </div>
        )}
        {arataGolurile && lipsesc.length === 0 && (
          <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-700 text-sm">
            <CheckCircle2 className="h-4 w-4 flex-shrink-0 mt-0.5" />
            <span>
              Datele firmei sunt complete. <strong>Verifică-le</strong> — se tipăresc pe contracte,
              oferte și facturi, iar registrul poate avea informații vechi.
            </span>
          </div>
        )}
        {lookupStatus === 'not_found' && (
          <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-md text-amber-700 text-sm">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span>CUI-ul nu a fost găsit în baza ANAF. Completează datele manual.</span>
          </div>
        )}
        {/* Registrul spune altceva. NU se aplică singur: el ştie varianta
            corectă — poate s-a mutat luna trecută, poate registrul e vechi.
            Decizie owner, 13 aug 2026. */}
        {nepotriviri.length > 0 && (
          <div className="p-3 bg-sky-50 border border-sky-200 rounded-md text-sky-900 text-sm space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <span>
                La ANAF {nepotriviri.length === 1 ? 'apare altceva' : 'apar alte valori'}. Nu am
                schimbat nimic — <strong>tu știi varianta corectă</strong>.
              </span>
            </div>
            <ul className="space-y-1.5 pl-6">
              {nepotriviri.map((n) => (
                <li key={n.camp} className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium">{n.eticheta}:</span>
                  <span className="line-through opacity-60">{n.alOmului}</span>
                  <span aria-hidden>→</span>
                  <span className="font-medium">{n.alRegistrului}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    onClick={() => {
                      setValue(n.camp, n.valoare as never, { shouldValidate: true });
                      setNepotriviri((lista) => lista.filter((x) => x.camp !== n.camp));
                    }}
                  >
                    Folosește varianta ANAF
                  </Button>
                </li>
              ))}
            </ul>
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
          <Label htmlFor="company_name">
            Denumire companie{' '}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
            <span className="sr-only">(obligatoriu)</span>
          </Label>
          <Input
            id="company_name"
            placeholder="SC Exemplu SRL"
            {...register('company_name')}
            disabled={isLoading}
            className={clasaCamp('company_name')}
          />
          {errors.company_name && (
            <p className="text-sm text-destructive">{errors.company_name.message}</p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="cui">
              CUI{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="cui"
              placeholder="RO12345678 sau 12345678"
              {...register('cui')}
              disabled={isLoading}
              className={clasaCamp('cui')}
            />
            {errors.cui && <p className="text-sm text-destructive">{errors.cui.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="reg_commerce">
              Nr. Reg. Comerț{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="reg_commerce"
              placeholder="J40/1234/2020"
              {...register('reg_commerce')}
              disabled={isLoading}
              className={clasaCamp('reg_commerce')}
            />
            {errors.reg_commerce && (
              <p className="text-sm text-destructive">{errors.reg_commerce.message}</p>
            )}
          </div>
        </div>

        {/* Capitalul social se tipăreşte pe fiecare factură a unui SRL
            (L31/1990 art. 74). ANAF acceptă factura şi fără el — legea, nu. */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="capital_social">
              Capital social (lei){' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="capital_social"
              type="number"
              min="1"
              step="0.01"
              placeholder="200"
              {...register('capital_social')}
              disabled={isLoading}
              className={clasaCamp('capital_social')}
            />
            {errors.capital_social && (
              <p className="text-sm text-destructive">{errors.capital_social.message}</p>
            )}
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
            <Label htmlFor="phone">
              Telefon companie{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="phone"
              placeholder="0721 234 567"
              {...register('phone')}
              disabled={isLoading}
              className={clasaCamp('phone')}
            />
            {errors.phone && <p className="text-sm text-destructive">{errors.phone.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">
              Email companie{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="contact@companie.ro"
              {...register('email')}
              disabled={isLoading}
              className={clasaCamp('email')}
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
          <Label htmlFor="address">
            Adresă{' '}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
            <span className="sr-only">(obligatoriu)</span>
          </Label>
          <Input
            id="address"
            placeholder="Str. Exemplu nr. 123"
            {...register('address')}
            disabled={isLoading}
            className={clasaCamp('address')}
          />
          {errors.address && <p className="text-sm text-destructive">{errors.address.message}</p>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label htmlFor="city">
              Oraș{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="city"
              placeholder="București"
              {...register('city')}
              disabled={isLoading}
              className={clasaCamp('city')}
            />
            {errors.city && <p className="text-sm text-destructive">{errors.city.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="county">
              Județ{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Select
              value={county}
              onValueChange={(value) => setValue('county', value, { shouldValidate: true })}
              disabled={isLoading}
            >
              <SelectTrigger className={clasaCamp('county')}>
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
