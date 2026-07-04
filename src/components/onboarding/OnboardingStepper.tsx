import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Step {
  id: number;
  title: string;
  description: string;
}

const steps: Step[] = [
  { id: 1, title: 'Companie', description: 'Datele companiei' },
  { id: 2, title: 'Documente', description: 'Bancă & reprezentant' },
  { id: 3, title: 'Profil', description: 'Profilul tău' },
];

interface OnboardingStepperProps {
  currentStep: number;
  onStepClick?: (step: number) => void;
  vertical?: boolean;
}

export const OnboardingStepper = ({
  currentStep,
  onStepClick,
  vertical,
}: OnboardingStepperProps) => {
  if (vertical) {
    return (
      <nav aria-label="Progress">
        <ol className="flex flex-col gap-2">
          {steps.map((step, stepIdx) => (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => step.id < currentStep && onStepClick?.(step.id)}
                disabled={step.id >= currentStep}
                className={cn(
                  'group flex items-center gap-3 w-full rounded-lg px-3 py-3 text-left transition-colors',
                  step.id === currentStep && 'bg-primary/5 ring-1 ring-primary/20',
                  step.id < currentStep && 'cursor-pointer hover:bg-muted/50',
                  step.id > currentStep && 'opacity-50'
                )}
              >
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-all',
                    step.id < currentStep && 'bg-primary text-primary-foreground shadow-sm',
                    step.id === currentStep && 'border-2 border-primary bg-primary/5 text-primary',
                    step.id > currentStep &&
                      'border-2 border-muted bg-muted/30 text-muted-foreground'
                  )}
                >
                  {step.id < currentStep ? <Check className="h-4 w-4" /> : step.id}
                </span>
                <div>
                  <span
                    className={cn(
                      'block text-sm font-medium',
                      step.id < currentStep && 'text-primary',
                      step.id === currentStep && 'text-foreground',
                      step.id > currentStep && 'text-muted-foreground'
                    )}
                  >
                    {step.title}
                  </span>
                  <span
                    className={cn(
                      'block text-xs',
                      step.id === currentStep ? 'text-muted-foreground' : 'text-muted-foreground/60'
                    )}
                  >
                    {step.description}
                  </span>
                </div>
              </button>
              {stepIdx !== steps.length - 1 && (
                <div className="flex justify-start pl-6 py-1">
                  <div
                    className={cn(
                      'w-0.5 h-4 rounded-full transition-colors',
                      step.id < currentStep ? 'bg-primary' : 'bg-muted'
                    )}
                    aria-hidden="true"
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
      </nav>
    );
  }

  return (
    <nav aria-label="Progress" className="mb-8 overflow-hidden">
      <ol className="flex items-center justify-center gap-0">
        {steps.map((step, stepIdx) => (
          <li key={step.id} className="relative flex items-center">
            <button
              type="button"
              onClick={() => step.id < currentStep && onStepClick?.(step.id)}
              disabled={step.id >= currentStep}
              className={cn(
                'group relative flex flex-col items-center w-20 sm:w-28',
                step.id < currentStep && 'cursor-pointer'
              )}
            >
              <span
                className={cn(
                  'relative z-10 flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold transition-all duration-300',
                  step.id < currentStep &&
                    'bg-primary text-primary-foreground shadow-sm shadow-primary/25',
                  step.id === currentStep &&
                    'border-2 border-primary bg-primary/5 text-primary ring-4 ring-primary/10',
                  step.id > currentStep && 'border-2 border-muted bg-muted/30 text-muted-foreground'
                )}
              >
                {step.id < currentStep ? <Check className="h-5 w-5" /> : step.id}
              </span>
              <span className="mt-2.5 text-center">
                <span
                  className={cn(
                    'block text-xs sm:text-sm font-medium',
                    step.id < currentStep && 'text-primary',
                    step.id === currentStep && 'text-foreground',
                    step.id > currentStep && 'text-muted-foreground'
                  )}
                >
                  {step.title}
                </span>
                <span
                  className={cn(
                    'hidden sm:block text-xs mt-0.5',
                    step.id === currentStep ? 'text-muted-foreground' : 'text-muted-foreground/60'
                  )}
                >
                  {step.description}
                </span>
              </span>
            </button>
            {stepIdx !== steps.length - 1 && (
              <div className="flex items-center mx-2 -mt-6">
                <div
                  className={cn(
                    'h-0.5 w-16 sm:w-24 rounded-full transition-colors duration-300',
                    step.id < currentStep ? 'bg-primary' : 'bg-muted'
                  )}
                  aria-hidden="true"
                />
              </div>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
};
