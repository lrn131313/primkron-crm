import { Check } from 'lucide-react';
import { Fragment } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { Tabs, TabsContent } from '@/components/ui/tabs';

import { TASK_FORM_STEPS, type TaskFormTabValue } from '@/hooks/useTaskForm';
import { cn } from '@/lib/utils';
import { TaskFormDetailsTab } from './TaskFormDetailsTab';
import type { TaskFormValues } from './TaskFormFields';
import { TaskFormRecurrenceTab } from './TaskFormRecurrenceTab';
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
      <div className="flex items-start justify-between overflow-x-auto scrollbar-primary">
        {TASK_FORM_STEPS.map((step, idx) => {
          const currentIdx = TASK_FORM_STEPS.findIndex((item) => item.value === activeTab);
          const isCompleted = idx < currentIdx;
          const isActive = idx === currentIdx;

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
                    idx < currentIdx ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
            </Fragment>
          );
        })}
      </div>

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

      <TabsContent
        value="recurenta"
        className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden"
      >
        <TaskFormRecurrenceTab form={form} />
      </TabsContent>
    </Tabs>
  );
}
