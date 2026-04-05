import { Car, Eye, MoreVertical, Pencil, Plus, RefreshCw, Trash2, User } from 'lucide-react';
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
import { SERVICE_STATUSES } from '@/hooks/useServiceOrders';

interface ServiceActionsDropdownProps {
  serviceOrder: { id: string; car_id: string; customer_id: string | null };
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatusChange: (status: string) => void;
}

export function ServiceActionsDropdown({
  serviceOrder,
  onView,
  onEdit,
  onDelete,
  onStatusChange,
}: ServiceActionsDropdownProps) {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" size="icon" className="h-8 w-8">
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/service/${serviceOrder.id}/editare?tab=lucrari`);
          }}
        >
          <Plus className="h-4 w-4 mr-2" />
          Adaugă piese/lucrări
        </DropdownMenuItem>

        {serviceOrder.car_id && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/masini?carId=${serviceOrder.car_id}`);
            }}
          >
            <Car className="h-4 w-4 mr-2" />
            Vezi mașină
          </DropdownMenuItem>
        )}

        {serviceOrder.customer_id && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/clienti/${serviceOrder.customer_id}`);
            }}
          >
            <User className="h-4 w-4 mr-2" />
            Vezi client
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onView();
          }}
        >
          <Eye className="h-4 w-4 mr-2" />
          Detalii
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
        >
          <Pencil className="h-4 w-4 mr-2" />
          Editează
        </DropdownMenuItem>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger onClick={(e) => e.stopPropagation()}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Schimbă status
          </DropdownMenuSubTrigger>
          <DropdownMenuPortal>
            <DropdownMenuSubContent>
              {SERVICE_STATUSES.map((status) => (
                <DropdownMenuItem
                  key={status.value}
                  onClick={(e) => {
                    e.stopPropagation();
                    onStatusChange(status.value);
                  }}
                >
                  {status.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>

        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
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
