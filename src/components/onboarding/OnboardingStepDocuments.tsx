import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, FileText, Loader2, Plus, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MAX_BANK_ACCOUNTS, normalizeIban, ROMANIAN_IBAN } from '@/lib/bankAccounts';

/**
 * Onboarding step 2 — „Date pentru documente" (bancă + reprezentant legal).
 *
 * These fields print DIRECTLY on the generated documents (the CVC cadru
 * Preambul lists the IBAN/bank and „Reprezentată prin X în calitate de Y";
 * every PDF footer carries the bank identity), which is why they are part
 * of onboarding and not just Settings. They save onto the `dealerships`
 * row — the SAME columns the document chips resolve from
 * (useDocumentVariablesData) — closing the old gap where the owner's name
 * was written to a dead `contract_template` blob and contracts printed
 * „Reprezentată prin — în calitate de —".
 */

const stepDocumentsSchema = z.object({
  // Cel puțin un cont — subsolul fiecărui document și facturile depind de el,
  // iar poarta de finalizare a onboarding-ului îl cere. Al doilea e opțional;
  // vezi MAX_BANK_ACCOUNTS pentru ce încape pe subsol.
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
    .min(1, 'Adaugă cel puțin un cont bancar')
    .max(MAX_BANK_ACCOUNTS)
    .superRefine((accounts, ctx) => {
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
  representative_name: z.string().min(3, 'Numele reprezentantului este obligatoriu'),
  representative_title: z.string().min(2, 'Funcția reprezentantului este obligatorie'),
});

export type StepDocumentsData = z.infer<typeof stepDocumentsSchema>;

interface OnboardingStepDocumentsProps {
  defaultValues?: Partial<StepDocumentsData>;
  onNext: (data: StepDocumentsData) => void;
  onBack: () => void;
  isLoading?: boolean;
  /** Called on every edit so the parent can preserve typed data across step navigation. */
  onValuesChange?: (values: StepDocumentsData) => void;
}

export const OnboardingStepDocuments = ({
  defaultValues,
  onNext,
  onBack,
  isLoading,
  onValuesChange,
}: OnboardingStepDocumentsProps) => {
  const {
    register,
    control,
    handleSubmit,
    watch,
    getValues,
    formState: { errors },
  } = useForm<StepDocumentsData>({
    resolver: zodResolver(stepDocumentsSchema),
    defaultValues: {
      // Un rând gol dacă nu vine nimic — altfel pasul s-ar deschide fără niciun
      // câmp de completat, deși contul e obligatoriu.
      bank_accounts: defaultValues?.bank_accounts?.length
        ? defaultValues.bank_accounts
        : [{ iban: '', bank_name: '', bank_branch: '' }],
      representative_name: defaultValues?.representative_name || '',
      representative_title: defaultValues?.representative_title || '',
    },
  });

  const bankAccounts = useFieldArray({ control, name: 'bank_accounts' });

  // Lift current values to the parent on every keystroke so typed-but-unsaved
  // input survives Back / stepper navigation (which unmounts this step). Refresh
  // still restores from the DB, not this snapshot.
  useEffect(() => {
    const sub = watch(() => onValuesChange?.(getValues()));
    return () => sub.unsubscribe();
  }, [watch, getValues, onValuesChange]);

  return (
    <form onSubmit={handleSubmit(onNext)} className="space-y-6">
      <div className="bg-primary/5 border border-primary/20 rounded-md p-4">
        <div className="flex items-start gap-3">
          <FileText className="h-5 w-5 text-primary mt-0.5 shrink-0" />
          <p className="text-sm text-muted-foreground">
            Aceste date apar <span className="font-medium text-foreground">pe contracte</span>:
            contul bancar se tipărește în preambul și în subsolul fiecărui document, iar
            reprezentantul legal semnează în numele firmei („Reprezentată prin…").
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {/* Conturile bancare. Primul e cel principal — apare pe facturi și în
          preambulul contractului; subsolul le tipărește pe toate. */}
        {bankAccounts.fields.map((row, index) => (
          <div key={row.id} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 min-h-8">
                <Label htmlFor={`iban-${index}`}>
                  {index === 0 ? 'Cont IBAN *' : 'Al doilea cont IBAN *'}
                </Label>
                {index > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-destructive hover:text-destructive"
                    disabled={isLoading}
                    onClick={() => bankAccounts.remove(index)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Șterge
                  </Button>
                )}
              </div>
              <Input
                id={`iban-${index}`}
                placeholder="RO49 AAAA 1B31 0075 9384 0000"
                {...register(`bank_accounts.${index}.iban`)}
                disabled={isLoading}
                className="h-8 text-sm"
              />
              {errors.bank_accounts?.[index]?.iban && (
                <p className="text-sm text-destructive">
                  {errors.bank_accounts[index]?.iban?.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor={`bank_name-${index}`}>
                  Banca{' '}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                  <span className="sr-only">(obligatoriu)</span>
                </Label>
                <Input
                  id={`bank_name-${index}`}
                  placeholder="Banca Transilvania"
                  {...register(`bank_accounts.${index}.bank_name`)}
                  disabled={isLoading}
                  className="h-8 text-sm"
                />
                {errors.bank_accounts?.[index]?.bank_name && (
                  <p className="text-sm text-destructive">
                    {errors.bank_accounts[index]?.bank_name?.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                {/* „Sucursală" — aceeași vorbă ca în Setări → firmă și ca pe
                    fișele de citit (CompanyInfoTab, AdminDealerDetail) și ca
                    eticheta chip-ului din contractul cadru. Exemplul de mai jos
                    e cel care contează: valoarea trebuie să CONȚINĂ cuvântul,
                    fiindcă se tipărește ca atare. */}
                <Label htmlFor={`bank_branch-${index}`}>Sucursală</Label>
                <Input
                  id={`bank_branch-${index}`}
                  placeholder="Sucursala București"
                  {...register(`bank_accounts.${index}.bank_branch`)}
                  disabled={isLoading}
                  className="h-8 text-sm"
                />
              </div>
            </div>
          </div>
        ))}

        {bankAccounts.fields.length < MAX_BANK_ACCOUNTS && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8"
            disabled={isLoading}
            onClick={() => bankAccounts.append({ iban: '', bank_name: '', bank_branch: '' })}
          >
            <Plus className="mr-2 h-4 w-4" />
            Adaugă al doilea cont
          </Button>
        )}

        {/* Separator */}
        <div className="relative py-2">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-2 text-muted-foreground">Reprezentant legal</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="representative_name">
              Nume complet{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="representative_name"
              placeholder="Ion Popescu"
              {...register('representative_name')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.representative_name && (
              <p className="text-sm text-destructive">{errors.representative_name.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="representative_title">
              Funcție{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="representative_title"
              placeholder="Administrator"
              {...register('representative_title')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.representative_title && (
              <p className="text-sm text-destructive">{errors.representative_title.message}</p>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Persoana împuternicită să semneze contracte în numele firmei — de regulă administratorul.
          Dacă tu ești acela, trece-ți numele tău.
        </p>
      </div>

      <div className="flex gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={isLoading}
          className="h-8"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Înapoi
        </Button>
        <Button type="submit" className="flex-1 h-8" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Se salvează...
            </>
          ) : (
            'Continuă'
          )}
        </Button>
      </div>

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
