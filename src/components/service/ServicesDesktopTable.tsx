import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import { formatPrice } from '@/lib/currency';
import { cn, safeFormatDate } from '@/lib/utils';
import { ServiceActionsDropdown } from './ServiceActionsDropdown';
import { ServicesBatchBar } from './ServicesBatchBar';
import {
  getCarName,
  getMechanicName,
  getWorkDescription,
  SERVICE_STATUS_OPTIONS,
  serviceStatusTriggerClass,
  toRon,
} from './service-list-utils';

interface ServicesDesktopTableProps {
  orders: ServiceOrderWithRelations[];
  selectedIds: Set<string>;
  allPageSelected: boolean;
  someSelected: boolean;
  onToggleAll: () => void;
  onToggleSelect: (id: string) => void;
  onViewDetails: (order: ServiceOrderWithRelations) => void;
  onEdit: (order: ServiceOrderWithRelations) => void;
  onDelete: (orderId: string) => void;
  onStatusChange: (orderId: string, status: string) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  onClearSelection?: () => void;
}

export function ServicesDesktopTable({
  orders,
  selectedIds,
  allPageSelected,
  someSelected,
  onToggleAll,
  onToggleSelect,
  onViewDetails,
  onEdit,
  onDelete,
  onStatusChange,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
  onClearSelection,
}: ServicesDesktopTableProps) {
  return (
    <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
      <Table className="table-fixed w-full">
        <colgroup>
          <col style={{ width: '4%' }} />
          <col style={{ width: '16%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '8%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '16%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '16%' }} />
          <col style={{ width: '8%' }} />
        </colgroup>
        <TableHeader className="sticky top-0 z-10">
          <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
            <TableHead>
              <Checkbox
                checked={allPageSelected ? true : someSelected ? 'indeterminate' : false}
                onCheckedChange={onToggleAll}
                aria-label="Selectează toate comenzile"
              />
            </TableHead>
            {someSelected || allPageSelected ? (
              <TableHead colSpan={8}>
                <ServicesBatchBar
                  selectedCount={selectedIds.size}
                  onBatchStatusChange={onBatchStatusChange}
                  onBatchDelete={onBatchDelete}
                  onBatchExport={onBatchExport}
                  onClearSelection={onClearSelection}
                />
              </TableHead>
            ) : (
              <>
                <TableHead className="text-xs uppercase tracking-wider">Nr. Comandă</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Dată</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">
                  Mecanic / Service
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Lucrare</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Total</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                  Acțiuni
                </TableHead>
              </>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.map((order) => {
            const carName = getCarName(order.car);
            const workDescription = getWorkDescription(order.service_items);
            const formattedTotal = formatPrice(
              toRon(Number(order.total_amount || 0), order.currency || 'RON', order.exchange_rate),
              { currency: 'RON', decimals: 0 }
            );
            const formattedDate = safeFormatDate(order.reception_date, 'dd MMM yyyy');

            return (
              <TableRow
                key={order.id}
                className={cn(
                  'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                  selectedIds.has(order.id) && 'bg-primary/5'
                )}
              >
                <TableCell className="pl-4">
                  <Checkbox
                    checked={selectedIds.has(order.id)}
                    onCheckedChange={() => onToggleSelect(order.id)}
                  />
                </TableCell>
                <TableCell className="text-xs font-medium truncate">
                  <button
                    type="button"
                    className="cursor-pointer hover:underline"
                    onClick={() => onViewDetails(order)}
                  >
                    {order.order_number}
                  </button>
                </TableCell>
                <TableCell className="text-xs truncate text-muted-foreground">{carName}</TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {formattedDate}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {getMechanicName(order)}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {workDescription}
                </TableCell>
                <TableCell className="text-xs font-medium truncate">{formattedTotal}</TableCell>
                <TableCell>
                  <Select
                    value={order.status || 'scheduled'}
                    onValueChange={(val) => onStatusChange(order.id, val)}
                  >
                    <SelectTrigger
                      className={cn(
                        'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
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
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => onViewDetails(order)}
                      title="Detalii"
                      aria-label="Detalii comandă"
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <ServiceActionsDropdown
                      serviceOrder={order}
                      onView={() => onViewDetails(order)}
                      onEdit={() => onEdit(order)}
                      onDelete={() => onDelete(order.id)}
                      onStatusChange={(status) => onStatusChange(order.id, status)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
