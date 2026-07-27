import { CarDocumentsCard } from '@/components/cars/CarDocumentsCard';
import { CarEquipmentTab } from '@/components/cars/CarEquipmentTab';
import { TabsContent } from '@/components/ui/tabs';
import { useCarFormEquipment } from '@/features/car-form/context/CarFormContext';

export function EquipmentTab() {
  const {
    selectedEquipment,
    setSelectedEquipment,
    customFeaturesText,
    setCustomFeaturesText,
    selectedDocuments,
    setSelectedDocuments,
    customDocumentsText,
    setCustomDocumentsText,
  } = useCarFormEquipment();

  return (
    <TabsContent
      value="echipament"
      className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden"
    >
      {/* Actele stau deasupra dotărilor: sunt unsprezece rânduri, ajung pe
          contract, iar dotările sunt un teanc de categorii pliabile care le-ar
          împinge sub linia de vizibilitate. */}
      <CarDocumentsCard
        selectedDocuments={selectedDocuments}
        customDocuments={customDocumentsText}
        onDocumentsChange={setSelectedDocuments}
        onCustomDocumentsChange={setCustomDocumentsText}
      />
      <CarEquipmentTab
        selectedFeatures={selectedEquipment}
        customFeatures={customFeaturesText}
        onFeaturesChange={setSelectedEquipment}
        onCustomFeaturesChange={setCustomFeaturesText}
      />
    </TabsContent>
  );
}
