import { ActionItemsSection } from './ActionItemsSection';
import { PacingSection } from './PacingSection';
import { PersonalFunnelSection } from './PersonalFunnelSection';
import { TestDriveEngineSection } from './TestDriveEngineSection';

export const HomeTab = () => (
  <div>
    <ActionItemsSection />
    <TestDriveEngineSection />
    <PacingSection />
    <PersonalFunnelSection />
  </div>
);
