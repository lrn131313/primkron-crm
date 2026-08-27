// Desktop table renderer for the customers list.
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
import type { Customer } from '@/hooks/useCustomers';
import { cn } from '@/lib/utils';
import { CustomerActionsDropdown } from './CustomerActionsDropdown';
import { CustomersBatchBar } from './CustomersBatchBar';
import { CustomerTypeBadge } from './CustomerTypeBadge';
import { CUSTOMER_STATUS_OPTIONS, customerStatusTriggerClass } from './customer-status';
import { CustomerStatusBadge } from './LeadStatusBadge';

interface CustomersDesktopTableProps {
  customers: Customer[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleAll: () => void;
  onClearSelection: () => void;
  allPageSelected: boolean;
  someSelected: boolean;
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
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  onLogCommunication: (customerId: string) => void;
  getDisplayName: (customer: Customer) => string;
  getLocation: (customer: Customer) => string;
}

export const CustomersDesktopTable = ({
  customers,
  selectedIds,
  onToggleSelect,
  onToggleAll,
  onClearSelection,
  allPageSelected,
  someSelected,
  onView,
  onEdit,
  onDelete,
  onCreateDocument,
  onReserveCar,
  onCancelReservation,
  reservedCarsByCustomer,
  onCreateTask,
  onStatusChange,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
  onLogCommunication,
  getDisplayName,
  getLocation,
}: CustomersDesktopTableProps) => {
  return (
    <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
      <Table className="table-fixed w-full">
        <colgroup>
          <col style={{ width: '4%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '6%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '12%' }} />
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
                aria-label="Selectează toți clienții"
              />
            </TableHead>
            {someSelected || allPageSelected ? (
              <>
                <TableHead colSpan={8}>
                  <CustomersBatchBar
                    selectedCount={selectedIds.size}
                    onClearSelection={onClearSelection}
                    onBatchStatusChange={onBatchStatusChange}
                    onBatchDelete={onBatchDelete}
                    onBatchExport={onBatchExport}
                  />
                </TableHead>
              </>
            ) : (
              <>
                <TableHead className="text-xs uppercase tracking-wider">Nume / Denumire</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Tip</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">CUI/CNP</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Telefon</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Email</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Județ</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                  Acțiuni
                </TableHead>
              </>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {customers.map((customer) => (
            <TableRow
              key={customer.id}
              className={cn(
                'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                selectedIds.has(customer.id) && 'bg-primary/5'
              )}
            >
              <TableCell className="pl-4">
                <Checkbox
                  checked={selectedIds.has(customer.id)}
                  onCheckedChange={() => onToggleSelect(customer.id)}
                />
              </TableCell>
              <TableCell className="text-xs font-medium truncate">
                <button
                  type="button"
                  onClick={() => onView(customer)}
                  className="text-left hover:underline focus-visible:outline-none focus-visible:underline"
                >
                  {getDisplayName(customer)}
                </button>
              </TableCell>
              <TableCell>
                <CustomerTypeBadge type={customer.customer_type} />
              </TableCell>
              <TableCell className="text-muted-foreground text-xs truncate">
                {customer.customer_type === 'business' ? (
                  customer.cui || '—'
                ) : (
                  <span
                    className="text-primary/70 hover:text-primary hover:underline cursor-pointer transition-colors"
                    onClick={() => onView(customer)}
                  >
                    vezi detalii
                  </span>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground text-xs truncate">
                {customer.phone || '—'}
              </TableCell>
              <TableCell className="text-muted-foreground text-xs truncate">
                {customer.email || '—'}
              </TableCell>
              <TableCell className="text-muted-foreground text-xs truncate">
                {getLocation(customer)}
              </TableCell>
              <TableCell>
                {onStatusChange ? (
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
                    <SelectContent className="[&_*]:!text-xs">
                      {CUSTOMER_STATUS_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value} className="text-xs py-1 pl-6">
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <CustomerStatusBadge status={customer.lead_status} />
                )}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => onView(customer)}
                    title="Detalii"
                    aria-label="Detalii client"
                  >
                    <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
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
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};
