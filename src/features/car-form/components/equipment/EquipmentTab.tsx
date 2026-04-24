import { CarEquipmentTab } from '@/components/cars/CarEquipmentTab';
import { TabsContent } from '@/components/ui/tabs';
import { useCarFormEquipment } from '@/features/car-form/context/CarFormContext';

export function EquipmentTab() {
  const { selectedEquipment, setSelectedEquipment, customFeaturesText, setCustomFeaturesText } =
    useCarFormEquipment();

  return (
    <TabsContent
      value="echipament"
      className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden"
    >
      <CarEquipmentTab
        selectedFeatures={selectedEquipment}
        customFeatures={customFeaturesText}
        onFeaturesChange={setSelectedEquipment}
        onCustomFeaturesChange={setCustomFeaturesText}
      />
    </TabsContent>
  );
}
