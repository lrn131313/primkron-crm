import { Fragment } from 'react';
import { Check } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import { Tabs, TabsContent } from '@/components/ui/tabs';
import {
  DEAL_FORM_STEPS,
  type DealFormValues,
  type DealNotesState,
  type TabValue,
} from '@/hooks/useDealForm';
import { cn } from '@/lib/utils';
import type { Car } from '@/hooks/useCars';
import type { Customer } from '@/hooks/useCustomers';
import type { TeamMember } from '@/hooks/useTeamMembers';
import type { PipelineDeal } from '@/hooks/usePipeline';

import { DealBasicTab } from './DealBasicTab';
import { DealCommercialTab } from './DealCommercialTab';
import { DealNotesTab } from './DealNotesTab';

interface DealFormContentProps {
  form: UseFormReturn<DealFormValues>;
  deal: PipelineDeal | null;
  activeTab: TabValue;
  onTabChange: (tab: string) => void;
  customers: Customer[];
  availableCars: Car[];
  teamMembers: TeamMember[];
  customerPopoverOpen: boolean;
  setCustomerPopoverOpen: (open: boolean) => void;
  carPopoverOpen: boolean;
  setCarPopoverOpen: (open: boolean) => void;
  notesState: DealNotesState | null;
  defaultCustomerId?: string;
  defaultCarId?: string;
}

export const DealFormContent = ({
  form,
  deal,
  activeTab,
  onTabChange,
  customers,
  availableCars,
  teamMembers,
  customerPopoverOpen,
  setCustomerPopoverOpen,
  carPopoverOpen,
  setCarPopoverOpen,
  notesState,
  defaultCustomerId,
  defaultCarId,
}: DealFormContentProps) => {
  const currentIdx = DEAL_FORM_STEPS.findIndex((step) => step.value === activeTab);

  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="w-full">
      <div className="mb-2 flex items-start justify-between overflow-x-auto pb-2 pt-1 scrollbar-primary">
        {DEAL_FORM_STEPS.map((step, idx) => {
          const stepIdx = DEAL_FORM_STEPS.findIndex((item) => item.value === step.value);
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
                </p>
              </button>
              {idx < DEAL_FORM_STEPS.length - 1 && (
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

      <TabsContent value="basic" className="mt-4 space-y-5">
        <DealBasicTab
          form={form}
          deal={deal}
          customers={customers}
          availableCars={availableCars}
          teamMembers={teamMembers}
          customerPopoverOpen={customerPopoverOpen}
          setCustomerPopoverOpen={setCustomerPopoverOpen}
          carPopoverOpen={carPopoverOpen}
          setCarPopoverOpen={setCarPopoverOpen}
          defaultCustomerId={defaultCustomerId}
          defaultCarId={defaultCarId}
        />
      </TabsContent>

      <TabsContent value="commercial" className="mt-4 space-y-5">
        <DealCommercialTab form={form} />
      </TabsContent>

      <TabsContent value="notes" className="mt-4 space-y-5">
        <DealNotesTab form={form} notesState={notesState} />
      </TabsContent>
    </Tabs>
  );
};
