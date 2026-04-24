import { FormStepper } from '@/components/ui/form-stepper';
import { Tabs } from '@/components/ui/tabs';
import { BasicInfoTab } from '@/features/car-form/components/basic/BasicInfoTab';
import { DetailsTab } from '@/features/car-form/components/details/DetailsTab';
import { EquipmentTab } from '@/features/car-form/components/equipment/EquipmentTab';
import { ImagesTab } from '@/features/car-form/components/images/ImagesTab';
import { PricingTab } from '@/features/car-form/components/pricing/PricingTab';
import { TechnicalSpecsTab } from '@/features/car-form/components/technical/TechnicalSpecsTab';
import { useCarFormTabNav } from '@/features/car-form/context/CarFormContext';
import { STEPS } from '@/hooks/useCarForm';

// ─── Component ──────────────────────────────────────────────────────────────
// Thin orchestrator — each tab is a self-contained component under
// src/features/car-form/components/{tab}/*.tsx that subscribes to the
// CarFormContext directly. Mirrors Customer's gold-standard layout.

export const CarFormContent = () => {
  const { activeTab, handleTabChange: onTabChange } = useCarFormTabNav();

  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="flex w-full flex-col gap-5">
      <FormStepper steps={STEPS} activeStep={activeTab} onStepChange={onTabChange} />

      <BasicInfoTab />
      <TechnicalSpecsTab />
      <DetailsTab />
      <PricingTab />
      <EquipmentTab />
      <ImagesTab />
    </Tabs>
  );
};
