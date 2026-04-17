import type { UseFormReturn } from 'react-hook-form';

import { FormStepper } from '@/components/ui/form-stepper';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import type { SaleFormTab, SaleFormValues } from '@/hooks/useSaleForm';
import type { TeamMember } from '@/hooks/useTeamMembers';
import { SaleFormBasicsTab } from './SaleFormBasicsTab';
import { SaleFormDeliveryTab } from './SaleFormDeliveryTab';

interface SaleFormContentProps {
  form: UseFormReturn<SaleFormValues>;
  activeTab: SaleFormTab;
  onTabChange: (tab: SaleFormTab) => void;
  teamMembers: TeamMember[];
  fixedCustomerId?: string;
  fixedCarId?: string;
  disableAgentSelect?: boolean;
}

const STEPS: Array<{ value: SaleFormTab; label: string; sublabel?: string }> = [
  { value: 'general', label: 'Bază', sublabel: 'și comercial' },
  { value: 'livrare', label: 'Livrare' },
];

export function SaleFormContent({
  form,
  activeTab,
  onTabChange,
  teamMembers,
  fixedCustomerId,
  fixedCarId,
  disableAgentSelect = false,
}: SaleFormContentProps) {
  return (
    <Tabs value={activeTab} onValueChange={(value) => onTabChange(value as SaleFormTab)}>
      <FormStepper steps={STEPS} activeStep={activeTab} onStepChange={onTabChange} />

      <TabsContent value="general" className="mt-4 space-y-5">
        <SaleFormBasicsTab
          form={form}
          teamMembers={teamMembers}
          fixedCustomerId={fixedCustomerId}
          fixedCarId={fixedCarId}
          disableAgentSelect={disableAgentSelect}
        />
      </TabsContent>

      <TabsContent value="livrare" className="mt-4 space-y-5">
        <SaleFormDeliveryTab form={form} />
      </TabsContent>
    </Tabs>
  );
}
