import { Tabs, TabsContent } from '@/components/ui/tabs';
import { FormStepper } from '@/components/ui/form-stepper';
import { DateTab } from '@/features/document-form/components/DateTab';
import { NoteTab } from '@/features/document-form/components/NoteTab';
import { PartiTab } from '@/features/document-form/components/PartiTab';
import { TipDocTab } from '@/features/document-form/components/TipDocTab';
import { useDocumentFormUi } from '@/features/document-form/context/DocumentFormContext';
import { STEPS } from '@/features/document-form/schema';

export function DocumentFormContent() {
  const { activeTab, handleTabChange } = useDocumentFormUi();

  return (
    <Tabs
      value={activeTab}
      onValueChange={handleTabChange}
      className="flex w-full flex-col gap-5"
    >
      <FormStepper steps={STEPS} activeStep={activeTab} onStepChange={handleTabChange} />
      <TabsContent value="tip" className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden">
        <TipDocTab />
      </TabsContent>
      <TabsContent value="parti" className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden">
        <PartiTab />
      </TabsContent>
      <TabsContent value="date" className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden">
        <DateTab />
      </TabsContent>
      <TabsContent value="note" className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden">
        <NoteTab />
      </TabsContent>
    </Tabs>
  );
}
