import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  Car,
  FileText,
  Gauge,
  Loader2,
  MessageSquare,
  Paperclip,
  Pencil,
  ThumbsUp,
  Trash2,
  Upload,
} from 'lucide-react';
import { lazy, Suspense, useReducer } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ActivityFeed,
  DetailPageHeader,
  DetailPageLayout,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { TestDriveRescheduleDialog } from '@/features/test-drives/components/TestDriveRescheduleDialog';

// Tabs are lazy-loaded so opening /test-drive/:id doesn't ship the full
// Notes/Incident/Documents/Info bundles up-front.
const TestDriveInfoTab = lazy(() =>
  import('@/features/test-drives/components/TestDriveInfoTab').then((m) => ({
    default: m.TestDriveInfoTab,
  }))
);
const TestDriveNotesTab = lazy(() =>
  import('@/features/test-drives/components/TestDriveNotesTab').then((m) => ({
    default: m.TestDriveNotesTab,
  }))
);
const TestDriveDocumentsCard = lazy(() =>
  import('@/features/test-drives/components/TestDriveDocuments').then((m) => ({
    default: m.TestDriveDocumentsCard,
  }))
);
const TestDriveIncidentTab = lazy(() =>
  import('@/features/test-drives/components/TestDriveIncidentTab').then((m) => ({
    default: m.TestDriveIncidentTab,
  }))
);

const TabFallback = () => (
  <div className="rounded-xl border border-border bg-card p-5">
    <div className="space-y-3">
      <div className="h-4 w-32 animate-pulse rounded bg-muted" />
      <div className="h-24 w-full animate-pulse rounded bg-muted" />
    </div>
  </div>
);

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
import { useTestDriveById } from '@/features/test-drives/hooks/useTestDriveById';
import { useTestDriveActivity } from '@/features/test-drives/hooks/useTestDriveExtras';
import { useTestDriveIncident } from '@/features/test-drives/hooks/useTestDriveIncident';
import { useTestDriveMutations } from '@/features/test-drives/hooks/useTestDriveMutations';
import { useTestDriveNotes } from '@/features/test-drives/hooks/useTestDriveNotes';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { useTestDriveDetailPageHeader } from './useTestDriveDetailPageHeader';

// ── Constants ──────────────────────────────────────────────────────────────────

const VALID_TABS = ['info', 'note', 'activitate', 'documente', 'incident'];

// ── Dialog state ───────────────────────────────────────────────────────────────

type DialogType = 'delete' | 'reschedule' | null;
type DialogAction = { type: 'open'; dialog: NonNullable<DialogType> } | { type: 'close' };

const dialogReducer = (_state: DialogType, action: DialogAction): DialogType => {
  switch (action.type) {
    case 'open':
      return action.dialog;
    case 'close':
      return null;
  }
};

// Action-based icon mapping for TD activity feed. Canonical action_types are
// produced by `useTestDriveMutations`, `useTestDriveNotes`, `useTestDriveExtras`
// and the incident hook. Every surface uses this config so rows are visually
// distinguishable (INV-42 + INV-41).
// Status-change events all share the test-drive entity icon (Car) + a single
// blue color so the activity feed reads as "this is a status transition" at a
// glance, regardless of which target status was set (INV-42).
const STATUS_CHANGE_ICON = { icon: Car, bg: 'bg-blue-500' };

const TEST_DRIVE_ACTION_CONFIG: Record<string, { icon: typeof Car; bg: string }> = {
  // RPC-emitted status transitions — unified icon + color (Car / blue).
  cancel: STATUS_CHANGE_ICON,
  no_show: STATUS_CHANGE_ICON,
  check_in: STATUS_CHANGE_ICON,
  complete: STATUS_CHANGE_ICON,
  status_changed: STATUS_CHANGE_ICON,
  // Other RPC-emitted lifecycle events
  create: { icon: FileText, bg: 'bg-emerald-500' },
  incident: { icon: AlertTriangle, bg: 'bg-orange-500' },
  rescheduled: { icon: Calendar, bg: 'bg-blue-500' },
  update: { icon: Pencil, bg: 'bg-amber-500' },
  // Client-emitted (kept for backwards-compat with older rows)
  created: { icon: FileText, bg: 'bg-emerald-500' },
  updated: { icon: Pencil, bg: 'bg-amber-500' },
  km_end_updated: { icon: Gauge, bg: 'bg-amber-500' },
  interested_toggled: { icon: ThumbsUp, bg: 'bg-purple-500' },
  deleted: { icon: Trash2, bg: 'bg-red-500' },
  checklist_updated: { icon: Car, bg: 'bg-teal-500' },
  customer_feedback_updated: { icon: MessageSquare, bg: 'bg-indigo-500' },
  feedback_updated: { icon: MessageSquare, bg: 'bg-indigo-500' },
  feedback_deleted: { icon: Trash2, bg: 'bg-red-500' },
  note_created: { icon: MessageSquare, bg: 'bg-purple-500' },
  note_updated: { icon: Pencil, bg: 'bg-purple-500' },
  note_deleted: { icon: Trash2, bg: 'bg-red-500' },
  attachment_uploaded: { icon: Upload, bg: 'bg-sky-500' },
  attachment_deleted: { icon: Paperclip, bg: 'bg-red-500' },
  incident_reported: { icon: AlertTriangle, bg: 'bg-orange-500' },
  incident_updated: { icon: AlertTriangle, bg: 'bg-orange-500' },
};

// ── Main Component ─────────────────────────────────────────────────────────────

export default function TestDriveDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });

  // ── Data hooks ───────────────────────────────────────────────────────────────
  const { data: td, isLoading, error } = useTestDriveById(id);
  const {
    update: updateTd,
    remove: deleteTd,
    cancel: cancelTd,
    noShow: noShowTd,
    complete: completeTd,
    reschedule: rescheduleTd,
  } = useTestDriveMutations();
  // status (non-cancel/no_show/complete) + interested flow through `update`; the
  // state-machine commands route through dedicated RPCs (INV-55).
  const updateStatus = updateTd;
  const updateInterested = updateTd;
  const isStatusBusy =
    updateTd.isPending ||
    cancelTd.isPending ||
    noShowTd.isPending ||
    completeTd.isPending ||
    rescheduleTd.isPending;

  // Linked sale query
  const { data: linkedSale } = useQuery({
    queryKey: queryKeys.tdLinkedSale(td?.customer_id, td?.car_id),
    queryFn: async () => {
      if (!td?.customer_id || !td?.car_id) return null;
      const { data, error } = await supabase
        .from('sales')
        .select('id, status')
        .eq('customer_id', td.customer_id)
        .eq('car_id', td.car_id)
        .is('deleted_at', null)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!td?.customer_id && !!td?.car_id,
  });

  // Notes (internal only — feedback removed per spec)
  const {
    notes: internalNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useTestDriveNotes(id || null, 'note', {
    customerId: td?.customer_id ?? null,
    carId: td?.car_id ?? null,
  });

  // Incident (for sidebar badge)
  const { incident } = useTestDriveIncident(id || '');

  // Activity log
  const { data: tdActivity = [], isLoading: tdActivityLoading } = useTestDriveActivity(id);
  const tdActivityEntries = tdActivity.map((entry) => ({
    ...entry,
    entity_type: 'test_drive' as const,
    entity_id: id || null,
  }));

  // ── UI state ─────────────────────────────────────────────────────────────────
  const [activeDialog, dispatchDialog] = useReducer(dialogReducer, null);

  // ── Action handlers ──────────────────────────────────────────────────────────

  const handleStatusChange = async (status: string) => {
    if (!td || isStatusBusy) {
      throw new Error('SUPPRESS_TOAST');
    }
    // Route state-machine transitions through dedicated RPCs. Let any
    // rejection propagate so DetailPageHeader skips the success toast when
    // the mutation fails (mutation's onError already toasts).
    if (status === 'cancelled') {
      await cancelTd.mutateAsync({ id: td.id });
    } else if (status === 'no_show') {
      await noShowTd.mutateAsync({ id: td.id });
    } else if (status === 'completed') {
      await completeTd.mutateAsync({ id: td.id, km_end: null });
    } else {
      await updateStatus.mutateAsync({ id: td.id, status });
    }
  };

  const handleDelete = async () => {
    if (!td || deleteTd.isPending) return;
    try {
      await deleteTd.mutateAsync(td.id);
      dispatchDialog({ type: 'close' });
      navigate('/test-drive');
    } catch {
      // Error handled by mutation
    }
  };

  const handleReschedule = async (values: { date: string; route: string; duration: string }) => {
    if (!td || !values.date || rescheduleTd.isPending) return;
    try {
      // INV-55: route through reschedule_test_drive RPC so the state-machine,
      // recovery transition (cancelled/no_show → scheduled), and Romanian
      // activity log entry all happen server-side as one atomic step.
      // No client-side toast / logActivity — the RPC handles audit trail and
      // DetailPageHeader surfaces the status change.
      await rescheduleTd.mutateAsync({
        id: td.id,
        date: values.date,
        route: values.route || null,
        duration: values.duration ? parseInt(values.duration, 10) : null,
      });
      dispatchDialog({ type: 'close' });
    } catch {
      /* Error handled by mutation */
    }
  };

  // ── Derived KM values (consumed by the header hook below) ───────────────────

  const kmStart = td?.test_drive_km_start ?? null;
  const kmEnd = td?.test_drive_km_end ?? null;
  const kmError = kmStart != null && kmEnd != null && kmEnd < kmStart;

  // ── Header config (sidebar / KPIs / actions / identity) ─────────────────────

  const {
    sidebarSections,
    statusOptions,
    secondaryActions,
    primaryAction,
    extraControls,
    headerIdentity,
    kpiCards,
  } = useTestDriveDetailPageHeader({
    td,
    internalNotes,
    incident,
    kmStart,
    kmEnd,
    kmError,
    isStatusPending: isStatusBusy,
    onReschedule: () => dispatchDialog({ type: 'open', dialog: 'reschedule' }),
    onReportIncident: () => changeTab('incident'),
    onCreateOffer: () => {
      if (!td) return;
      const params = new URLSearchParams();
      params.set('customerId', td.customer_id);
      if (td.car_id) params.set('carId', td.car_id);
      params.set('source', 'test_drive');
      navigate(`/pipeline/oportunitati/nou?${params.toString()}`);
    },
    onDelete: () => dispatchDialog({ type: 'open', dialog: 'delete' }),
    onComplete: () => handleStatusChange('completed'),
    onEdit: () => {
      if (td) navigate(`/test-drive/${td.id}/editare`);
    },
  });

  // ── Loading / not-found short-circuit ────────────────────────────────────────
  // All hooks above run unconditionally. Below this point, `td` is non-null
  // and TS narrows accordingly, so derived values + JSX drop the `?.` chains.

  if (isLoading || error || !td) {
    return (
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!error && !!td}
        notFoundRedirect="/test-drive"
        notFoundMessage="Test drive-ul nu a fost găsit."
        header={null}
        sidebarSections={[]}
        sidebarStorageKey="td-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={{ default: [] }}
        tabs={[]}
      />
    );
  }

  // ── Tab content ──────────────────────────────────────────────────────────────

  const tabs = [
    {
      id: 'info',
      content: (
        <Suspense fallback={<TabFallback />}>
          <TestDriveInfoTab
            td={td}
            linkedSale={linkedSale}
            isInterestedPending={updateInterested.isPending}
            onMarkInterested={(interested) =>
              updateInterested.mutate({ id: td.id, test_drive_interested: interested })
            }
          />
        </Suspense>
      ),
    },
    {
      id: 'note',
      content: (
        <Suspense fallback={<TabFallback />}>
          <TestDriveNotesTab
            notes={internalNotes}
            isLoading={notesLoading}
            currentUserId={profile?.id}
            isAddPending={addNote.isPending}
            isUpdatePending={updateNote.isPending}
            isDeletePending={deleteNote.isPending}
            onAdd={(content, onSuccess) => addNote.mutate(content, { onSuccess })}
            onUpdate={(noteId, content, onSuccess) =>
              updateNote.mutate({ noteId, content }, { onSuccess })
            }
            onDelete={(noteId) => deleteNote.mutate(noteId)}
          />
        </Suspense>
      ),
    },
    {
      id: 'activitate',
      content: (
        <ActivityFeed
          entries={tdActivityEntries}
          isLoading={tdActivityLoading}
          actionConfig={TEST_DRIVE_ACTION_CONFIG}
          hideFilters
        />
      ),
    },
    {
      id: 'documente',
      feature: 'module.documents' as const,
      content: (
        <Suspense fallback={<TabFallback />}>
          <TestDriveDocumentsCard testDriveId={td.id} />
        </Suspense>
      ),
    },
    {
      id: 'incident',
      content: (
        <Suspense fallback={<TabFallback />}>
          <TestDriveIncidentTab
            testDriveId={td.id}
            carId={td.car_id}
            testDriveStatus={td.status}
            kmEnd={td.test_drive_km_end}
          />
        </Suspense>
      ),
    },
  ];

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!error && !!td}
        notFoundRedirect="/test-drive"
        notFoundMessage="Test drive-ul nu a fost găsit."
        header={
          <DetailPageHeader
            backTo="/test-drive"
            backLabel="Înapoi la test drive-uri"
            identity={headerIdentity}
            status={td.status || 'scheduled'}
            statusOptions={statusOptions}
            onStatusChange={handleStatusChange}
            isStatusDisabled={isStatusBusy}
            primaryAction={primaryAction}
            secondaryActions={secondaryActions}
            extraControls={extraControls}
          />
        }
        sidebarSections={sidebarSections}
        sidebarStorageKey="td-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={{ default: kpiCards }}
        tabs={tabs}
      />

      {/* ── Dialogs ── */}

      <AlertDialog
        open={activeDialog === 'delete'}
        onOpenChange={(open) => !open && dispatchDialog({ type: 'close' })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge test drive</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi acest test drive? Acțiunea nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={deleteTd.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteTd.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TestDriveRescheduleDialog
        open={activeDialog === 'reschedule'}
        onOpenChange={(open) =>
          open
            ? dispatchDialog({ type: 'open', dialog: 'reschedule' })
            : dispatchDialog({ type: 'close' })
        }
        defaultRoute={td.test_drive_route}
        isPending={updateTd.isPending}
        onSubmit={handleReschedule}
        carId={td.car_id}
        testDriveId={td.id}
      />
    </>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────
