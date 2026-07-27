// Mobile/tablet card renderer for the cars list.
import { ImageIcon } from 'lucide-react';
import type React from 'react';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';
import { CarActionsDropdown } from './CarActionsDropdown';
import { CarStatusBadge } from './CarStatusBadge';
import {
  getAgeColorClass,
  getDaysInStock,
  STATUS_OPTIONS,
  statusTriggerClass,
} from './carListHelpers';
import { ItpRcaAlerts } from './ItpRcaBadge';

interface CarsMobileCardsProps {
  cars: Car[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onViewDetails: (car: Car) => void;
  onEdit: (car: Car) => void;
  onDelete: (car: Car) => void;
  onReserve?: (car: Car) => void;
  onStatusChange?: (car: Car, status: string) => void;
  onCreateDocument?: (car: Car, type?: string) => void;
  onShowReservation: (car: Car) => void;
  onShare: (car: Car) => void;
  onCopyVIN: (car: Car, e: React.MouseEvent) => void;
}

export const CarsMobileCards = ({
  cars,
  selectedIds,
  onToggleSelect,
  onViewDetails,
  onEdit,
  onDelete,
  onReserve,
  onStatusChange,
  onCreateDocument,
  onShowReservation,
  onShare,
  onCopyVIN,
}: CarsMobileCardsProps) => {
  const fmt = useCurrencyFormat();

  return (
    <div className="grid gap-3 lg:hidden">
      {cars.map((car) => {
        const { days, label } = getDaysInStock(car.invoice_date);
        return (
          <Card
            key={car.id}
            className={cn('p-4', selectedIds.has(car.id) && 'ring-2 ring-primary')}
          >
            <div className="flex items-start gap-3">
              <Checkbox
                checked={selectedIds.has(car.id)}
                onCheckedChange={() => onToggleSelect(car.id)}
                onClick={(e) => e.stopPropagation()}
                className="mt-1 shrink-0"
              />
              {car.primary_image_url ? (
                <img
                  src={car.primary_image_url}
                  alt={`${car.make} ${car.model}`}
                  className="h-16 w-16 rounded object-cover object-center shrink-0"
                />
              ) : (
                <div className="h-16 w-16 rounded bg-muted flex items-center justify-center shrink-0">
                  <ImageIcon className="h-6 w-6 text-muted-foreground" />
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* biome-ignore lint/a11y/useKeyWithClickEvents: row navigates on name click */}
                  <span
                    className="font-medium cursor-pointer hover:underline"
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewDetails(car);
                    }}
                  >
                    {car.make} {car.model}
                  </span>
                  <span className="text-muted-foreground text-sm">({car.year})</span>
                </div>
                <div className="text-sm text-muted-foreground">Stoc #{car.stock_number}</div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  {onStatusChange ? (
                    // biome-ignore lint/a11y/noStaticElementInteractions: wrapper only stops propagation
                    <div onClick={(e) => e.stopPropagation()}>
                      <Select
                        value={car.status || 'available'}
                        onValueChange={(val) => onStatusChange(car, val)}
                      >
                        <SelectTrigger
                          className={cn(
                            'h-7 w-auto min-w-[170px] text-xs md:text-xs font-medium px-2.5 py-1 [&>span]:line-clamp-none',
                            statusTriggerClass(car.status)
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <CarStatusBadge status={car.status} />
                  )}
                  <span className="font-medium">
                    {fmt(car.list_price, 'EUR', { zeroCaLiniuta: true })}
                  </span>
                </div>
                <ItpRcaAlerts
                  itpExpiryDate={car.itp_expiry_date}
                  rcaExpiryDate={car.rca_expiry_date}
                  compact
                />
                <span className={cn('text-sm font-medium', getAgeColorClass(days))}>{label}</span>
              </div>

              <CarActionsDropdown
                car={car}
                onViewDetails={onViewDetails}
                onEdit={onEdit}
                onDelete={onDelete}
                onReserve={onReserve}
                onStatusChange={onStatusChange}
                onCreateDocument={onCreateDocument}
                onShowReservation={onShowReservation}
                onCopyVIN={onCopyVIN}
                onShare={onShare}
                triggerClassName="h-8 w-8 shrink-0"
              />
            </div>
          </Card>
        );
      })}
    </div>
  );
};
