import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Car,
  Hash,
  CreditCard,
  Gauge,
  Calendar,
  Clock,
  Wrench,
  AlertCircle,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  ServiceOrderWithRelations,
  SERVICE_STATUSES,
  SERVICE_PRIORITIES,
} from '@/hooks/useServiceOrders';
import { ServiceStatusBadge } from './ServiceStatusBadge';

interface ServiceDetailsSheetProps {
  order: ServiceOrderWithRelations | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatusChange: (status: string) => void;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export function ServiceDetailsSheet({
  order,
  open,
  onOpenChange,
  onEdit,
  onDelete,
  onStatusChange,
}: ServiceDetailsSheetProps) {
  if (!order) return null;

  const priorityInfo = SERVICE_PRIORITIES.find(
    (p) => p.value === order.priority
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:w-[500px] overflow-y-auto">
        <SheetHeader>
          <div className="flex items-center gap-2">
            <SheetTitle className="font-mono">{order.order_number}</SheetTitle>
            <ServiceStatusBadge status={order.status} />
          </div>
          {priorityInfo && (
            <Badge variant="outline" className="w-fit rounded-md">
              {priorityInfo.label}
            </Badge>
          )}
        </SheetHeader>

        <div className="space-y-6 mt-6">
          {/* Section: Mașină */}
          {order.car && (
            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-2">
                Mașină
              </h4>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Car className="h-4 w-4 text-muted-foreground" />
                  <span>
                    {order.car.make} {order.car.model}
                    {order.car.year ? ` (${order.car.year})` : ''}
                  </span>
                </div>
                {order.car.vin && (
                  <div className="flex items-center gap-2">
                    <Hash className="h-4 w-4 text-muted-foreground" />
                    <span className="font-mono text-sm">{order.car.vin}</span>
                  </div>
                )}
                {order.car.registration_number && (
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-muted-foreground" />
                    <span>{order.car.registration_number}</span>
                  </div>
                )}
                {order.km_at_reception && (
                  <div className="flex items-center gap-2">
                    <Gauge className="h-4 w-4 text-muted-foreground" />
                    <span>{order.km_at_reception} km</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section: Detalii Comandă */}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground mb-2">
              Detalii Comandă
            </h4>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span>Programare: {formatDate(order.reception_date)}</span>
              </div>
              {order.estimated_completion && (
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span>
                    Estimare: {formatDate(order.estimated_completion)}
                  </span>
                </div>
              )}
              {order.mechanic_text && (
                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-muted-foreground" />
                  <span>Mecanic: {order.mechanic_text}</span>
                </div>
              )}
              {priorityInfo && (
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-muted-foreground" />
                  <span>Prioritate: {priorityInfo.label}</span>
                </div>
              )}
            </div>
          </div>

          {/* Section: Lucrări */}
          {order.service_items.length > 0 && (
            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-2">
                Lucrări ({order.service_items.length})
              </h4>
              <div className="space-y-2">
                {order.service_items.map((item) => (
                  <div key={item.id} className="flex justify-between text-sm">
                    <span>{item.description}</span>
                    <span className="font-medium">
                      {formatCurrency(item.total_price)} {order.currency || 'RON'}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between text-sm font-medium border-t pt-1">
                  <span>Subtotal Manoperă</span>
                  <span>{formatCurrency(order.labor_total)} {order.currency || 'RON'}</span>
                </div>
              </div>
            </div>
          )}

          {/* Section: Piese */}
          {order.service_parts.length > 0 && (
            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-2">
                Piese ({order.service_parts.length})
              </h4>
              <div className="space-y-2">
                {order.service_parts.map((part) => (
                  <div key={part.id} className="flex justify-between text-sm">
                    <div>
                      <span>{part.part_name}</span>
                      {part.part_number && (
                        <span className="text-xs text-muted-foreground ml-1">
                          ({part.part_number})
                        </span>
                      )}
                    </div>
                    <span className="font-medium">
                      {formatCurrency(part.total_price)} {order.currency || 'RON'}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between text-sm font-medium border-t pt-1">
                  <span>Subtotal Piese</span>
                  <span>{formatCurrency(order.parts_total)} {order.currency || 'RON'}</span>
                </div>
              </div>
            </div>
          )}

          {/* TOTAL */}
          <div className="border-t pt-3">
            <div className="flex justify-between text-lg font-bold">
              <span>Total</span>
              <span>{formatCurrency(order.total_amount)} {order.currency || 'RON'}</span>
            </div>
            {order.exchange_rate && order.exchange_rate > 0 && (
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>Echivalent (curs: {order.exchange_rate})</span>
                <span>
                  ≈ {formatCurrency(
                    (order.currency || 'RON') === 'EUR'
                      ? order.total_amount * order.exchange_rate
                      : order.total_amount / order.exchange_rate
                  )} {(order.currency || 'RON') === 'EUR' ? 'RON' : 'EUR'}
                </span>
              </div>
            )}
          </div>

          {/* Notes */}
          {order.internal_notes && (
            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-2">
                Note
              </h4>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                {order.internal_notes}
              </p>
            </div>
          )}
        </div>

        <Separator className="my-4" />

        {/* Action buttons */}
        <div className="flex gap-2">
          <Select value={order.status} onValueChange={onStatusChange}>
            <SelectTrigger className="flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SERVICE_STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={onEdit}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="destructive"
            size="icon"
            className="h-8 w-8"
            onClick={() => onDelete()}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
