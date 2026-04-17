import { FormStepper } from '@/components/ui/form-stepper';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { ServiceFormPhotosTab } from '@/features/service-form/components/ServiceFormPhotosTab';
import { ServiceGeneralTab } from '@/features/service-form/components/ServiceGeneralTab';
import { ServiceItemsTab } from '@/features/service-form/components/ServiceItemsTab';
import { ServicePartsTab } from '@/features/service-form/components/ServicePartsTab';
import { useServiceFormUi } from '@/features/service-form/context/ServiceFormContext';
import { SERVICE_FORM_STEPS } from '@/hooks/useServiceForm';

export function ServiceFormContent() {
  const { activeTab, handleTabChange } = useServiceFormUi();

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="flex w-full flex-col gap-5">
      <FormStepper
        steps={SERVICE_FORM_STEPS}
        activeStep={activeTab}
        onStepChange={handleTabChange}
      />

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
