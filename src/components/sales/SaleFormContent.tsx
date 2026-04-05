import { Fragment } from 'react';
import { Check } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import { Tabs, TabsContent } from '@/components/ui/tabs';
import type { Car } from '@/hooks/useCars';
import type { Customer } from '@/hooks/useCustomers';
import type { TeamMember } from '@/hooks/useTeamMembers';
import { SALE_FORM_TABS, type SaleFormTab, type SaleFormValues } from '@/hooks/useSaleForm';
import { cn } from '@/lib/utils';
import { SaleFormBasicsTab } from './SaleFormBasicsTab';
import { SaleFormDeliveryTab } from './SaleFormDeliveryTab';
import { SaleFormNotesTab } from './SaleFormNotesTab';

interface SaleFormContentProps {
  form: UseFormReturn<SaleFormValues>;
  activeTab: SaleFormTab;
  onTabChange: (tab: SaleFormTab) => void;
  customers: Customer[];
  cars: Car[];
  teamMembers: TeamMember[];
  fixedCustomerId?: string;
  fixedCarId?: string;
  disableAgentSelect?: boolean;
}

const STEPS: Array<{ value: SaleFormTab; label: string; sublabel?: string }> = [
  { value: 'general', label: 'Bază', sublabel: 'și comercial' },
  { value: 'livrare', label: 'Livrare' },
  { value: 'note', label: 'Note' },
];

export function SaleFormContent({
  form,
  activeTab,
  onTabChange,
  customers,
  cars,
  teamMembers,
  fixedCustomerId,
  fixedCarId,
  disableAgentSelect = false,
}: SaleFormContentProps) {
  return (
    <Tabs value={activeTab} onValueChange={(value) => onTabChange(value as SaleFormTab)}>
      <div className="mb-2 flex items-start justify-between overflow-x-auto pb-2 pt-1 scrollbar-primary">
        {STEPS.map((step, idx) => {
          const stepIdx = SALE_FORM_TABS.indexOf(step.value);
          const currentIdx = SALE_FORM_TABS.indexOf(activeTab);
          const isCompleted = stepIdx < currentIdx;
          const isActive = stepIdx === currentIdx;

          return (
            <Fragment key={step.value}>
              <button
                type="button"
                onClick={() => onTabChange(step.value)}
                className="flex min-w-[64px] flex-col items-center gap-1.5"
              >
                <div
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition-all duration-200',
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
                    'text-center text-xs transition-colors',
                    isActive ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'
                  )}
                >
                  {step.label}
                  {step.sublabel && (
                    <>
                      <br />
                      <span className="text-[10px]">{step.sublabel}</span>
                    </>
                  )}
                </p>
              </button>
              {idx < STEPS.length - 1 && (
                <div
                  className={cn(
                    'mx-3 mt-4 h-px min-w-[24px] flex-1 transition-colors duration-300',
                    stepIdx < currentIdx ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
            </Fragment>
          );
        })}
      </div>

      <TabsContent value="general" className="mt-4 space-y-5">
        <SaleFormBasicsTab
          form={form}
          customers={customers}
          cars={cars}
          teamMembers={teamMembers}
          fixedCustomerId={fixedCustomerId}
          fixedCarId={fixedCarId}
          disableAgentSelect={disableAgentSelect}
        />
      </TabsContent>

      <TabsContent value="livrare" className="mt-4 space-y-5">
        <SaleFormDeliveryTab form={form} />
      </TabsContent>

      <TabsContent value="note" className="mt-4 space-y-5">
        <SaleFormNotesTab form={form} />
      </TabsContent>
    </Tabs>
  );
}
