import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Boxes, CalendarCheck, CreditCard, Pencil, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  DetailPageHeader,
  DetailPageLayout,
  type KPICardConfig,
  kpiColors,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { DeleteServiceOrderDialog } from '@/components/service/DeleteServiceOrderDialog';
import { ServiceActivityDetailTab } from '@/components/service/ServiceActivityDetailTab';
import { ServiceDocumenteDetailTab } from '@/components/service/ServiceDocumenteDetailTab';
import { ServiceGarantieDetailTab } from '@/components/service/ServiceGarantieDetailTab';
import { ServiceInfoDetailTab } from '@/components/service/ServiceInfoDetailTab';
import { ServiceLucrariDetailTab } from '@/components/service/ServiceLucrariDetailTab';
import { ServiceNotesDetailTab } from '@/components/service/ServiceNotesDetailTab';
import { ServicePhotosDetailTab } from '@/components/service/ServicePhotosDetailTab';
import { useServiceActivityLog } from '@/hooks/useServiceActivityLog';
import { useServiceDetailsStats } from '@/hooks/useServiceDetailsStats';
import { useServiceNotes } from '@/hooks/useServiceNotes';
import {
  type ServiceOrderStatus,
  useServiceOrderById,
  useServiceOrders,
} from '@/hooks/useServiceOrders';
import { supabase } from '@/integrations/supabase/client';
import { SALE_STATUS_LOST } from '@/lib/sales/saleStatus';
import { useServiceDetailPageHeader } from './useServiceDetailPageHeader';

/* ─── Helpers ─── */

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

/**
 * Comenzile de service își poartă moneda pe rând, în `service_orders.currency`.
 *
 * Moneda e OBLIGATORIE, fără valoare implicită. Avea `currency: string = 'RON'`
 * și niciunul dintre cele cinci apeluri nu o trecea — deci o comandă emisă în
 * euro își scria manopera, piesele și totalul cu „RON" lângă ele. Fratele
 * acestui ecran (`ServiceInfoDetailTab`) fusese deja reparat exact așa;
 * pagina asta rămăsese în urmă.
 *
 * O valoare implicită pe un parametru de monedă e o presupunere care nu se vede
 * la apel: codul citea corect, doar că nu întreba niciodată.
 */
const formatCurrency = (value: number, currency: 'RON' | 'EUR') =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

/* ─── Tab config ─── */

const VALID_TABS = ['info', 'note', 'activitate', 'lucrari', 'garantie', 'documente', 'fotografii'];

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

  const { notes: serviceNotes } = useServiceNotes(id || null, order?.car_id ?? null);

  const {
    data: activityPages,
    isLoading: activityLoading,
    hasNextPage: hasMoreActivity,
    isFetchingNextPage: isFetchingMoreActivity,
    fetchNextPage: fetchMoreActivity,
  } = useServiceActivityLog(id);
  const activityLogs = activityPages?.pages.flatMap((p) => p.rows) ?? [];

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
        // 🟥 Aici scria `'(cancelled,pierdut)'` — o listă bătută la maşină cu
        // o stare care nu există. `sales_status_check` nu permite `cancelled`,
        // iar în bază sunt ZERO rânduri cu ea. Jumătate din filtru era decor.
        // Starea moartă e una singură şi are nume în vocabular.
        .neq('status', SALE_STATUS_LOST)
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
    if (!order) {
      throw new Error('Comanda nu a fost găsită.');
    }
    if (updateStatus.isPending) {
      // Double-click protection — DetailPageHeader skips its success toast
      // when this rejects. The user-facing message is friendly if it ever
      // surfaces via a generic error toast.
      throw new Error('Operațiune în curs, așteaptă să se termine.');
    }
    await updateStatus.mutateAsync({ id: order.id, status: status as ServiceOrderStatus });
  };

  /* ─── Derived stats (memoized) ─── */
  const { itemCount, partCount, computedTotal, isOverdue, carLabel } = useServiceDetailsStats({
    order,
    notesCount: serviceNotes.length,
  });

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
        navigate(`/pipeline/oportunitati/nou?car_id=${order.car_id}`);
      },
      onDeleteClick: () => setDeleteOpen(true),
    });

  /* ─── KPI configs (config-driven, per tab) ─── */
  // `service_orders.currency` are `DEFAULT 'RON'`, deci un null istoric e lei.
  const moneda = order?.currency === 'EUR' ? 'EUR' : 'RON';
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
            value: formatCurrency(order.labor_total || 0, moneda),
            icon: Wrench,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Piese',
            value: formatCurrency(order.parts_total || 0, moneda),
            icon: Boxes,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
          {
            label: isOverdue ? 'Total (depășit)' : 'Total',
            value: formatCurrency(computedTotal || 0, moneda),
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
            value: formatCurrency(order.labor_total || 0, moneda),
            icon: CreditCard,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Total',
            value: formatCurrency(computedTotal || 0, moneda),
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
          content: <ServiceNotesDetailTab serviceOrderId={order.id} carId={order.car_id} />,
        },
        {
          id: 'activitate',
          content: (
            <ServiceActivityDetailTab
              entries={activityLogs}
              isLoading={activityLoading}
              hasMore={hasMoreActivity}
              isFetchingMore={isFetchingMoreActivity}
              onLoadMore={() => fetchMoreActivity()}
            />
          ),
        },
        {
          id: 'documente',
          feature: 'module.documents' as const,
          content: <ServiceDocumenteDetailTab serviceOrderId={order.id} />,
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

      {/* ── Delete confirmation — cascade preview + invoice blocker ── */}
      <DeleteServiceOrderDialog
        serviceOrderId={deleteOpen && order ? order.id : null}
        orderNumber={order?.order_number}
        onClose={() => setDeleteOpen(false)}
        onConfirm={async (id) => {
          try {
            await deleteOrder.mutateAsync(id);
            setDeleteOpen(false);
            navigate('/service');
          } catch {
            // toast shown by mutation onError
          }
        }}
        isDeleting={deleteOrder.isPending}
      />
    </>
  );
}
