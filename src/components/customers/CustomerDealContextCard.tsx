// Context Vânzare card — inline deal-context editor wrapper
import { Pencil, Target } from 'lucide-react';
import { DealContextBlock } from '@/components/customers/DealContextBlock';
import type { Customer } from '@/hooks/useCustomers';

interface CustomerDealContextCardProps {
  customer: Customer;
  dealContextEditing: boolean;
  onDealContextEditingChange: (editing: boolean) => void;
}

export function CustomerDealContextCard({
  customer,
  dealContextEditing,
  onDealContextEditingChange,
}: CustomerDealContextCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Target className="h-4 w-4 text-primary" />
          Context Vânzare
        </h3>
        {!dealContextEditing && (
          <button
            type="button"
            onClick={() => onDealContextEditingChange(true)}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Editează context vânzare"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <DealContextBlock
        customer={customer}
        editing={dealContextEditing}
        onEditingChange={onDealContextEditingChange}
      />
    </div>
  );
}
