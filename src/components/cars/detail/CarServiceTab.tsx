import { Calendar, CheckCircle2, Eye, Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ServiceFormDialog } from '@/components/service/ServiceFormDialog';
import { ServiceStatusBadge } from '@/components/service/ServiceStatusBadge';
import { Button } from '@/components/ui/button';

import { type ServiceOrderWithRelations, useServiceOrders } from '@/hooks/useServiceOrders';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { safeFormatDate } from '@/lib/utils';

export function CarServiceTab({ carId }: { carId: string }) {
  const navigate = useNavigate();
  const fmt = useCurrencyFormat();
  const {
    orders: carServiceOrders,
    addOrder,
    updateOrder,
    updateStatus: updateServiceStatus,
    deleteOrder,
  } = useServiceOrders({ carId });

  const [isServiceFormOpen, setIsServiceFormOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceOrderWithRelations | null>(null);

  const activeServices = useMemo(
    () => carServiceOrders.filter((o) => o.status === 'scheduled' || o.status === 'in_service'),
    [carServiceOrders]
  );
  const completedServices = useMemo(
    () => carServiceOrders.filter((o) => o.status === 'completed' || o.status === 'cancelled'),
    [carServiceOrders]
  );

  return (
    <>
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Active Services */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="shrink-0">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Wrench className="h-4 w-4 text-primary" />
                Service Active
              </h3>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingService(null);
                  setIsServiceFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4 sm:mr-1" />
                <span className="hidden sm:inline">Adaugă service</span>
              </Button>
            </div>
          </div>
          <div className="flex-1 overflow-auto">
            {activeServices.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Nicio comandă de service activă.
              </p>
            ) : (
              <div className="space-y-2">
                {activeServices.map((order) => (
                  <div
                    key={order.id}
                    className="group flex items-center justify-between gap-3 rounded-md border border-border/60 bg-background p-3 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">#{order.order_number}</span>
                        <ServiceStatusBadge status={order.status} />
                      </div>
                      {order.client_request && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {order.client_request}
                        </p>
                      )}
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1.5">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {safeFormatDate(order.reception_date, 'dd MMM yyyy') || '—'}
                        </span>
                        {order.mechanic_text && <span>{order.mechanic_text}</span>}
                        {order.total_amount > 0 && (
                          <span className="font-medium text-foreground">
                            {fmt(order.total_amount)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50"
                        title="Finalizează"
                        onClick={() =>
                          updateServiceStatus.mutate({ id: order.id, status: 'completed' })
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Detalii"
                        onClick={() => navigate(`/service/${order.id}`)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Editează"
                        onClick={() => {
                          setEditingService(order);
                          setIsServiceFormOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        title="Șterge"
                        onClick={() => {
                          deleteOrder.mutate(order.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Completed / Cancelled Services */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 flex-1 flex flex-col min-h-0 overflow-hidden">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            Service Finalizate
          </h3>
          <div className="flex-1 overflow-auto">
            {completedServices.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Niciun service finalizat.
              </p>
            ) : (
              <div className="space-y-2">
                {completedServices.map((order) => (
                  <div
                    key={order.id}
                    className="group flex items-center justify-between gap-3 rounded-md border border-border/60 bg-background p-3 opacity-75 hover:opacity-100 transition-all"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">#{order.order_number}</span>
                        <ServiceStatusBadge status={order.status} />
                      </div>
                      {order.client_request && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {order.client_request}
                        </p>
                      )}
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1.5">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {safeFormatDate(order.reception_date, 'dd MMM yyyy') || '—'}
                        </span>
                        {order.completed_at && (
                          <span>
                            Finalizat: {safeFormatDate(order.completed_at, 'dd MMM yyyy')}
                          </span>
                        )}
                        {order.total_amount > 0 && (
                          <span className="font-medium text-foreground">
                            {fmt(order.total_amount)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Detalii"
                        onClick={() => navigate(`/service/${order.id}`)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Editează"
                        onClick={() => {
                          setEditingService(order);
                          setIsServiceFormOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        title="Șterge"
                        onClick={() => {
                          deleteOrder.mutate(order.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Service Form Dialog */}
      <ServiceFormDialog
        open={isServiceFormOpen}
        onOpenChange={(open) => {
          setIsServiceFormOpen(open);
          if (!open) setEditingService(null);
        }}
        order={editingService}
        onSubmit={async (data) => {
          try {
            const { pendingPhotos, ...orderData } = data;
            if (editingService) {
              await updateOrder.mutateAsync({ id: editingService.id, ...orderData });
              toast.success('Comandă service actualizată');
            } else {
              await addOrder.mutateAsync(orderData);
              toast.success('Comandă service adăugată');
            }
            setEditingService(null);
            setIsServiceFormOpen(false);
          } catch {
            toast.error('Eroare la salvarea comenzii de service');
          }
        }}
        isSubmitting={addOrder.isPending || updateOrder.isPending}
        fixedCarId={carId}
      />
    </>
  );
}
