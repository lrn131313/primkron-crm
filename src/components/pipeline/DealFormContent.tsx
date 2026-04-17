import type { UseFormReturn } from 'react-hook-form';

import { FormStepper } from '@/components/ui/form-stepper';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import {
  DEAL_FORM_STEPS,
  type DealFormValues,
  type DealNotesState,
  type TabValue,
} from '@/hooks/useDealForm';
import type { PipelineDeal } from '@/hooks/usePipeline';
import type { TeamMember } from '@/hooks/useTeamMembers';

import { DealBasicTab } from './DealBasicTab';
import { DealCommercialTab } from './DealCommercialTab';

interface DealFormContentProps {
  form: UseFormReturn<DealFormValues>;
  deal: PipelineDeal | null;
  activeTab: TabValue;
  onTabChange: (tab: string) => void;
  teamMembers: TeamMember[];
  notesState: DealNotesState | null;
  defaultCustomerId?: string;
  defaultCarId?: string;
}

export const DealFormContent = ({
  form,
  deal,
  activeTab,
  onTabChange,
  teamMembers,
  notesState,
  defaultCustomerId,
  defaultCarId,
}: DealFormContentProps) => {
  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="w-full">
      <FormStepper steps={DEAL_FORM_STEPS} activeStep={activeTab} onStepChange={onTabChange} />

      <TabsContent value="general" className="mt-4 space-y-5">
        <DealBasicTab
          form={form}
          deal={deal}
          teamMembers={teamMembers}
          defaultCustomerId={defaultCustomerId}
          defaultCarId={defaultCarId}
        />
      </TabsContent>

      <TabsContent value="comercial" className="mt-4 space-y-5">
        <DealCommercialTab form={form} />
      </TabsContent>
    </Tabs>
  );
};
