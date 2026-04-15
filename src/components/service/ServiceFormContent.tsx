import { Check } from 'lucide-react';
import { Fragment } from 'react';

import { Tabs, TabsContent } from '@/components/ui/tabs';
import { ServiceFormPhotosTab } from '@/features/service-form/components/ServiceFormPhotosTab';
import { ServiceGeneralTab } from '@/features/service-form/components/ServiceGeneralTab';
import { ServiceItemsTab } from '@/features/service-form/components/ServiceItemsTab';
import { ServicePartsTab } from '@/features/service-form/components/ServicePartsTab';
import { useServiceFormUi } from '@/features/service-form/context/ServiceFormContext';
import { SERVICE_FORM_STEPS } from '@/hooks/useServiceForm';
import { cn } from '@/lib/utils';

export function ServiceFormContent() {
  const { activeTab, handleTabChange } = useServiceFormUi();

  const currentIdx = Math.max(
    0,
    SERVICE_FORM_STEPS.findIndex((item) => item.value === activeTab)
  );

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="flex w-full flex-col gap-5">
      <div className="flex items-start justify-between">
        {SERVICE_FORM_STEPS.map((step, idx) => {
          const isCompleted = idx < currentIdx;
          const isActive = idx === currentIdx;
          return (
            <Fragment key={step.value}>
              <button
                type="button"
                onClick={() => handleTabChange(step.value)}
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
              {idx < SERVICE_FORM_STEPS.length - 1 && (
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

      <TabsContent
        value="general"
        className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden"
      >
        <ServiceGeneralTab />
      </TabsContent>

      <TabsContent
        value="lucrari"
        className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden"
      >
        <ServiceItemsTab />
      </TabsContent>

      <TabsContent value="piese" className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden">
        <ServicePartsTab />
      </TabsContent>

      <TabsContent
        value="fotografii"
        className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden"
      >
        <ServiceFormPhotosTab />
      </TabsContent>
    </Tabs>
  );
}
