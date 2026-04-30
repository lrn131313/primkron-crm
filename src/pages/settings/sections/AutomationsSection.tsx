import { AutomationRulesTab } from '@/components/settings/AutomationRulesTab';
import SharedLinksSection from './SharedLinksSection';

const AutomationsSection = () => (
  <div className="space-y-8">
    <AutomationRulesTab />
    <SharedLinksSection />
  </div>
);

export default AutomationsSection;
