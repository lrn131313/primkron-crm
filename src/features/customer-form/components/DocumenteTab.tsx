import { useWatch } from 'react-hook-form';

import { TabsContent } from '@/components/ui/tabs';
import { PfBankAndLicenseCard } from '@/features/customer-form/components/documente/PfBankAndLicenseCard';
import { PfCnpCard } from '@/features/customer-form/components/documente/PfCnpCard';
import { PfIdentityCard } from '@/features/customer-form/components/documente/PfIdentityCard';
import { PjBankCard } from '@/features/customer-form/components/documente/PjBankCard';
import { PjContactPersonCard } from '@/features/customer-form/components/documente/PjContactPersonCard';
import { PjRepresentativeCard } from '@/features/customer-form/components/documente/PjRepresentativeCard';
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';

/**
 * "Documente" tab body — dispatches to per-card components. PF renders
 * CNP/CI/Bank cards; PJ renders Bank/Representative/Contact-person cards.
 */
export const DocumenteTab = () => {
  const { form } = useCustomerFormInstance();
  const customerType = useWatch({ control: form.control, name: 'customer_type' });

  return (
    <TabsContent
      value="documente"
      className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5"
    >
      {customerType === 'individual' ? (
        <>
          <PfCnpCard />
          <PfIdentityCard />
          <PfBankAndLicenseCard />
        </>
      ) : (
        <>
          <PjBankCard />
          <PjRepresentativeCard />
          <PjContactPersonCard />
        </>
      )}
    </TabsContent>
  );
};

export default DocumenteTab;
