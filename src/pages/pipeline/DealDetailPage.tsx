import { CalendarClock, Euro, Pencil, Percent, Timer } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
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
import { useDealNotesCount } from '@/hooks/useDealNotes';
import { useDealStageHistory, useDealStageHistoryCount } from '@/hooks/useDealStageHistory';
import { useDealById } from '@/hooks/usePipeline';
import { usePipelineMutations } from '@/hooks/usePipelineMutations';
import { useDealDetailPageHeader } from './useDealDetailPageHeader';

const VALID_TABS = ['info', 'note', 'activitate', 'parcurs'];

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

  const { profile } = useAuth();
  const { deal, isLoading } = useDealById(id);
  const { updateStage, deleteDeal, isUpdatingStage, isDeleting } = usePipelineMutations(
    profile?.dealership_id
  );

  const { data: notesCount = 0 } = useDealNotesCount(id);
  const { data: stageTransitionsCount = 0 } = useDealStageHistoryCount(id);
  const { data: activityLog = [], isLoading: activityLoading } = useDealActivityLog(id, {
    enabled: activeTab === 'activitate',
  });
  const { data: stageHistory = [], isLoading: stageHistoryLoading } = useDealStageHistory(
    id || null,
    { enabled: activeTab === 'parcurs' }
  );

  const { weightedValue, daysInStage, isFollowUpOverdue } = useDealDetailsStats({
    deal,
    notesCount,
    tasks: [],
    stageTransitionsCount,
  });

  const { sidebarSections, statusOptions, secondaryActions, extraControls, headerIdentity } =
    useDealDetailPageHeader({
      deal,
      notesCount,
      stageTransitionsCount,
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
      navigate('/pipeline');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la ștergerea lead-ului');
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
            onStatusChange={async (value) => {
              if (!deal || value === deal.stage) {
                throw new Error('SUPPRESS_TOAST');
              }
              await updateStage({ id: deal.id, stage: value, updated_at: deal.updated_at });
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
    </>
  );
};

export default DealDetailPage;
