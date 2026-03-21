import { BrandingTab } from '@/components/settings/BrandingTab';
import { CompanyInfoTab } from '@/components/settings/CompanyInfoTab';

const CompanySection = () => (
  <div className="space-y-6">
    <CompanyInfoTab />
    <BrandingTab />
  </div>
);

export default CompanySection;
