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
import { CustomerStatusBadge } from './LeadStatusBadge';

const CUSTOMER_STATUS_OPTIONS = [
  { value: 'nou', label: 'Nou' },
  { value: 'activ', label: 'Activ' },
  { value: 'client', label: 'Client' },
  { value: 'inactiv', label: 'Inactiv' },
  { value: 'de_recontactat', label: 'De recontactat' },
  { value: 'refuzat', label: 'Refuzat' },
];

const customerStatusTriggerClass = (status: string | null) => {
  switch (status) {
    case 'nou':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700';
    case 'activ':
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
    case 'client':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'inactiv':
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
    case 'de_recontactat':
      return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';
    case 'refuzat':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700';
  }
};

interface CustomersMobileCardsProps {
  customers: Customer[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onView: (customer: Customer) => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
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
    <div className="grid gap-3 lg:hidden">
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
                onCreateDocument={onCreateDocument}
                onReserveCar={onReserveCar}
                onCancelReservation={
                  reservedCarsByCustomer?.has(customer.id) ? onCancelReservation : undefined
                }
                reservedCar={reservedCarsByCustomer?.get(customer.id) || null}
                onCreateTask={onCreateTask}
                onStatusChange={onStatusChange}
                onLogCommunication={() => onLogCommunication(customer.id)}
                onViewDocuments={onView}
              />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
};
