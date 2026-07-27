// Info tab — Date Client (with Status & GDPR section inside) + Context Vânzare below
import { CustomerDealContextCard } from '@/components/customers/CustomerDealContextCard';
import { CustomerIdentityCard } from '@/components/customers/CustomerIdentityCard';
import { FacturareElectronicaCard } from '@/components/customers/FacturareElectronicaCard';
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
    <div className="flex flex-col gap-5">
      <CustomerIdentityCard customer={customer} missingFields={missingFields} />
      <FacturareElectronicaCard customer={customer} />
      <CustomerDealContextCard
        customer={customer}
        dealContextEditing={dealContextEditing}
        onDealContextEditingChange={onDealContextEditingChange}
      />
    </div>
  );
}
