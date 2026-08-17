import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ChevronsUpDown,
  Clock,
  Globe,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Smartphone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { memo, useEffect, useState } from 'react';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import {
  type AddLogInput,
  CHANNEL_LABELS,
  CHANNELS,
  type CommChannel,
  type CommDirection,
  type CommunicationLog,
  DIRECTION_LABELS,
  useCommunicationLogs,
} from '@/hooks/useCommunicationLogs';
import { useTintaFerestrei } from '@/hooks/useTintaFerestrei';
import { cn, safeFormatDate } from '@/lib/utils';
import { CommunicationLogViewDialog } from './CommunicationLogViewDialog';
import { LogCommunicationDialog } from './LogCommunicationDialog';

// --- Channel icon map ---

const CHANNEL_ICONS: Record<CommChannel, typeof Phone> = {
  phone: Phone,
  sms: Smartphone,
  email: Mail,
  whatsapp: MessageSquare,
  in_person: Users,
  other: Globe,
};

// --- Props ---

interface CustomerCommunicationTabProps {
  customerId: string;
  saleId?: string | null;
  autoOpen?: boolean;
  onAutoOpenHandled?: () => void;
}

// --- Main Tab Component ---

export function CustomerCommunicationTab({
  customerId,
  saleId,
  autoOpen,
  onAutoOpenHandled,
}: CustomerCommunicationTabProps) {
  const { profile, role } = useAuth();
  const { logs, isLoading, addLog, deleteLog, updateLog } = useCommunicationLogs(customerId);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<CommunicationLog | null>(null);
  const [selectedChannels, setSelectedChannels] = useState<CommChannel[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);

  const toggleChannel = (value: CommChannel) => {
    setSelectedChannels((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  };
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);
  const [viewLog, setViewLog] = useState<CommunicationLog | null>(null);

  // Desenată din ținta înghețată: `CommunicationLogViewDialog` face
  // `if (!log) return null`, deci la închidere fereastra dispare brusc.
  const insemnareaDesenata = useTintaFerestrei(viewLog);

  // Fix: autoOpen in useEffect instead of render body
  useEffect(() => {
    if (autoOpen && !isDialogOpen) {
      setIsDialogOpen(true);
      onAutoOpenHandled?.();
    }
  }, [autoOpen, isDialogOpen, onAutoOpenHandled]);

  const handleAdd = () => {
    setEditingLog(null);
    setIsDialogOpen(true);
  };

  const handleEdit = (log: CommunicationLog) => {
    setEditingLog(log);
    setIsDialogOpen(true);
  };

  const handleDialogSubmit = (data: {
    channel: CommChannel;
    direction: CommDirection;
    subject: string;
    body_preview: string;
    duration_seconds: number | null;
    started_at: string;
  }) => {
    if (editingLog) {
      updateLog.mutate(
        {
          id: editingLog.id,
          channel: data.channel,
          direction: data.direction,
          subject: data.subject || null,
          body_preview: data.body_preview || null,
          duration_seconds: data.duration_seconds,
          started_at: data.started_at,
        },
        { onSuccess: () => setIsDialogOpen(false) }
      );
    } else {
      const input: AddLogInput = {
        customer_id: customerId,
        sale_id: saleId ?? null,
        direction: data.direction,
        channel: data.channel,
        subject: data.subject || undefined,
        body_preview: data.body_preview || undefined,
        started_at: data.started_at,
        duration_seconds: data.duration_seconds,
      };
      addLog.mutate(input, { onSuccess: () => setIsDialogOpen(false) });
    }
  };

  // Filtered logs
  const filteredLogs =
    selectedChannels.length === 0 ? logs : logs.filter((l) => selectedChannels.includes(l.channel));

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Phone className="h-4 w-4 text-primary" />
            Comunicare
          </h3>
          <Button size="sm" className="h-8 text-sm" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Log comunicare
          </Button>
        </div>

        {/* Channel filter dropdown — multi-select */}
        <div className="flex items-center gap-2">
          <Popover open={filterOpen} onOpenChange={setFilterOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                role="combobox"
                className={cn(
                  'h-8 text-sm justify-between font-normal',
                  selectedChannels.length > 0 && 'border-primary/50'
                )}
              >
                {selectedChannels.length === 0
                  ? `Toate (${logs.length})`
                  : `${selectedChannels.length} filtre active`}
                <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[200px] p-0" align="start">
              <div className="p-1">
                {CHANNELS.map(({ value, label }) => {
                  const count = logs.filter((l) => l.channel === value).length;
                  if (count === 0) return null;
                  return (
                    <label
                      key={value}
                      className="flex items-center gap-2 w-full px-2.5 py-1.5 text-sm hover:bg-muted transition-colors rounded-sm cursor-pointer"
                    >
                      <Checkbox
                        checked={selectedChannels.includes(value)}
                        onCheckedChange={() => toggleChannel(value)}
                        className="h-3.5 w-3.5"
                      />
                      <span className="flex-1 text-left">{label}</span>
                      <span className="text-xs text-muted-foreground">{count}</span>
                    </label>
                  );
                })}
                {selectedChannels.length > 0 && (
                  <button
                    type="button"
                    className="flex items-center gap-1 w-full px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors rounded-sm"
                    onClick={() => setSelectedChannels([])}
                  >
                    <X className="h-3 w-3" />
                    Resetează
                  </button>
                )}
              </div>
            </PopoverContent>
          </Popover>
          {selectedChannels.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-sm h-8"
              onClick={() => setSelectedChannels([])}
            >
              <X className="h-3 w-3 mr-1" />
              Resetează
            </Button>
          )}
        </div>

        {/* Log entries feed */}
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Phone className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">
              {selectedChannels.length === 0
                ? 'Nicio comunicare înregistrată.'
                : 'Nicio comunicare pentru filtrele selectate.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredLogs.map((log) => (
              <CommunicationLogEntry
                key={log.id}
                log={log}
                isOwner={log.agent_id === profile?.id || role === 'owner'}
                onView={() => setViewLog(log)}
                onEdit={() => handleEdit(log)}
                onDelete={() => setDeletingLogId(log.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Add/Edit Dialog */}
      <LogCommunicationDialog
        open={isDialogOpen}
        onOpenChange={(v) => {
          if (!v) setEditingLog(null);
          setIsDialogOpen(v);
        }}
        log={editingLog}
        onSubmit={handleDialogSubmit}
        isSubmitting={addLog.isPending || updateLog.isPending}
      />

      {/* Delete confirmation */}
      <AlertDialog open={!!deletingLogId} onOpenChange={(open) => !open && setDeletingLogId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ștergi comunicarea?</AlertDialogTitle>
            <AlertDialogDescription>Această acțiune nu poate fi anulată.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deletingLogId) {
                  deleteLog.mutate(deletingLogId, {
                    onSuccess: () => setDeletingLogId(null),
                  });
                }
              }}
            >
              {deleteLog.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* View Dialog */}
      <CommunicationLogViewDialog
        open={!!viewLog}
        onOpenChange={(open) => {
          if (!open) setViewLog(null);
        }}
        log={insemnareaDesenata}
      />
    </>
  );
}

// --- Log Entry Card ---

const CommunicationLogEntry = memo(function CommunicationLogEntry({
  log,
  isOwner,
  onView,
  onEdit,
  onDelete,
}: {
  log: CommunicationLog;
  isOwner: boolean;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const ChannelIcon = CHANNEL_ICONS[log.channel] || Globe;
  const DirectionIcon = log.direction === 'inbound' ? ArrowDownLeft : ArrowUpRight;
  const directionColor = log.direction === 'inbound' ? 'text-blue-500' : 'text-green-500';
  const durationMin = log.duration_seconds ? Math.round(log.duration_seconds / 60) : null;

  return (
    <div className="group border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 bg-muted/30 cursor-pointer">
      <div className="flex items-start justify-between gap-2">
        {/* Left: icon + title + metadata */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: view dialog trigger */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: card click area */}
        <div className="flex-1 min-w-0" onClick={onView}>
          {/* Row 1: icon + title */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 shrink-0">
              <ChannelIcon className="h-4 w-4 text-muted-foreground" />
              <DirectionIcon className={`h-3.5 w-3.5 ${directionColor}`} />
            </div>
            <span className="text-sm font-medium truncate">{log.subject}</span>
          </div>

          {/* Row 2: metadata + agent */}
          <div className="flex items-center gap-1.5 mt-1 ml-[42px] flex-wrap text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {safeFormatDate(log.started_at, 'd MMM yyyy, HH:mm')}
            </span>
            {durationMin != null && durationMin > 0 && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {durationMin} min
                </span>
              </>
            )}
            <span className="text-muted-foreground/40">•</span>
            <span>{CHANNEL_LABELS[log.channel]}</span>
            <span className="text-muted-foreground/40">•</span>
            <span>{DIRECTION_LABELS[log.direction]}</span>
            {log.agent?.full_name && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span className="text-primary">{log.agent.full_name}</span>
              </>
            )}
          </div>
        </div>

        {/* Right: action buttons */}
        <div className="flex items-center gap-1 shrink-0">
          {isOwner && (
            <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive hover:text-destructive"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                aria-label="Șterge comunicarea"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
