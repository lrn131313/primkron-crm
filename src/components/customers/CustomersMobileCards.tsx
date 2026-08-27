// Mobile/tablet card renderer for the customers list.
import { Mail, Phone } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Customer } from '@/hooks/useCustomers';
import { cn } from '@/lib/utils';
import { CustomerActionsDropdown } from './CustomerActionsDropdown';
import { CustomerTypeBadge } from './CustomerTypeBadge';
import { CUSTOMER_STATUS_OPTIONS, customerStatusTriggerClass } from './customer-status';
import { CustomerStatusBadge } from './LeadStatusBadge';

interface CustomersMobileCardsProps {
  customers: Customer[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onView: (customer: Customer) => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
  /* ⚠️ NELEGAT. `CustomersIndex` are implementarea (duce la /documente/nou) și
     o trimite până aici, dar în meniul de rând nu există intrarea care s-o
     cheme. Se păstrează ca să nu se piardă lanțul — de decis dacă se adaugă
     butonul sau se scoate tot drumul, din `CustomersIndex` până aici. */
  onCreateDocument?: (customer: Customer) => void;
  onReserveCar?: (customer: Customer) => void;
  onCancelReservation?: (customer: Customer) => void;
  reservedCarsByCustomer?: Map<string, { id: string; make: string; model: string; year: number }>;
  onCreateTask?: (customer: Customer) => void;
  onStatusChange?: (customer: Customer, status: string) => void;
  onLogCommunication: (customerId: string) => void;
  getDisplayName: (customer: Customer) => string;
}

export const CustomersMobileCards = ({
  customers,
  selectedIds,
  onToggleSelect,
  onView,
  onEdit,
  onDelete,
  onCreateDocument,
  onReserveCar,
  onCancelReservation,
  reservedCarsByCustomer,
  onCreateTask,
  onStatusChange,
  onLogCommunication,
  getDisplayName,
}: CustomersMobileCardsProps) => {
  return (
    <div className="grid grid-cols-1 gap-3 lg:hidden">
      {customers.map((customer) => (
        <Card
          key={customer.id}
          className={cn('p-4', selectedIds.has(customer.id) && 'ring-2 ring-primary')}
        >
          <div className="flex items-start justify-between gap-3">
            <Checkbox
              checked={selectedIds.has(customer.id)}
              onCheckedChange={() => onToggleSelect(customer.id)}
              onClick={(e) => e.stopPropagation()}
              className="mt-1 shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  className="font-medium truncate hover:underline text-left w-full"
                  onClick={(e) => {
                    e.stopPropagation();
                    onView(customer);
                  }}
                >
                  {getDisplayName(customer)}
                </button>
                <CustomerTypeBadge type={customer.customer_type} />
              </div>
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                {customer.email && (
                  <span className="flex items-center gap-1 truncate">
                    <Mail className="h-3 w-3 shrink-0" />
                    {customer.email}
                  </span>
                )}
                {customer.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3 w-3 shrink-0" />
                    {customer.phone}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {onStatusChange ? (
                  <div onClick={(e) => e.stopPropagation()}>
                    <Select
                      value={customer.lead_status || 'nou'}
                      onValueChange={(val) => onStatusChange(customer, val)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
                          customerStatusTriggerClass(customer.lead_status)
                        )}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CUSTOMER_STATUS_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <CustomerStatusBadge status={customer.lead_status} />
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <CustomerActionsDropdown
                customer={customer}
                onView={onView}
                onEdit={onEdit}
                onDelete={onDelete}
                onReserveCar={onReserveCar}
                onCancelReservation={
                  reservedCarsByCustomer?.has(customer.id) ? onCancelReservation : undefined
                }
                reservedCar={reservedCarsByCustomer?.get(customer.id) || null}
                onCreateTask={onCreateTask}
                onStatusChange={onStatusChange}
                onLogCommunication={() => onLogCommunication(customer.id)}
              />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
};
