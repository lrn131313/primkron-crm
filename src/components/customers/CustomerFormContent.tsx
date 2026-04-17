import { lazy, Suspense } from 'react';

import { FormStepper } from '@/components/ui/form-stepper';
import { Tabs } from '@/components/ui/tabs';
import { useCustomerFormUi } from '@/features/customer-form/context/CustomerFormContext';
import { STEPS } from '@/features/customer-form/schema';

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
  const { activeTab, handleTabChange: onTabChange } = useCustomerFormUi();

  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="flex w-full flex-col gap-5">
      <FormStepper steps={STEPS} activeStep={activeTab} onStepChange={onTabChange} />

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
