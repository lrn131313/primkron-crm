import { Fragment, lazy, Suspense } from 'react';
import { Check } from 'lucide-react';

import { Tabs } from '@/components/ui/tabs';
import { useCustomerFormContext } from '@/features/customer-form/context/CustomerFormContext';
import { STEPS, TABS } from '@/features/customer-form/schema';
import { cn } from '@/lib/utils';

// Tab bodies are lazy-loaded on demand. The Contact tab is the user's
// first stop so it's fetched eagerly relative to Documente/Marketing,
// but even this split keeps the orchestrator chunk tiny.
const ContactTab = lazy(() =>
  import('@/features/customer-form/components/ContactTab').then((m) => ({
    default: m.ContactTab,
  }))
);
const DocumenteTab = lazy(() =>
  import('@/features/customer-form/components/DocumenteTab').then((m) => ({
    default: m.DocumenteTab,
  }))
);
const MarketingTab = lazy(() =>
  import('@/features/customer-form/components/MarketingTab').then((m) => ({
    default: m.MarketingTab,
  }))
);

const TabFallback = () => (
  <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
    Se încarcă...
  </div>
);

/**
 * Customer form body: step indicator plus the three lazy-loaded tab
 * bodies. State is read from <CustomerFormProvider> inside each tab;
 * this orchestrator only owns the tab FSM plumbing.
 */
export const CustomerFormContent = () => {
  const { activeTab, handleTabChange: onTabChange } = useCustomerFormContext();

  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="flex w-full flex-col gap-5">
      {/* Step Indicator */}
      <div className="flex items-start justify-between">
        {STEPS.map((step, idx) => {
          const stepIdx = TABS.indexOf(step.value);
          const currentIdx = TABS.indexOf(activeTab);
          const isCompleted = stepIdx < currentIdx;
          const isActive = stepIdx === currentIdx;
          return (
            <Fragment key={step.value}>
              <button
                type="button"
                onClick={() => onTabChange(step.value)}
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
              {idx < STEPS.length - 1 && (
                <div
                  className={cn(
                    'flex-1 h-px mt-4 mx-3 transition-colors duration-300',
                    stepIdx < currentIdx ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
            </Fragment>
          );
        })}
      </div>

      <Suspense fallback={<TabFallback />}>
        <ContactTab />
      </Suspense>

      <Suspense fallback={<TabFallback />}>
        <DocumenteTab />
      </Suspense>

      <Suspense fallback={<TabFallback />}>
        <MarketingTab />
      </Suspense>
    </Tabs>
  );
};
