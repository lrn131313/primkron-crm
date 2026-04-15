import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Boxes, CalendarCheck, CreditCard, Loader2, Pencil, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ActivityFeed,
  DetailPageHeader,
  DetailPageLayout,
  type KPICardConfig,
  kpiColors,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { ServiceDocumenteDetailTab } from '@/components/service/ServiceDocumenteDetailTab';
import { ServiceFacturareDetailTab } from '@/components/service/ServiceFacturareDetailTab';
import { ServiceGarantieDetailTab } from '@/components/service/ServiceGarantieDetailTab';
import { ServiceInfoDetailTab } from '@/components/service/ServiceInfoDetailTab';
import { ServiceLucrariDetailTab } from '@/components/service/ServiceLucrariDetailTab';
import { ServiceNotesDetailTab } from '@/components/service/ServiceNotesDetailTab';
import { ServicePhotosDetailTab } from '@/components/service/ServicePhotosDetailTab';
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
import { useServiceDetailsStats } from '@/hooks/useServiceDetailsStats';
import { useServiceNotes } from '@/hooks/useServiceNotes';
import {
  type ServiceOrderStatus,
  useServiceOrderById,
  useServiceOrders,
} from '@/hooks/useServiceOrders';
import { supabase } from '@/integrations/supabase/client';
import { useServiceDetailPageHeader } from './useServiceDetailPageHeader';

/* ─── Helpers ─── */

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const formatCurrency = (value: number, currency: string = 'RON') =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

/* ─── Tab config ─── */

const VALID_TABS = [
  'info',
  'lucrari',
  'garantie',
  'note',
  'activitate',
  'documente',
  'facturare',
  'fotografii',
];

/* ═══════════════════════════════════════════════════
   ServiceDetailPage — L-frame layout (shared components)
   ═══════════════════════════════════════════════════ */

export default function ServiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });
  const { data: order, isLoading, error } = useServiceOrderById(id);
  const { updateStatus, deleteOrder } = useServiceOrders({});

  const [deleteOpen, setDeleteOpen] = useState(false);

  const { notes: serviceNotes } = useServiceNotes(id || null);

  // Activity log for this service order
  const {
    data: activityLogs = [],
    isLoading: activityLoading,
    error: activityError,
  } = useQuery({
    queryKey: ['activity-log', 'service_order', id],
    queryFn: async () => {
      if (!id) return [];
      const { data, error } = await supabase
        .from('activity_log')
        .select('*')
        .eq('entity_type', 'service_order')
        .eq('entity_id', id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data || [];
    },
    enabled: !!id,
  });

  // Check if the car has an active sale
  const { data: linkedSale } = useQuery({
    queryKey: ['sale-for-car', order?.car_id],
    queryFn: async () => {
      if (!order?.car_id) return null;
      const { data, error } = await supabase
        .from('sales')
        .select('id, status')
        .eq('car_id', order.car_id)
        .is('deleted_at', null)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!order?.car_id,
  });

  // Event handlers
  const handleStatusChange = async (status: string) => {
    if (!order || updateStatus.isPending) return;
    try {
      await updateStatus.mutateAsync({ id: order.id, status: status as ServiceOrderStatus });
    } catch {
      // toast shown by mutation
    }
  };

  const handleDelete = async () => {
    if (!order || deleteOrder.isPending) return;
    try {
      await deleteOrder.mutateAsync(order.id);
      setDeleteOpen(false);
      navigate('/service');
    } catch {
      // toast shown by mutation
    }
  };

  /* ─── Derived stats (memoized) ─── */
  const { itemCount, partCount, computedTotal, isOverdue, customerName, carLabel } =
    useServiceDetailsStats({ order, notesCount: serviceNotes.length });

  /* ─── Header orchestration (sidebar, status, actions, identity, alerts) ─── */
  const { sidebarSections, statusOptions, secondaryActions, headerIdentity, headerAlerts } =
    useServiceDetailPageHeader({
      order,
      notesCount: serviceNotes.length,
      workCount: itemCount + partCount,
      isOverdue,
      hasLinkedSale: !!linkedSale,
      linkedSaleId: linkedSale?.id ?? null,
      onViewLinkedSale: () => linkedSale && navigate(`/vanzari/${linkedSale.id}`),
      onAddItemClick: () => order && navigate(`/service/${order.id}/editare?tab=lucrari`),
      onAddPartClick: () => order && navigate(`/service/${order.id}/editare?tab=piese`),
      onAddToPipelineClick: () => {
        if (!order) return;
        navigate(
          `/pipeline/oportunitati/nou?car_id=${order.car_id}${order.customer_id ? `&customer_id=${order.customer_id}` : ''}`
        );
      },
      onDeleteClick: () => setDeleteOpen(true),
    });

  /* ─── KPI configs (config-driven, per tab) ─── */
  const kpiConfigs: Record<string, KPICardConfig[]> = order
    ? {
        default: [
          {
            label: 'Recepție',
            value: safeFormat(order.reception_date, 'dd MMM'),
            icon: CalendarCheck,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Manoperă',
            value: formatCurrency(order.labor_total || 0),
            icon: Wrench,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Piese',
            value: formatCurrency(order.parts_total || 0),
            icon: Boxes,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
          {
            label: isOverdue ? 'Total (depășit)' : 'Total',
            value: formatCurrency(computedTotal || 0),
            icon: CreditCard,
            iconBg: isOverdue ? kpiColors.red.bg : kpiColors.emerald.bg,
            iconColor: isOverdue ? kpiColors.red.text : kpiColors.emerald.text,
          },
        ],
        items: [
          {
            label: 'Lucrări',
            value: String(itemCount),
            icon: Wrench,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Piese',
            value: String(partCount),
            icon: Boxes,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
          {
            label: 'Manoperă',
            value: formatCurrency(order.labor_total || 0),
            icon: CreditCard,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Total',
            value: formatCurrency(computedTotal || 0),
            icon: CreditCard,
            iconBg: kpiColors.emerald.bg,
            iconColor: kpiColors.emerald.text,
          },
        ],
      }
    : {};

  /* ─── Tab content definitions ─── */
  const tabContents = order
    ? [
        {
          id: 'info',
          content: (
            <ServiceInfoDetailTab
              order={order}
              itemCount={itemCount}
              partCount={partCount}
              computedTotal={computedTotal}
              customerName={customerName}
              carLabel={carLabel}
            />
          ),
        },
        {
          id: 'lucrari',
          content: (
            <ServiceLucrariDetailTab
              order={order}
              itemCount={itemCount}
              partCount={partCount}
              computedTotal={computedTotal}
            />
          ),
        },
        {
          id: 'garantie',
          content: <ServiceGarantieDetailTab order={order} />,
        },
        {
          id: 'note',
          content: <ServiceNotesDetailTab serviceOrderId={order.id} />,
        },
        {
          id: 'activitate',
          content: (
            <ActivityFeed
              entries={activityLogs}
              isLoading={activityLoading}
              error={activityError}
              hideFilters
            />
          ),
        },
        {
          id: 'documente',
          content: <ServiceDocumenteDetailTab />,
        },
        {
          id: 'facturare',
          content: <ServiceFacturareDetailTab />,
        },
        {
          id: 'fotografii',
          content: <ServicePhotosDetailTab serviceOrderId={order.id} />,
        },
      ]
    : [];

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!error && !!order}
        notFoundRedirect="/service"
        notFoundMessage="Comanda de service nu a fost găsită."
        header={
          <DetailPageHeader
            backTo="/service"
            backLabel="Înapoi la service"
            identity={headerIdentity}
            status={order?.status || 'scheduled'}
            statusOptions={statusOptions}
            onStatusChange={handleStatusChange}
            isStatusDisabled={updateStatus.isPending}
            primaryAction={{
              label: 'Editează',
              icon: Pencil,
              onClick: () => order && navigate(`/service/${order.id}/editare`),
            }}
            secondaryActions={secondaryActions}
            extraControls={undefined}
            alerts={headerAlerts}
          />
        }
        sidebarSections={sidebarSections}
        sidebarStorageKey="service-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={kpiConfigs}
        tabs={tabContents}
      />

      {/* ── Delete Confirmation ── */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge comanda de service</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi comanda <strong>{order?.order_number}</strong>? Acțiunea
              nu poate fi anulată. Toate lucrările și piesele asociate vor fi șterse.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={deleteOrder.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteOrder.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
