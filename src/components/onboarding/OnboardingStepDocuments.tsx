import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, FileText, Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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

const ROMANIAN_IBAN = /^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$/;

const stepDocumentsSchema = z.object({
  iban: z
    .string()
    .min(1, 'IBAN-ul este obligatoriu')
    .refine(
      (val) => ROMANIAN_IBAN.test(val.replace(/\s/g, '').toUpperCase()),
      'Format valid: RO49 AAAA 1B31 0075 9384 0000 (24 caractere)'
    ),
  bank_name: z.string().min(2, 'Banca este obligatorie'),
  bank_branch: z.string().optional(),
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
    handleSubmit,
    watch,
    getValues,
    formState: { errors },
  } = useForm<StepDocumentsData>({
    resolver: zodResolver(stepDocumentsSchema),
    defaultValues: {
      iban: defaultValues?.iban || '',
      bank_name: defaultValues?.bank_name || '',
      bank_branch: defaultValues?.bank_branch || '',
      representative_name: defaultValues?.representative_name || '',
      representative_title: defaultValues?.representative_title || '',
    },
  });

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
        <div className="space-y-2">
          <Label htmlFor="iban">Cont IBAN *</Label>
          <Input
            id="iban"
            placeholder="RO49 AAAA 1B31 0075 9384 0000"
            {...register('iban')}
            disabled={isLoading}
            className="h-8 text-sm"
          />
          {errors.iban && <p className="text-sm text-destructive">{errors.iban.message}</p>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="bank_name">Banca *</Label>
            <Input
              id="bank_name"
              placeholder="Banca Transilvania"
              {...register('bank_name')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.bank_name && (
              <p className="text-sm text-destructive">{errors.bank_name.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="bank_branch">Sucursala</Label>
            <Input
              id="bank_branch"
              placeholder="Sucursala București"
              {...register('bank_branch')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
          </div>
        </div>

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
            <Label htmlFor="representative_name">Nume complet *</Label>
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
            <Label htmlFor="representative_title">Funcție *</Label>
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
