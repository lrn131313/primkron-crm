import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import { formatPrice } from '@/lib/currency';
import { cn, safeFormatDate } from '@/lib/utils';
import { ServiceActionsDropdown } from './ServiceActionsDropdown';
import {
  getCarName,
  getWorkDescription,
  SERVICE_STATUS_OPTIONS,
  serviceStatusTriggerClass,
  toRon,
} from './service-list-utils';

interface ServicesMobileCardsProps {
  orders: ServiceOrderWithRelations[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onViewDetails: (order: ServiceOrderWithRelations) => void;
  onEdit: (order: ServiceOrderWithRelations) => void;
  onDelete: (orderId: string) => void;
  onStatusChange: (orderId: string, status: string) => void;
}

export function ServicesMobileCards({
  orders,
  selectedIds,
  onToggleSelect,
  onViewDetails,
  onEdit,
  onDelete,
  onStatusChange,
}: ServicesMobileCardsProps) {
  return (
    <div className="grid gap-3 lg:hidden">
      {orders.map((order) => {
        const carName = getCarName(order.car);
        const workDescription = getWorkDescription(order.service_items);
        const formattedTotal = formatPrice(
          toRon(Number(order.total_amount || 0), order.currency || 'RON', order.exchange_rate),
          { sourceCurrency: 'RON', currency: 'RON', decimals: 0 }
        );
        const formattedDate = safeFormatDate(order.reception_date, 'dd MMM yyyy');

        return (
          <Card
            key={order.id}
            className={cn('p-4', selectedIds.has(order.id) && 'ring-2 ring-primary')}
          >
            <div className="flex items-start justify-between gap-3">
              <Checkbox
                checked={selectedIds.has(order.id)}
                onCheckedChange={() => onToggleSelect(order.id)}
                onClick={(e) => e.stopPropagation()}
                className="mt-1 shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="text-sm font-medium cursor-pointer hover:underline text-left"
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewDetails(order);
                    }}
                  >
                    {order.order_number}
                  </button>
                  <Select
                    value={order.status || 'scheduled'}
                    onValueChange={(val) => onStatusChange(order.id, val)}
                  >
                    <SelectTrigger
                      className={cn(
                        'h-7 w-[140px] text-xs font-medium px-2.5 py-1',
                        serviceStatusTriggerClass(order.status || 'scheduled')
                      )}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="[&_*]:!text-xs">
                      {SERVICE_STATUS_OPTIONS.map((option) => (
                        <SelectItem
                          key={option.value}
                          value={option.value}
                          className="text-xs py-1 pl-6"
                        >
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="font-medium truncate">{carName}</p>
                <p className="text-sm text-muted-foreground line-clamp-1">{workDescription}</p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-sm font-medium">{formattedTotal}</span>
                  <span className="text-xs text-muted-foreground">{formattedDate}</span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <ServiceActionsDropdown
                  serviceOrder={order}
                  onView={() => onViewDetails(order)}
                  onEdit={() => onEdit(order)}
                  onDelete={() => onDelete(order.id)}
                  onStatusChange={(status) => onStatusChange(order.id, status)}
                />
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
