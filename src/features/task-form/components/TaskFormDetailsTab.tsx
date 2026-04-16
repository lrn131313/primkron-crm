import type { UseFormReturn } from 'react-hook-form';

import { TaskFormAttributesSection } from './sections/TaskFormAttributesSection';
import { TaskFormBasicsSection } from './sections/TaskFormBasicsSection';
import { TaskFormSchedulingSection } from './sections/TaskFormSchedulingSection';
import { type TaskFormValues } from './TaskFormFields';

interface TaskFormDetailsTabProps {
  form: UseFormReturn<TaskFormValues>;
}

/**
 * "Detalii" step — composes three stacked section cards (Customer pattern).
 * Each section is self-contained; this file only orchestrates the stack order.
 */
export function TaskFormDetailsTab({ form }: TaskFormDetailsTabProps) {
  return (
    <>
      <TaskFormBasicsSection form={form} />
      <TaskFormAttributesSection form={form} />
      <TaskFormSchedulingSection form={form} />
    </>
  );
}
