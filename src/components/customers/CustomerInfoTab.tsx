// Info tab — composes identity, deal-context, and status/GDPR cards
import { CustomerDealContextCard } from '@/components/customers/CustomerDealContextCard';
import { CustomerIdentityCard } from '@/components/customers/CustomerIdentityCard';
import { CustomerStatusGdprCard } from '@/components/customers/CustomerStatusGdprCard';
import type { Customer } from '@/hooks/useCustomers';

interface CustomerInfoTabProps {
  customer: Customer;
  missingFields: string[];
  dealContextEditing: boolean;
  onDealContextEditingChange: (editing: boolean) => void;
}

export function CustomerInfoTab({
  customer,
  missingFields,
  dealContextEditing,
  onDealContextEditingChange,
}: CustomerInfoTabProps) {
  return (
    <>
      {/* === Sidebar layout: date client left + status/context right === */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
        {/* LEFT — Date Client (contact + identificare + note) */}
        <div className="flex flex-col gap-5">
          <CustomerIdentityCard customer={customer} missingFields={missingFields} />
        </div>

        {/* RIGHT SIDEBAR — Context Vânzare + Status & GDPR */}
        <div className="flex flex-col gap-5">
          <CustomerDealContextCard
            customer={customer}
            dealContextEditing={dealContextEditing}
            onDealContextEditingChange={onDealContextEditingChange}
          />
          <CustomerStatusGdprCard customer={customer} />
        </div>
      </div>
    </>
  );
}
