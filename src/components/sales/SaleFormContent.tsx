import { FormStepper } from '@/components/ui/form-stepper';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { useSaleFormUi } from '@/features/sale-form/context/SaleFormContext';
import { SALE_FORM_STEPS, type SaleFormTab } from '@/features/sale-form/schema';
import { SaleFormBasicsTab } from './SaleFormBasicsTab';
import { SaleFormDeliveryTab } from './SaleFormDeliveryTab';
import { SaleFormNotesTab } from './SaleFormNotesTab';

export function SaleFormContent() {
  const { activeTab, handleTabChange } = useSaleFormUi();

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) => handleTabChange(value as SaleFormTab)}
      className="flex w-full flex-col gap-5"
    >
      <FormStepper
        steps={SALE_FORM_STEPS}
        activeStep={activeTab}
        onStepChange={(value) => handleTabChange(value as SaleFormTab)}
      />

      <TabsContent
        value="general"
        className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5"
      >
        <SaleFormBasicsTab />
      </TabsContent>

      <TabsContent
        value="livrare"
        className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5"
      >
        <SaleFormDeliveryTab />
      </TabsContent>

      <TabsContent
        value="note"
        className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5"
      >
        <SaleFormNotesTab />
      </TabsContent>
    </Tabs>
  );
}
