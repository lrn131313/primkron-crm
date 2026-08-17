import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ServiceFormDialog } from '@/components/service/ServiceFormDialog';
import { ServiceStatusBadge } from '@/components/service/ServiceStatusBadge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { type ServiceOrderWithRelations, useServiceOrders } from '@/hooks/useServiceOrders';
import { useTintaFerestrei } from '@/hooks/useTintaFerestrei';
import { safeFormatDate } from '@/lib/utils';

// --- Section Component (same pattern as Tasks/TestDrives) ---

function ServiceSection({
  title,
  items,
  onView,
  onEdit,
  onComplete,
  onDelete,
  collapsible,
  isActive,
}: {
  title: string;
  items: ServiceOrderWithRelations[];
  onView: (order: ServiceOrderWithRelations) => void;
  onEdit?: (order: ServiceOrderWithRelations) => void;
  onComplete?: (order: ServiceOrderWithRelations) => void;
  onDelete?: (order: ServiceOrderWithRelations) => void;
  collapsible?: boolean;
  isActive?: boolean;
}) {
  const [expanded, setExpanded] = useState(!collapsible);
  if (items.length === 0) return null;

  return (
    <div className="mt-4 first:mt-0">
      {collapsible ? (
        <button
          type="button"
          className="flex items-center gap-2 w-full mb-2"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          )}
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            {title} ({items.length})
          </h4>
          <div className="flex-1 border-t border-border/40" />
        </button>
      ) : (
        <div className="flex items-center gap-2 mb-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            {title}
          </h4>
          <div className="flex-1 border-t border-border/40" />
        </div>
      )}
      <div
        className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-2">
            {items.map((order) => (
              <ServiceCard
                key={order.id}
                order={order}
                onView={() => onView(order)}
                onEdit={onEdit ? () => onEdit(order) : undefined}
                onComplete={onComplete ? () => onComplete(order) : undefined}
                onDelete={onDelete ? () => onDelete(order) : undefined}
                isActive={isActive}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Card Component ---

function ServiceCard({
  order,
  onView,
  onEdit,
  onComplete,
  onDelete,
  isActive,
}: {
  order: ServiceOrderWithRelations;
  onView: () => void;
  onEdit?: () => void;
  onComplete?: () => void;
  onDelete?: () => void;
  isActive?: boolean;
}) {
  const fmt = useCurrencyFormat();

  return (
    <div className="group bg-muted/30 rounded-md border border-border/60 p-3 hover:border-border hover:shadow-sm transition-all cursor-pointer">
      <div className="flex items-start justify-between gap-2">
        {/* Left: status icon + content */}
        <div className="flex items-start gap-2 flex-1 min-w-0">
          {/* Status icon — literal clone from TestDrive */}
          {onComplete ? (
            <button
              type="button"
              className="w-[18px] h-[18px] rounded-full border-2 border-muted-foreground/40 hover:border-primary hover:bg-primary/10 transition-colors mt-0.5 flex-shrink-0"
              onClick={(e) => {
                e.stopPropagation();
                onComplete();
              }}
              title="Finalizează"
            />
          ) : order.status === 'completed' ? (
            <div className="w-[18px] h-[18px] rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Check className="h-3 w-3 text-white" />
            </div>
          ) : order.status === 'cancelled' ? (
            <div className="w-[18px] h-[18px] rounded-full bg-gray-400 flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-white text-[10px] font-bold leading-none">✕</span>
            </div>
          ) : (
            <div className="w-[18px] h-[18px] rounded-full border-2 border-muted-foreground/40 flex-shrink-0 mt-0.5" />
          )}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: card click area */}
          {/* biome-ignore lint/a11y/noStaticElementInteractions: card click area */}
          <div className="flex-1 min-w-0" onClick={onView}>
            {/* Row 1: order number */}
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">#{order.order_number}</span>
            </div>

            {/* Row 2: metadata */}
            <div className="flex items-center gap-1.5 mt-1 flex-wrap text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {safeFormatDate(order.reception_date, 'dd MMM yyyy') || '—'}
              </span>
              {order.mechanic_text && (
                <>
                  <span className="text-muted-foreground/40">•</span>
                  <span>{order.mechanic_text}</span>
                </>
              )}
              {order.total_amount > 0 && (
                <>
                  <span className="text-muted-foreground/40">•</span>
                  <span className="font-medium text-foreground">
                    {fmt(order.total_amount, order.currency)}
                  </span>
                </>
              )}
              {!isActive && order.completed_at && (
                <>
                  <span className="text-muted-foreground/40">•</span>
                  <span>Finalizat: {safeFormatDate(order.completed_at, 'dd MMM yyyy')}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right side: badge + hover actions */}
        <div className="flex items-center gap-1">
          {!isActive && <ServiceStatusBadge status={order.status} />}
          {(onEdit || onDelete) && (
            <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
              {onEdit && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit();
                  }}
                  title="Editează"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              )}
              {onDelete && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                  }}
                  title="Șterge"
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- Main Component ---

export function CarServiceTab({ carId }: { carId: string }) {
  const navigate = useNavigate();
  const {
    orders: carServiceOrders,
    isLoading,
    addOrder,
    updateOrder,
    updateStatus: updateServiceStatus,
    deleteOrder,
  } = useServiceOrders({ carId });

  const [isServiceFormOpen, setIsServiceFormOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceOrderWithRelations | null>(null);
  const [deletingService, setDeletingService] = useState<ServiceOrderWithRelations | null>(null);
  // Desenat din ținta înghețată — altfel, la închidere, „Sigur vrei să ștergi
  // comanda #SRV-0007?" rămâne „Sigur vrei să ștergi comanda #?" cât ține
  // animația. Ce se EXECUTĂ rămâne pe `deletingService`.
  const tintaDesenata = useTintaFerestrei(deletingService);
  const [isDeleting, setIsDeleting] = useState(false);

  const activeServices = useMemo(
    () => carServiceOrders.filter((o) => o.status === 'scheduled' || o.status === 'in_service'),
    [carServiceOrders]
  );
  const pastServices = useMemo(
    () => carServiceOrders.filter((o) => o.status === 'completed' || o.status === 'cancelled'),
    [carServiceOrders]
  );

  const totalCount = activeServices.length + pastServices.length;

  const handleDelete = async () => {
    if (!deletingService) return;
    setIsDeleting(true);
    try {
      await deleteOrder.mutateAsync(deletingService.id);
      toast.success('Comandă service ștearsă');
    } catch {
      toast.error('Eroare la ștergerea comenzii');
    } finally {
      setIsDeleting(false);
      setDeletingService(null);
    }
  };

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Wrench className="h-4 w-4 text-primary" />
            Service
          </h3>
          <Button
            size="xs"
            onClick={() => {
              setEditingService(null);
              setIsServiceFormOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Adaugă
          </Button>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : totalCount === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Wrench className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nicio comandă de service.</p>
          </div>
        ) : (
          <>
            <ServiceSection
              title="Active"
              items={activeServices}
              onView={(o) => navigate(`/service/${o.id}`)}
              onEdit={(o) => {
                setEditingService(o);
                setIsServiceFormOpen(true);
              }}
              onComplete={(o) => updateServiceStatus.mutate({ id: o.id, status: 'completed' })}
              onDelete={setDeletingService}
              isActive
            />
            <ServiceSection
              title="Istoric"
              items={pastServices}
              onView={(o) => navigate(`/service/${o.id}`)}
              onEdit={(o) => {
                setEditingService(o);
                setIsServiceFormOpen(true);
              }}
              onDelete={setDeletingService}
              collapsible
            />
          </>
        )}
      </div>

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deletingService}
        onOpenChange={(open) => {
          if (!open) setDeletingService(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge comanda de service</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur vrei să ștergi comanda{' '}
              <span className="font-medium text-foreground">#{tintaDesenata?.order_number}</span>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Nu</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
            >
              {isDeleting ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
