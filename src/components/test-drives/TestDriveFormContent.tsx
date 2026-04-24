import { Car } from 'lucide-react';

import { BasicsSection } from '@/features/test-drive-form/components/BasicsSection';
import { MileageSection } from '@/features/test-drive-form/components/MileageSection';
import { OutcomeSection } from '@/features/test-drive-form/components/OutcomeSection';
import { ScheduleSection } from '@/features/test-drive-form/components/ScheduleSection';

/**
 * Page form body — renders the four test-drive sections inside a single
 * INV-29 plain `bg-card` container (no gradients). The sections all
 * subscribe to the form via the instance context, so this component
 * takes no props. Wrap with `<TestDriveFormProvider>` at the page level.
 */
export function TestDriveFormContent() {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Car className="h-4 w-4 text-primary" />
          Programare
        </h3>
      </div>
      <BasicsSection />
      <ScheduleSection />
      <MileageSection />
      <OutcomeSection />
    </div>
  );
}
