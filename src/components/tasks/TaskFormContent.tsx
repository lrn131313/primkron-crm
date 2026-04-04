import { Fragment } from 'react';
import { Check } from 'lucide-react';

import { Tabs, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

import { TASK_FORM_STEPS, type TaskFormTabValue } from '@/hooks/useTaskForm';

import { TaskFormDetailsTab } from './TaskFormDetailsTab';
import { TaskFormRecurrenceTab } from './TaskFormRecurrenceTab';
import { TaskFormRelationsTab } from './TaskFormRelationsTab';
import { type TaskFormValues } from './TaskFormFields';
import type { UseFormReturn } from 'react-hook-form';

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
    <Tabs value={activeTab} onValueChange={onTabChange} className="w-full">
      <div className="flex items-start justify-between mb-2 overflow-x-auto pt-1 pb-2 -mt-1 scrollbar-primary">
        {TASK_FORM_STEPS.map((step, idx) => {
          const stepIdx = TASK_FORM_STEPS.findIndex((item) => item.value === step.value);
          const currentIdx = TASK_FORM_STEPS.findIndex((item) => item.value === activeTab);
          const isCompleted = stepIdx < currentIdx;
          const isActive = stepIdx === currentIdx;

          return (
            <Fragment key={step.value}>
              <button
                type="button"
                onClick={() => onTabChange(step.value)}
                className="flex flex-col items-center gap-1.5 min-w-[64px]"
              >
                <div
                  className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200',
                    isCompleted && 'bg-primary text-primary-foreground',
                    isActive &&
                      'bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2 ring-offset-background',
                    !isCompleted && !isActive && 'bg-muted text-muted-foreground'
                  )}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </div>
                <p
                  className={cn(
                    'text-xs transition-colors text-center',
                    isActive ? 'text-foreground font-semibold' : 'text-muted-foreground font-medium'
                  )}
                >
                  {step.label}
                  {step.sublabel && (
                    <>
                      <br />
                      <span className="text-[10px]">{step.sublabel}</span>
                    </>
                  )}
                </p>
              </button>
              {idx < TASK_FORM_STEPS.length - 1 && (
                <div
                  className={cn(
                    'flex-1 h-px mt-4 mx-3 min-w-[24px] transition-colors duration-300',
                    stepIdx < currentIdx ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
            </Fragment>
          );
        })}
      </div>

      <TabsContent value="details" className="space-y-5 mt-4">
        <TaskFormDetailsTab form={form} />
      </TabsContent>

      <TabsContent value="relations" className="space-y-5 mt-4">
        <TaskFormRelationsTab
          form={form}
          fixedCustomerId={fixedCustomerId}
          fixedCarId={fixedCarId}
          alwaysIncludeCarId={alwaysIncludeCarId}
        />
      </TabsContent>

      <TabsContent value="recurrence" className="space-y-5 mt-4">
        <TaskFormRecurrenceTab form={form} />
      </TabsContent>
    </Tabs>
  );
}
