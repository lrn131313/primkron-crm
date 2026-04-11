import { useWatch } from 'react-hook-form';

import { TabsContent } from '@/components/ui/tabs';
import { AddressSection } from '@/features/customer-form/components/contact/AddressSection';
import { GdprSection } from '@/features/customer-form/components/contact/GdprSection';
import { LeadSection } from '@/features/customer-form/components/contact/LeadSection';
import { PfIdentitySection } from '@/features/customer-form/components/contact/PfIdentitySection';
import { PjCompanySection } from '@/features/customer-form/components/contact/PjCompanySection';
import { VehicleInterestSection } from '@/features/customer-form/components/contact/VehicleInterestSection';
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';

/**
 * "Contact & Locație" tab body — dispatches to per-section components.
 * Only subscribes to `customer_type` so toggling PF/PJ swaps the top
 * section without re-rendering the rest.
 */
export const ContactTab = () => {
  const { form } = useCustomerFormInstance();
  const customerType = useWatch({ control: form.control, name: 'customer_type' });

  return (
    <TabsContent
      value="contact"
      className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5"
    >
      {customerType === 'individual' ? <PfIdentitySection /> : <PjCompanySection />}
      <AddressSection />
      <LeadSection />
      <VehicleInterestSection />
      <GdprSection />
    </TabsContent>
  );
};

export default ContactTab;
