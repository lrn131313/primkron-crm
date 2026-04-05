import { Fragment } from 'react';
import { Check } from 'lucide-react';

import { Tabs, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { SERVICE_FORM_STEPS, type UseServiceFormResult } from '@/hooks/useServiceForm';
import { ServiceFormPhotosTab } from '@/components/service/ServiceFormPhotosTab';
import { ServiceGeneralTab } from '@/components/service/ServiceGeneralTab';
import { ServiceItemsTab } from '@/components/service/ServiceItemsTab';
import { ServicePartsTab } from '@/components/service/ServicePartsTab';

interface ServiceFormContentProps {
  form: UseServiceFormResult;
}

export function ServiceFormContent({ form }: ServiceFormContentProps) {
  const currentIdx = Math.max(
    0,
    SERVICE_FORM_STEPS.findIndex((item) => item.value === form.activeTab)
  );

  return (
    <Tabs value={form.activeTab} onValueChange={form.handleTabChange} className="w-full">
      <div className="flex items-start justify-between mb-2 overflow-x-auto pt-1 pb-2 -mt-1 scrollbar-primary">
        {SERVICE_FORM_STEPS.map((step, idx) => {
          const isCompleted = idx < currentIdx;
          const isActive = idx === currentIdx;
          return (
            <Fragment key={step.value}>
              <button
                type="button"
                onClick={() => form.handleTabChange(step.value)}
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

      <TabsContent value="general" className="space-y-5 mt-4">
        <ServiceGeneralTab form={form} />
      </TabsContent>

      <TabsContent value="lucrari" className="space-y-5 mt-4">
        <ServiceItemsTab form={form} />
      </TabsContent>

      <TabsContent value="piese" className="space-y-5 mt-4">
        <ServicePartsTab form={form} />
      </TabsContent>

      <TabsContent value="fotografii" className="space-y-5 mt-4">
        <ServiceFormPhotosTab
          order={form.order}
          pendingPhotos={form.pendingPhotos}
          onPendingChange={form.setPendingPhotos}
        />
      </TabsContent>
    </Tabs>
  );
}
