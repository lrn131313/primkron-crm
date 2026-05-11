import {
  CalendarCheck,
  Car as CarIcon,
  Copy,
  Eye,
  FileText,
  Handshake,
  MoreVertical,
  Pencil,
  Phone,
  RefreshCw,
  Share2,
  Trash2,
  UserPlus,
  UserX,
  Wrench,
} from 'lucide-react';
import type React from 'react';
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
import type { Car } from '@/hooks/useCars';

// Status options mirror STATUS_OPTIONS in CarsList — keep in sync if the
// two ever diverge. Centralizing them into a shared constant is a separate
// refactor.
const STATUS_OPTIONS = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'in_compliance', label: 'Conformizare' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'sold_pending', label: 'Vânzare în curs' },
  { value: 'sold', label: 'Vândut' },
];

export interface CarActionsDropdownProps {
  car: Car;
  onViewDetails: (car: Car) => void;
  onEdit: (car: Car) => void;
  onDelete: (car: Car) => void;
  onReserve?: (car: Car) => void;
  onStatusChange?: (car: Car, status: string) => void;
  onCreateDocument?: (car: Car, type?: string) => void;
  onShowReservation: (car: Car) => void;
  onCopyVIN: (car: Car, e: React.MouseEvent) => void;
  onShare: (car: Car) => void;
  triggerClassName?: string;
}

export const CarActionsDropdown = ({
  car,
  onViewDetails,
  onEdit,
  onDelete,
  onReserve,
  onStatusChange,
  onCreateDocument,
  onShowReservation,
  onCopyVIN,
  onShare,
  triggerClassName,
}: CarActionsDropdownProps) => {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" size="icon" className={triggerClassName || 'h-8 w-8'}>
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {car.vin && (
          <DropdownMenuItem onClick={(e) => onCopyVIN(car, e)}>
            <Copy className="h-4 w-4 mr-2" />
            Copiază VIN
          </DropdownMenuItem>
        )}
        {car.status === 'available' && onReserve && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onReserve(car);
            }}
          >
            <UserPlus className="h-4 w-4 mr-2" />
            Rezervă mașină
          </DropdownMenuItem>
        )}
        {car.status === 'reserved' && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onShowReservation(car);
            }}
          >
            <CalendarCheck className="h-4 w-4 mr-2" />
            Vezi rezervarea
          </DropdownMenuItem>
        )}
        {car.status === 'reserved' && car.reserved_customer?.phone && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              window.open(`tel:${car.reserved_customer!.phone}`, '_self');
            }}
          >
            <Phone className="h-4 w-4 mr-2" />
            Sună clientul
          </DropdownMenuItem>
        )}
        {car.status === 'reserved' && onStatusChange && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onStatusChange(car, 'available');
            }}
          >
            <UserX className="h-4 w-4 mr-2" />
            Anulează rezervarea
          </DropdownMenuItem>
        )}
        {onCreateDocument && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onCreateDocument(car);
            }}
          >
            <FileText className="h-4 w-4 mr-2" />
            Generare Document
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/pipeline/oportunitati/nou?carId=${car.id}`);
          }}
        >
          <Handshake className="h-4 w-4 mr-2" />
          Crează deal
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/test-drive/nou?carId=${car.id}`);
          }}
        >
          <CarIcon className="h-4 w-4 mr-2" />
          Programează test drive
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/service/nou?carId=${car.id}`);
          }}
        >
          <Wrench className="h-4 w-4 mr-2" />
          Adaugă la service
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onShare(car);
          }}
        >
          <Share2 className="h-4 w-4 mr-2" />
          Distribuie
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onViewDetails(car);
          }}
        >
          <Eye className="h-4 w-4 mr-2" />
          Detalii
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onEdit(car);
          }}
        >
          <Pencil className="h-4 w-4 mr-2" />
          Editează
        </DropdownMenuItem>
        {onStatusChange && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger onClick={(e) => e.stopPropagation()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Schimbă status
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent>
                {STATUS_OPTIONS.filter((s) => s.value !== car.status).map((status) => (
                  <DropdownMenuItem
                    key={status.value}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onStatusChange) onStatusChange(car, status.value);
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
            onDelete(car);
          }}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Șterge
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
