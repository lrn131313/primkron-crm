import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Calendar,
  CalendarClock,
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { TestDriveAddDialog } from '@/components/test-drives/TestDriveAddDialog';
import { TestDriveEditDialog } from '@/components/test-drives/TestDriveEditDialog';
import { TestDriveViewDialog } from '@/components/test-drives/TestDriveViewDialog';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  type TestDriveWithRelations,
  useAllTestDrives,
  useDeleteTestDrive,
  useUpdateTestDriveStatus,
} from '@/hooks/useAllTestDrives';

// --- Types & Constants ---

interface TestDriveTabProps {
  customerId: string;
  enabled: boolean;
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  scheduled: {
    label: 'Programat',
    className:
      'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  },
  in_progress: {
    label: 'În desfășurare',
    className:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  completed: {
    label: 'Finalizat',
    className:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
  },
  cancelled: {
    label: 'Anulat',
    className:
      'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:border-gray-700',
  },
  no_show: {
    label: 'Neprezentat',
    className:
      'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
};

// --- Helpers ---

function formatTdDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  try {
    return format(new Date(dateStr), 'd MMM yyyy, HH:mm', { locale: ro });
  } catch {
    return '—';
  }
}

function formatDuration(minutes: number | null): string | null {
  if (minutes == null) return null;
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

function getKmDriven(td: TestDriveWithRelations): number | null {
  if (td.test_drive_km_start != null && td.test_drive_km_end != null) {
    return td.test_drive_km_end - td.test_drive_km_start;
  }
  return null;
}

function getCarLabel(td: TestDriveWithRelations): string {
  if (!td.car) return 'Mașină nespecificată';
  return `${td.car.make} ${td.car.model} (${td.car.year})`;
}

// --- Section Component ---

function TestDriveSection({
  title,
  items,
  onView,
  onEdit,
  onDelete,
  onComplete,
  collapsible,
}: {
  title: string;
  items: TestDriveWithRelations[];
  onView: (td: TestDriveWithRelations) => void;
  onEdit: (td: TestDriveWithRelations) => void;
  onDelete: (td: TestDriveWithRelations) => void;
  onComplete?: (td: TestDriveWithRelations) => void;
  collapsible?: boolean;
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
      {expanded && (
        <div className="space-y-2">
          {items.map((td) => (
            <TestDriveCard
              key={td.id}
              td={td}
              onView={() => onView(td)}
              onEdit={() => onEdit(td)}
              onDelete={() => onDelete(td)}
              onComplete={onComplete ? () => onComplete(td) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// --- Card Component ---

function TestDriveCard({
  td,
  onView,
  onEdit,
  onDelete,
  onComplete,
}: {
  td: TestDriveWithRelations;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onComplete?: () => void;
}) {
  const statusCfg = STATUS_CONFIG[td.status ?? ''] ?? STATUS_CONFIG.scheduled;
  const duration = formatDuration(td.test_drive_duration);
  const kmDriven = getKmDriven(td);
  const isScheduled = td.status === 'scheduled' || td.status === 'in_progress';
  const isCompleted = td.status === 'completed';
  const isCancelledOrNoShow = td.status === 'cancelled' || td.status === 'no_show';
  const checklist = td.test_drive_checklist as Record<string, boolean> | null;
  const {
    canEdit = false,
    canComplete = false,
    canDelete = false,
    isViewOnly = true,
  } = td.permissions ?? {};

  return (
    <div
      className={`border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer group bg-background ${isViewOnly ? 'opacity-50' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        {/* Left: complete button + car + metadata */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: card click area */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: card click area */}
        <div className="flex-1 min-w-0" onClick={onView}>
          {/* Row 1: complete circle + car label */}
          <div className="flex items-center gap-2 flex-wrap">
            {isScheduled && onComplete && canComplete ? (
              <button
                type="button"
                className="w-[18px] h-[18px] rounded-full border-2 border-muted-foreground/40 hover:border-primary hover:bg-primary/10 transition-colors flex-shrink-0"
                onClick={(e) => {
                  e.stopPropagation();
                  onComplete();
                }}
                title="Finalizează"
              />
            ) : isCompleted ? (
              <div className="w-[18px] h-[18px] rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0">
                <Check className="h-3 w-3 text-white" />
              </div>
            ) : isCancelledOrNoShow ? (
              <div className="w-[18px] h-[18px] rounded-full bg-gray-400 flex items-center justify-center flex-shrink-0">
                <span className="text-white text-[10px] font-bold leading-none">✕</span>
              </div>
            ) : isScheduled ? (
              <div className="w-[18px] h-[18px] rounded-full border-2 border-muted-foreground/40 flex-shrink-0" />
            ) : null}
            <span className="text-sm font-medium truncate">{getCarLabel(td)}</span>
          </div>

          {/* Row 2: date, duration, agent, route */}
          <div className="flex items-center gap-1.5 mt-1 ml-[26px] flex-wrap text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {formatTdDate(td.test_drive_date)}
            </span>
            {duration && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {duration}
                </span>
              </>
            )}
            {td.agent && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span>{td.agent.full_name}</span>
              </>
            )}
            {td.test_drive_route && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span>{td.test_drive_route}</span>
              </>
            )}
          </div>

          {/* Row 3: completed extras */}
          {isCompleted && (
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              {td.test_drive_interested != null && (
                <Badge
                  variant="outline"
                  className={`text-xs px-1.5 py-0 pointer-events-none ${
                    td.test_drive_interested
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700'
                  }`}
                >
                  {td.test_drive_interested ? '\u2713 Interesat' : '\u2715 Neinteresat'}
                </Badge>
              )}
              {kmDriven != null && (
                <span className="text-xs text-muted-foreground">
                  {kmDriven.toLocaleString('ro-RO')} km parcur\u0219i
                </span>
              )}
            </div>
          )}

          {/* Row 3b: customer feedback (completed only) */}
          {isCompleted && td.customer_feedback && (
            <p className="text-xs text-muted-foreground italic mt-1 truncate">
              {td.customer_feedback}
            </p>
          )}

          {/* Row 3c: checklist summary (scheduled only) */}
          {td.status === 'scheduled' && checklist && (
            <div className="flex items-center gap-2 mt-1.5 text-xs text-muted-foreground">
              <ChecklistIndicator label="Act identitate" checked={!!checklist.id_verified} />
              <ChecklistIndicator label="Acord semnat" checked={!!checklist.agreement_signed} />
              <ChecklistIndicator label="Asigurare" checked={!!checklist.insurance_active} />
            </div>
          )}
        </div>

        {/* Right: status badge + action buttons */}
        <div className="flex items-center gap-1">
          {!isScheduled && (
            <Badge
              variant="outline"
              className={`text-xs px-1.5 py-0 pointer-events-none shrink-0 ${statusCfg.className}`}
            >
              {statusCfg.label}
            </Badge>
          )}
          {!isViewOnly && (canEdit || canDelete) && (
            <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
              {canEdit && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={onEdit}
                  title="Editează"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              )}
              {canDelete && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={onDelete}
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

// --- Checklist indicator ---

function ChecklistIndicator({ label, checked }: { label: string; checked: boolean }) {
  return (
    <span className={checked ? 'text-emerald-600' : 'text-muted-foreground/60'}>
      {checked ? '\u2611' : '\u2610'} {label}
    </span>
  );
}

// --- Main Component ---

export function TestDriveTab({ customerId, enabled }: TestDriveTabProps) {
  const { data: testDrives = [], isLoading } = useAllTestDrives({ customerId });
  const deleteTestDrive = useDeleteTestDrive();
  const updateStatus = useUpdateTestDriveStatus();

  const [addOpen, setAddOpen] = useState(false);
  const [viewTd, setViewTd] = useState<TestDriveWithRelations | null>(null);
  const [editTd, setEditTd] = useState<TestDriveWithRelations | null>(null);
  const [deleteTdId, setDeleteTdId] = useState<string | null>(null);

  // Group and sort
  const { scheduled, finished } = useMemo(() => {
    const s: TestDriveWithRelations[] = [];
    const f: TestDriveWithRelations[] = [];

    for (const td of testDrives) {
      const st = td.status ?? '';
      if (st === 'scheduled' || st === 'in_progress') s.push(td);
      else f.push(td);
    }

    // Scheduled: ascending by date (nearest first)
    s.sort((a, b) => {
      const da = a.test_drive_date ?? '';
      const db = b.test_drive_date ?? '';
      return da.localeCompare(db);
    });
    // Finished: descending by date
    f.sort((a, b) => {
      const da = a.test_drive_date ?? '';
      const db = b.test_drive_date ?? '';
      return db.localeCompare(da);
    });

    return { scheduled: s, finished: f };
  }, [testDrives]);

  const scheduledCount = scheduled.length;
  const totalCount = testDrives.length;

  const handleComplete = (td: TestDriveWithRelations) => {
    updateStatus.mutate({ id: td.id, status: 'completed' });
  };

  return (
    <>
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            Test Drive-uri
            {scheduledCount > 0 && (
              <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
                {scheduledCount}
              </span>
            )}
          </h3>
          <Button variant="outline" size="xs" onClick={() => setAddOpen(true)}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Programează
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
            <Car className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Niciun test drive înregistrat.</p>
          </div>
        ) : (
          <>
            <TestDriveSection
              title="Programate"
              items={scheduled}
              onView={setViewTd}
              onEdit={setEditTd}
              onDelete={(td) => setDeleteTdId(td.id)}
              onComplete={handleComplete}
            />
            <TestDriveSection
              title="Finalizate / Anulate"
              items={finished}
              onView={setViewTd}
              onEdit={setEditTd}
              onDelete={(td) => setDeleteTdId(td.id)}
              collapsible
            />
          </>
        )}
      </div>

      {/* Add Dialog */}
      <TestDriveAddDialog open={addOpen} onOpenChange={setAddOpen} customerId={customerId} />

      {/* View Dialog */}
      <TestDriveViewDialog
        open={!!viewTd}
        onOpenChange={(open) => {
          if (!open) setViewTd(null);
        }}
        testDrive={viewTd}
      />

      {/* Edit Dialog */}
      <TestDriveEditDialog
        open={!!editTd}
        onOpenChange={(open) => {
          if (!open) setEditTd(null);
        }}
        testDrive={editTd}
      />

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteTdId}
        onOpenChange={(open) => {
          if (!open) setDeleteTdId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ștergi test drive-ul?</AlertDialogTitle>
            <AlertDialogDescription>Această acțiune nu poate fi anulată.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteTdId) {
                  deleteTestDrive.mutate(deleteTdId, {
                    onSuccess: () => setDeleteTdId(null),
                  });
                }
              }}
            >
              {deleteTestDrive.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
