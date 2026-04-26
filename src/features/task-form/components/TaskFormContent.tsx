import type { UseFormReturn } from 'react-hook-form';
import { FormStepper } from '@/components/ui/form-stepper';
import { Tabs, TabsContent } from '@/components/ui/tabs';

import { TASK_FORM_STEPS, type TaskFormTabValue } from '@/hooks/useTaskForm';
import { TaskFormDetailsTab } from './TaskFormDetailsTab';
import type { TaskFormValues } from './TaskFormFields';
import { TaskFormRelationsTab } from './TaskFormRelationsTab';

interface TaskFormContentProps {
  form: UseFormReturn<TaskFormValues>;
  activeTab: TaskFormTabValue;
  onTabChange: (tab: string) => void;
  fixedCustomerId?: string | null;
  fixedCarId?: string | null;
  alwaysIncludeCarId?: string | null;
}

export function TaskFormContent({
  form,
  activeTab,
  onTabChange,
  fixedCustomerId,
  fixedCarId,
  alwaysIncludeCarId,
}: TaskFormContentProps) {
  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="flex w-full flex-col gap-5">
      <FormStepper steps={[...TASK_FORM_STEPS]} activeStep={activeTab} onStepChange={onTabChange} />

      <TabsContent
        value="detalii"
        className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden"
      >
        <TaskFormDetailsTab form={form} />
      </TabsContent>

      <TabsContent
        value="legaturi"
        className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden"
      >
        <TaskFormRelationsTab
          form={form}
          fixedCustomerId={fixedCustomerId}
          fixedCarId={fixedCarId}
          alwaysIncludeCarId={alwaysIncludeCarId}
        />
      </TabsContent>
    </Tabs>
  );
}
