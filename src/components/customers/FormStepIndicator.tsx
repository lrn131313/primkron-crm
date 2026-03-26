import type { TabValue } from './customer-form-types';
import { STEPS } from './customer-form-types';

interface FormStepIndicatorProps {
  activeTab: TabValue;
  onTabChange: (tab: TabValue) => void;
}

export const FormStepIndicator = ({ activeTab, onTabChange }: FormStepIndicatorProps) => {
  const activeIndex = STEPS.findIndex((s) => s.value === activeTab);

  return (
    <div className="flex items-center justify-center gap-2" role="tablist">
      {STEPS.map((step, index) => {
        const isActive = step.value === activeTab;
        const isCompleted = index < activeIndex;

        return (
          <div key={step.value} className="flex items-center gap-2">
            {index > 0 && (
              <div className={`h-px w-8 ${isCompleted || isActive ? 'bg-primary' : 'bg-border'}`} />
            )}
            <button
              type="button"
              role="tab"
              aria-current={isActive ? 'step' : undefined}
              aria-selected={isActive}
              onClick={() => onTabChange(step.value)}
              className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors ${
                isActive
                  ? 'bg-primary text-primary-foreground font-medium'
                  : isCompleted
                    ? 'text-primary hover:bg-muted'
                    : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${
                  isActive
                    ? 'bg-primary-foreground text-primary'
                    : isCompleted
                      ? 'bg-primary/10 text-primary'
                      : 'bg-muted text-muted-foreground'
                }`}
              >
                {index + 1}
              </span>
              <span className="hidden sm:inline">{step.label}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
};
