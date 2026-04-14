import {
  Car,
  CheckSquare,
  Eye,
  FilePlus,
  Handshake,
  Lock,
  MoreVertical,
  Pencil,
  Phone,
  RefreshCw,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CUSTOMER_STATUSES, type Customer } from '@/hooks/useCustomers';

interface CustomerActionsDropdownProps {
  customer: Customer;
  onView?: (customer: Customer) => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
  onReserveCar?: (customer: Customer) => void;
  onCancelReservation?: (customer: Customer) => void;
  reservedCar?: { id: string; make: string; model: string; year: number } | null;
  onCreateTask?: (customer: Customer) => void;
  onStatusChange?: (customer: Customer, status: string) => void;
  onLogCommunication?: () => void;
  triggerClassName?: string;
  showViewAction?: boolean;
}

export function CustomerActionsDropdown({
  customer,
  onView,
  onEdit,
  onDelete,
  onReserveCar,
  onCancelReservation,
  reservedCar,
  onCreateTask,
  onStatusChange,
  onLogCommunication,
  triggerClassName,
  showViewAction = true,
}: CustomerActionsDropdownProps) {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" size="icon" className={triggerClassName || 'h-8 w-8'}>
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {/* Document actions */}
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/documente/generator?customerId=${customer.id}`);
          }}
        >
          <FilePlus className="h-4 w-4 mr-2" />
          Generare Document
        </DropdownMenuItem>

        {/* Car reservation actions — hidden when customer already has active reservation */}
        {onReserveCar && !reservedCar && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onReserveCar(customer);
            }}
          >
            <Lock className="h-4 w-4 mr-2" />
            Rezervă Mașină
          </DropdownMenuItem>
        )}
        {onCancelReservation && reservedCar && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onCancelReservation(customer);
            }}
          >
            <Unlock className="h-4 w-4 mr-2" />
            Anulează Rezervare
          </DropdownMenuItem>
        )}

        {/* Task action */}
        {onCreateTask && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onCreateTask(customer);
            }}
          >
            <CheckSquare className="h-4 w-4 mr-2" />
            Adaugă Task
          </DropdownMenuItem>
        )}

        {/* Test Drive action */}
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/test-drive/nou?customerId=${customer.id}`);
          }}
        >
          <Car className="mr-2 h-4 w-4" />
          Programează Test Drive
        </DropdownMenuItem>

        {/* Log communication */}
        {onLogCommunication && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onLogCommunication();
            }}
          >
            <Phone className="h-4 w-4 mr-2" />
            Log comunicare
          </DropdownMenuItem>
        )}

        {/* Create deal */}
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            navigate('/pipeline/oportunitati/nou?customerId=' + customer.id);
          }}
        >
          <Handshake className="h-4 w-4 mr-2" />
          Crează deal
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {/* Standard actions */}
        {showViewAction && onView && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onView(customer);
            }}
          >
            <Eye className="h-4 w-4 mr-2" />
            Detalii
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onEdit(customer);
          }}
        >
          <Pencil className="h-4 w-4 mr-2" />
          Editează
        </DropdownMenuItem>

        {/* Status change */}
        {onStatusChange && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger onClick={(e) => e.stopPropagation()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Schimbă status
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent>
                {CUSTOMER_STATUSES.filter((s) => s.value !== customer.lead_status).map((status) => (
                  <DropdownMenuItem
                    key={status.value}
                    onClick={(e) => {
                      e.stopPropagation();
                      onStatusChange(customer, status.value);
                    }}
                  >
                    {status.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
        )}

        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onDelete(customer);
          }}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Șterge
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
