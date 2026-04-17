import { Check } from 'lucide-react';
import { Fragment, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export interface FormStepperStep {
  value: string;
  label: string;
}

interface FormStepperProps {
  steps: FormStepperStep[];
  activeStep: string;
  onStepChange: (value: string) => void;
}

/**
 * Shared multi-step form stepper — numbered circles + labels with connector lines.
 *
 * Responsive behavior:
 *   - ≥sm (640px+): static layout, full-width, no scroll.
 *   - <sm: horizontal scroll with auto-snap to active step. When `activeStep`
 *     changes (Continue/Back click), the active circle scrolls to center.
 *
 * Used by every multi-step form — Customer, Cars, Service, Tasks, Sales, Pipeline.
 */
export function FormStepper({ steps, activeStep, onStepChange }: FormStepperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeButtonRef = useRef<HTMLButtonElement>(null);

  const currentIdx = steps.findIndex((s) => s.value === activeStep);

  // Auto-scroll active step into center on mobile. On desktop (≥sm) the
  // container has `sm:overflow-visible` so this call is a no-op.
  useEffect(() => {
    const button = activeButtonRef.current;
    if (!button) return;
    button.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [activeStep]);

  return (
    <div
      ref={containerRef}
      className="flex items-start justify-between overflow-x-auto sm:overflow-visible scrollbar-primary pb-2 -mb-2"
    >
      {steps.map((step, idx) => {
        const isCompleted = idx < currentIdx;
        const isActive = idx === currentIdx;
        return (
          <Fragment key={step.value}>
            <button
              ref={isActive ? activeButtonRef : undefined}
              type="button"
              onClick={() => onStepChange(step.value)}
              className="flex flex-col items-center gap-1.5 min-w-[64px] shrink-0"
            >
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200',
                  isCompleted && 'bg-primary text-primary-foreground',
                  isActive &&
                    'bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2 ring-offset-background',
                  !isCompleted && !isActive && 'bg-muted text-muted-foreground'
                )}
              >
                {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
              </div>
              <p
                className={cn(
                  'text-xs transition-colors text-center',
                  isActive ? 'text-foreground font-semibold' : 'text-muted-foreground font-medium'
                )}
              >
                {step.label}
              </p>
            </button>
            {idx < steps.length - 1 && (
              <div
                className={cn(
                  'flex-1 h-px mt-4 mx-3 min-w-[24px] transition-colors duration-300',
                  idx < currentIdx ? 'bg-primary' : 'bg-border'
                )}
              />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
