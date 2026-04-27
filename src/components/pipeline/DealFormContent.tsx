import { FormStepper } from '@/components/ui/form-stepper';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { useDealFormUi } from '@/features/deal-form/context/DealFormContext';
import { DEAL_FORM_STEPS } from '@/features/deal-form/schema';

import { DealBasicTab } from './DealBasicTab';
import { DealCommercialTab } from './DealCommercialTab';

export const DealFormContent = () => {
  const { activeTab, handleTabChange } = useDealFormUi();

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="flex w-full flex-col gap-5">
      <FormStepper steps={DEAL_FORM_STEPS} activeStep={activeTab} onStepChange={handleTabChange} />

      <TabsContent value="general" className="mt-0 space-y-5">
        <DealBasicTab />
      </TabsContent>

      <TabsContent value="comercial" className="mt-0 space-y-5">
        <DealCommercialTab />
      </TabsContent>
    </Tabs>
  );
};
