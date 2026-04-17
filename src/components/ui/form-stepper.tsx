import { Check } from 'lucide-react';
import { Fragment } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
 * Shared multi-step form stepper.
 *
 * Mobile (<sm / 640px): compact dropdown with "N/Total · Label" + progress bar.
 *   Tapping the dropdown opens the full step list; Continue/Back updates the
 *   trigger text + progress fill live (driven by `activeStep`).
 *
 * Desktop (≥sm): numbered circles + labels with connector lines.
 *
 * Used by every multi-step form — Customer, Cars, Service, Tasks, Sales, Pipeline.
 */
export function FormStepper({ steps, activeStep, onStepChange }: FormStepperProps) {
  const currentIdx = steps.findIndex((s) => s.value === activeStep);
  const currentStep = steps[currentIdx];
  const progress = steps.length > 0 ? (currentIdx + 1) / steps.length : 0;

  return (
    <>
      {/* ── MOBILE: dropdown + progress bar ── */}
      <div className="sm:hidden flex flex-col gap-2">
        <Select value={activeStep} onValueChange={onStepChange}>
          <SelectTrigger className="h-10 text-sm">
            <SelectValue>
              <span className="font-medium">
                <span className="text-muted-foreground">
                  {currentIdx + 1}/{steps.length}
                </span>
                {currentStep && (
                  <>
                    <span className="text-muted-foreground mx-1.5">·</span>
                    {currentStep.label}
                  </>
                )}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {steps.map((step, idx) => (
              <SelectItem key={step.value} value={step.value}>
                <span className="flex items-center gap-2">
                  <span className="text-muted-foreground text-xs">
                    {idx + 1}/{steps.length}
                  </span>
                  <span>{step.label}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>

      {/* ── DESKTOP: numbered circles + connectors ── */}
      <div className="hidden sm:flex items-start justify-between">
        {steps.map((step, idx) => {
          const isCompleted = idx < currentIdx;
          const isActive = idx === currentIdx;
          return (
            <Fragment key={step.value}>
              <button
                type="button"
                onClick={() => onStepChange(step.value)}
                className="flex flex-col items-center gap-1.5 min-w-[64px]"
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
                    'flex-1 h-px mt-4 mx-3 transition-colors duration-300',
                    idx < currentIdx ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
            </Fragment>
          );
        })}
      </div>
    </>
  );
}
