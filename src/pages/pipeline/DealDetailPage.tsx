import { CalendarClock, Euro, MessageSquare, Pencil, Percent, Timer } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CustomerCommunicationTab } from '@/components/customers/CustomerCommunicationTab';
import {
  DetailPageHeader,
  DetailPageLayout,
  kpiColors,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { DealActivityTab } from '@/components/pipeline/DealActivityTab';
import { DealInfoTab } from '@/components/pipeline/DealInfoTab';
import { DealJourneyTab } from '@/components/pipeline/DealJourneyTab';
import { DealNotesDetailTab } from '@/components/pipeline/DealNotesDetailTab';
import { DealTasksDetailTab } from '@/components/pipeline/DealTasksDetailTab';
import { TaskFormDialog, type TaskFormValues } from '@/components/tasks/TaskFormDialog';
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
import { useAuth } from '@/hooks/useAuth';
import { useDealActivityLog } from '@/hooks/useDealActivityLog';
import { useDealDetailsStats } from '@/hooks/useDealDetailsStats';
import { useDealNotes } from '@/hooks/useDealNotes';
import { useDealStageHistory } from '@/hooks/useDealStageHistory';
import { usePipeline } from '@/hooks/usePipeline';
import { usePipelineMutations } from '@/hooks/usePipelineMutations';
import { useTasks } from '@/hooks/useTasks';
import { useDealDetailPageHeader } from './useDealDetailPageHeader';

const VALID_TABS = ['info', 'parcurs', 'note', 'sarcini', 'comunicare', 'activitate'];
const EMPTY_UUID = '00000000-0000-0000-0000-000000000000';

function formatCurrency(value: number | null | undefined) {
  if (value == null) return '—';
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

const DealDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);

  const { profile } = useAuth();
  const { deals, isLoading } = usePipeline({ showClosed: true });
  const { updateStage, deleteDeal, isUpdatingStage, isDeleting } = usePipelineMutations(
    profile?.dealership_id
  );
  const deal = deals.find((item) => item.id === id) || null;

  const { notes: dealNotes } = useDealNotes(id || null);
  const { data: activityLog = [], isLoading: activityLoading } = useDealActivityLog(id);
  const { data: stageHistory = [], isLoading: stageHistoryLoading } = useDealStageHistory(
    id || null
  );

  const {
    tasks: dealTasks,
    isLoading: tasksLoading,
    addTask,
    completeTask,
  } = useTasks({
    customerId: deal?.customer_id || EMPTY_UUID,
    carId: deal?.car_id || undefined,
  });

  const {
    activeTasks,
    overdueTasksCount,
    notesCount,
    stageTransitionsCount,
    weightedValue,
    daysInStage,
    isFollowUpOverdue,
  } = useDealDetailsStats({
    deal,
    notes: dealNotes,
    tasks: deal ? dealTasks : [],
    stageHistory,
  });

  const { sidebarSections, statusOptions, secondaryActions, extraControls, headerIdentity } =
    useDealDetailPageHeader({
      deal,
      notesCount,
      activeTasksCount: activeTasks.length,
      overdueTasksCount,
      stageTransitionsCount,
      onAddTaskClick: () => setIsTaskFormOpen(true),
      onViewCustomerClick: () => {
        if (deal?.customer) navigate(`/clienti/${deal.customer.id}`);
      },
      onViewCarClick: () => {
        if (deal?.car) navigate(`/masini/${deal.car.id}`);
      },
      onDeleteClick: () => setShowDeleteDialog(true),
    });

  const handleDelete = async () => {
    if (!deal) return;
    try {
      await deleteDeal(deal.id);
      toast.success('Lead șters cu succes!');
      navigate('/pipeline');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la ștergerea lead-ului');
    }
  };

  const handleTaskFormSubmit = async (data: TaskFormValues) => {
    if (!deal) return;
    const assignees = Array.isArray(data.assigned_to) ? data.assigned_to : [data.assigned_to];

    try {
      await addTask.mutateAsync({
        title: data.title,
        description: data.description || null,
        task_type: data.task_type,
        priority: data.priority,
        status: data.status || 'pending',
        assignee_ids: assignees,
        due_date: data.due_date?.toISOString() || null,
        related_customer_id: deal.customer_id,
        related_car_id: deal.car_id,
        recurrence_type: data.recurrence_type || 'none',
        recurrence_interval: data.recurrence_interval || 1,
        recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
      });
      setIsTaskFormOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Nu s-a putut crea sarcina.');
    }
  };

  const kpiConfigs = deal
    ? {
        default: [
          {
            label: 'Valoare',
            value: formatCurrency(deal.expected_price),
            icon: Euro,
            iconBg: kpiColors.emerald.bg,
            iconColor: kpiColors.emerald.text,
          },
          {
            label: 'Probabilitate',
            value: `${deal.probability_percentage ?? 0}%`,
            icon: Percent,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Valoare ponderată',
            value: weightedValue > 0 ? formatCurrency(weightedValue) : '—',
            icon: CalendarClock,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
          {
            label: 'Timp în etapă',
            value: daysInStage == null ? '—' : `${daysInStage} zile`,
            icon: Timer,
            iconBg: isFollowUpOverdue ? kpiColors.red.bg : kpiColors.amber.bg,
            iconColor: isFollowUpOverdue ? kpiColors.red.text : kpiColors.amber.text,
          },
        ],
        note: [
          {
            label: 'Note',
            value: String(notesCount),
            icon: MessageSquare,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Sarcini active',
            value: String(activeTasks.length),
            icon: Timer,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Valoare',
            value: formatCurrency(deal.expected_price),
            icon: Euro,
            iconBg: kpiColors.emerald.bg,
            iconColor: kpiColors.emerald.text,
          },
          {
            label: 'Probabilitate',
            value: `${deal.probability_percentage ?? 0}%`,
            icon: Percent,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
        ],
        sarcini: [
          {
            label: 'Sarcini active',
            value: String(activeTasks.length),
            icon: Timer,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Întârziate',
            value: String(overdueTasksCount),
            icon: CalendarClock,
            iconBg: overdueTasksCount > 0 ? kpiColors.red.bg : kpiColors.green.bg,
            iconColor: overdueTasksCount > 0 ? kpiColors.red.text : kpiColors.green.text,
          },
          {
            label: 'Note',
            value: String(notesCount),
            icon: MessageSquare,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Timp în etapă',
            value: daysInStage == null ? '—' : `${daysInStage} zile`,
            icon: Timer,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
        ],
      }
    : {};

  const tabContents = deal
    ? [
        {
          id: 'info',
          content: (
            <DealInfoTab
              deal={deal}
              weightedValue={weightedValue}
              daysInStage={daysInStage}
              isFollowUpOverdue={isFollowUpOverdue}
            />
          ),
        },
        {
          id: 'parcurs',
          content: <DealJourneyTab entries={stageHistory} isLoading={stageHistoryLoading} />,
        },
        {
          id: 'note',
          content: <DealNotesDetailTab dealId={deal.id} />,
        },
        {
          id: 'sarcini',
          content: (
            <DealTasksDetailTab
              tasks={dealTasks}
              isLoading={tasksLoading}
              onAddTask={() => setIsTaskFormOpen(true)}
              onCompleteTask={(taskId) => completeTask.mutate(taskId)}
            />
          ),
        },
        {
          id: 'comunicare',
          content: <CustomerCommunicationTab customerId={deal.customer_id} />,
        },
        {
          id: 'activitate',
          content: <DealActivityTab entries={activityLog} isLoading={activityLoading} />,
        },
      ]
    : [];

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!!deal}
        notFoundRedirect="/pipeline"
        notFoundMessage="Lead-ul nu a fost găsit."
        header={
          <DetailPageHeader
            backTo="/pipeline"
            backLabel="Înapoi la lead-uri"
            identity={headerIdentity}
            status={deal?.stage || 'nou'}
            statusOptions={statusOptions}
            onStatusChange={(value) => {
              if (!deal || value === deal.stage) return;
              updateStage({ id: deal.id, stage: value, updated_at: deal.updated_at });
            }}
            isStatusDisabled={isUpdatingStage}
            primaryAction={{
              label: 'Editează',
              icon: Pencil,
              onClick: () => {
                if (deal) navigate(`/pipeline/oportunitati/${deal.id}/editare`);
              },
            }}
            secondaryActions={secondaryActions}
            extraControls={extraControls}
          />
        }
        sidebarSections={sidebarSections}
        sidebarStorageKey="pipeline-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={kpiConfigs}
        tabs={tabContents}
      />

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți lead-ul <strong>{deal?.deal_name}</strong>? Lead-ul va fi
              mutat în arhivă și nu va mai apărea în liste.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
            >
              {isDeleting ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TaskFormDialog
        open={isTaskFormOpen}
        onOpenChange={setIsTaskFormOpen}
        onSubmit={handleTaskFormSubmit}
        isSubmitting={addTask.isPending}
        fixedCustomerId={deal?.customer_id}
        fixedCarId={deal?.car_id}
      />
    </>
  );
};

export default DealDetailPage;
