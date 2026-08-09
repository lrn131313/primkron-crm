import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, CheckCircle, Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const step2Schema = z.object({
  first_name: z.string().min(2, 'Prenumele este obligatoriu'),
  last_name: z.string().min(2, 'Numele de familie este obligatoriu'),
  // Optional (2026-07-04): nothing on the generated documents reads it —
  // the legal representative comes from dealerships.representative_* — it
  // only shows on the team page ('Nespecificată' fallback).
  position: z.string().optional(),
  phone: z
    .string()
    .optional()
    .refine(
      (val) => !val || /^(\+40|0)[1-9]\d{8}$/.test(val),
      'Format valid: 0721234567 sau +40721234567'
    ),
});

export type Step2Data = z.infer<typeof step2Schema>;

interface OnboardingStep2Props {
  defaultValues?: Partial<Step2Data>;
  onComplete: (data: Step2Data) => void;
  onBack: () => void;
  isLoading?: boolean;
  /** Called on every edit so the parent can preserve typed data across step navigation. */
  onValuesChange?: (values: Step2Data) => void;
}

export const OnboardingStep2 = ({
  defaultValues,
  onComplete,
  onBack,
  isLoading,
  onValuesChange,
}: OnboardingStep2Props) => {
  const {
    register,
    handleSubmit,
    watch,
    getValues,
    formState: { errors },
  } = useForm<Step2Data>({
    resolver: zodResolver(step2Schema),
    defaultValues: {
      first_name: defaultValues?.first_name || '',
      last_name: defaultValues?.last_name || '',
      position: defaultValues?.position || '',
      phone: defaultValues?.phone || '',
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
    <form onSubmit={handleSubmit(onComplete)} className="space-y-6">
      <div className="bg-green-50 border border-green-200 rounded-md p-4 mb-6">
        <div className="flex items-start gap-3">
          <CheckCircle className="h-5 w-5 text-green-600 mt-0.5" />
          <div>
            <h4 className="font-medium text-green-800">Aproape gata!</h4>
            <p className="text-sm text-green-700">
              Acestea sunt datele contului tău de proprietar — numele tău apare pe documentele pe
              care le întocmești.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="first_name">
              Prenume{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="first_name"
              placeholder="Ion"
              {...register('first_name')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.first_name && (
              <p className="text-sm text-destructive">{errors.first_name.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="last_name">
              Nume de familie{' '}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(obligatoriu)</span>
            </Label>
            <Input
              id="last_name"
              placeholder="Popescu"
              {...register('last_name')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.last_name && (
              <p className="text-sm text-destructive">{errors.last_name.message}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="position">Funcție</Label>
            <Input
              id="position"
              placeholder="Administrator"
              {...register('position')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.position && (
              <p className="text-sm text-destructive">{errors.position.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Telefon personal</Label>
            <Input
              id="phone"
              placeholder="0721 234 567"
              {...register('phone')}
              disabled={isLoading}
              className="h-8 text-sm"
            />
            {errors.phone && <p className="text-sm text-destructive">{errors.phone.message}</p>}
          </div>
        </div>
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
              Se finalizează...
            </>
          ) : (
            'Finalizează configurarea'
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
