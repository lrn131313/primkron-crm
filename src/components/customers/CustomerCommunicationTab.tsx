import {
  ArrowDownLeft,
  ArrowUpRight,
  Globe,
  Loader2,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { DateTimePicker } from '@/components/ui/date-time-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  type AddLogInput,
  CHANNEL_LABELS,
  CHANNELS,
  type CommChannel,
  type CommDirection,
  type CommunicationLog,
  DIRECTION_LABELS,
  DIRECTIONS,
  type UpdateLogInput,
  useCommunicationLogs,
} from '@/hooks/useCommunicationLogs';
import { useAuth } from '@/hooks/useAuth';
import { safeFormatDate } from '@/lib/utils';
import { CommunicationLogViewDialog } from './CommunicationLogViewDialog';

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
  const { profile } = useAuth();
  const { logs, isLoading, addLog, deleteLog, updateLog } = useCommunicationLogs(customerId);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<CommunicationLog | null>(null);
  const [channelFilter, setChannelFilter] = useState<CommChannel | 'all'>('all');
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);
  const [viewLog, setViewLog] = useState<CommunicationLog | null>(null);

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
    channelFilter === 'all' ? logs : logs.filter((l) => l.channel === channelFilter);

  return (
    <>
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Phone className="h-4 w-4 text-primary" />
            Comunicare
            {logs.length > 0 && (
              <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
                {logs.length}
              </span>
            )}
          </h3>
          <Button variant="outline" size="xs" onClick={handleAdd}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Log comunicare
          </Button>
        </div>

        {/* Channel filter pills */}
        <div className="flex flex-wrap gap-3 mb-4">
          <Button
            size="sm"
            variant={channelFilter === 'all' ? 'default' : 'outline'}
            className="h-8 text-sm px-2.5"
            onClick={() => setChannelFilter('all')}
          >
            Toate ({logs.length})
          </Button>
          {CHANNELS.map(({ value, label }) => {
            const count = logs.filter((l) => l.channel === value).length;
            if (count === 0) return null;
            return (
              <Button
                key={value}
                size="sm"
                variant={channelFilter === value ? 'default' : 'outline'}
                className="h-8 text-sm px-2.5"
                onClick={() => setChannelFilter(value)}
              >
                {label} ({count})
              </Button>
            );
          })}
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
              {channelFilter === 'all'
                ? 'Nicio comunicare înregistrată.'
                : `Nicio comunicare de tip ${CHANNEL_LABELS[channelFilter]}.`}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredLogs.map((log) => (
              <CommunicationLogEntry
                key={log.id}
                log={log}
                isOwner={log.agent_id === profile?.id}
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
        log={viewLog}
      />
    </>
  );
}

// --- Log Entry Card ---

function CommunicationLogEntry({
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
    <div className="group py-3 border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md px-3 bg-background">
      <div className="flex items-start gap-3">
        {/* Channel + direction icon */}
        <div className="flex items-center gap-1 shrink-0 pt-0.5">
          <ChannelIcon className="h-4 w-4 text-muted-foreground" />
          <DirectionIcon className={`h-3.5 w-3.5 ${directionColor}`} />
        </div>

        {/* Content */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: view dialog trigger */}
        {/* biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: clickable entry */}
        <div className="flex-1 min-w-0 cursor-pointer" role="button" onClick={onView}>
          <span className="text-xs text-muted-foreground">
            {CHANNEL_LABELS[log.channel]} &middot; {DIRECTION_LABELS[log.direction]}
          </span>
          {log.subject && <p className="text-sm font-medium mt-0.5">{log.subject}</p>}
          {log.body_preview && (
            <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{log.body_preview}</p>
          )}
        </div>

        {/* Hover actions */}
        {isOwner && (
          <div className="flex gap-0.5 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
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

      {/* Footer: agent + time + duration */}
      <Separator className="my-1.5" />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{log.agent?.full_name || 'Necunoscut'}</span>
        <div className="flex items-center gap-2">
          <span>{safeFormatDate(log.started_at, 'dd MMM yyyy, HH:mm')}</span>
          {durationMin != null && durationMin > 0 && (
            <span className="text-muted-foreground">{durationMin} min</span>
          )}
        </div>
      </div>
    </div>
  );
}

// --- Reusable Dialog (Add + Edit) ---

interface LogCommunicationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  log?: CommunicationLog | null;
  onSubmit?: (data: {
    channel: CommChannel;
    direction: CommDirection;
    subject: string;
    body_preview: string;
    duration_seconds: number | null;
    started_at: string;
  }) => void;
  isSubmitting?: boolean;
  // Standalone mode (for SaleDetailPage, CustomersList)
  customerId?: string;
  saleId?: string;
}

export function LogCommunicationDialog({
  open,
  onOpenChange,
  log,
  onSubmit,
  isSubmitting,
  customerId,
  saleId,
}: LogCommunicationDialogProps) {
  // Standalone mode: uses own addLog mutation
  const standaloneHook = useCommunicationLogs(customerId ?? null);
  const isStandalone = !!customerId && !onSubmit;

  const [formChannel, setFormChannel] = useState<CommChannel>('phone');
  const [formDirection, setFormDirection] = useState<CommDirection>('outbound');
  const [formSubject, setFormSubject] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formDuration, setFormDuration] = useState('');
  const [formStartedAt, setFormStartedAt] = useState<Date | undefined>(undefined);

  // Reset form when dialog opens or log changes
  useEffect(() => {
    if (!open) return;
    if (log) {
      setFormChannel(log.channel);
      setFormDirection(log.direction);
      setFormSubject(log.subject || '');
      setFormBody(log.body_preview || '');
      setFormDuration(log.duration_seconds ? String(Math.round(log.duration_seconds / 60)) : '');
      setFormStartedAt(new Date(log.started_at));
    } else {
      setFormChannel('phone');
      setFormDirection('outbound');
      setFormSubject('');
      setFormBody('');
      setFormDuration('');
      setFormStartedAt(new Date());
    }
  }, [open, log?.id]);

  const handleSubmit = () => {
    const durationMin = formDuration ? Number.parseInt(formDuration, 10) : null;
    const data = {
      channel: formChannel,
      direction: formDirection,
      subject: formSubject.trim(),
      body_preview: formBody.trim(),
      duration_seconds: durationMin && !Number.isNaN(durationMin) ? durationMin * 60 : null,
      started_at: formStartedAt?.toISOString() || new Date().toISOString(),
    };

    if (isStandalone) {
      standaloneHook.addLog.mutate(
        {
          customer_id: customerId!,
          sale_id: saleId ?? null,
          ...data,
        },
        {
          onSuccess: () => onOpenChange(false),
        }
      );
    } else if (onSubmit) {
      onSubmit(data);
    }
  };

  const isPending = isSubmitting || standaloneHook.addLog.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">{log ? 'Editează Comunicare' : 'Log Comunicare'}</DialogTitle>
          <DialogDescription className="sr-only">Formular comunicare</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {/* Canal + Direcție */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-sm">Canal</Label>
              <Select value={formChannel} onValueChange={(v) => setFormChannel(v as CommChannel)}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHANNELS.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm">Direcție</Label>
              <Select
                value={formDirection}
                onValueChange={(v) => setFormDirection(v as CommDirection)}
              >
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIRECTIONS.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Subiect */}
          <div className="space-y-1.5">
            <Label className="text-sm">Subiect</Label>
            <Input
              value={formSubject}
              onChange={(e) => setFormSubject(e.target.value)}
              placeholder="Subiect comunicare (opțional)"
              maxLength={200}
              className="h-8 text-sm"
            />
          </div>

          {/* Detalii */}
          <div className="space-y-1.5">
            <Label className="text-sm">Detalii / Rezumat</Label>
            <Textarea
              value={formBody}
              onChange={(e) => setFormBody(e.target.value)}
              placeholder="Rezumatul conversației (opțional)"
              rows={3}
              maxLength={2000}
              className="text-sm"
            />
          </div>

          {/* Durată (doar telefon) */}
          {formChannel === 'phone' && (
            <div className="space-y-1.5">
              <Label className="text-sm">Durată (min)</Label>
              <Input
                type="number"
                min={0}
                max={999}
                value={formDuration}
                onChange={(e) => setFormDuration(e.target.value)}
                placeholder="ex: 5"
                className="h-8 text-sm"
              />
            </div>
          )}

          {/* Data interacțiunii */}
          <div className="space-y-1.5">
            <Label className="text-sm">Data interacțiunii</Label>
            <DateTimePicker
              value={formStartedAt}
              onChange={(d) => setFormStartedAt(d)}
              placeholder="Selectează data și ora"
              maxDate={new Date()}
              className="h-8 text-sm"
            />
          </div>
        </div>

        <DialogFooter className="pt-3 border-t">
          <Button variant="outline" className="h-8" onClick={() => onOpenChange(false)}>
            Anulează
          </Button>
          <Button className="h-8" onClick={handleSubmit} disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                Se salvează...
              </>
            ) : log ? (
              'Salvează'
            ) : (
              'Adaugă'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
