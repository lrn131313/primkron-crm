import { DocumentSeriesTab } from '@/components/settings/DocumentSeriesTab';
import { EfacturaSettingsTab } from '@/components/settings/EfacturaSettingsTab';

const DocumentsSection = () => (
  <div className="space-y-8">
    <DocumentSeriesTab />
    <EfacturaSettingsTab />
  </div>
);

export default DocumentsSection;
