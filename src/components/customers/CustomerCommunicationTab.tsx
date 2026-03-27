import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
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
import { Badge } from '@/components/ui/badge';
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
  type CommStatus,
  type CommunicationLog,
  DIRECTION_LABELS,
  DIRECTIONS,
  STATUS_LABELS,
  STATUSES,
  type UpdateLogInput,
  useCommunicationLogs,
} from '@/hooks/useCommunicationLogs';
import { useAuth } from '@/hooks/useAuth';
import { safeFormatDate } from '@/lib/utils';

// --- Channel icon map ---

const CHANNEL_ICONS: Record<CommChannel, typeof Phone> = {
  phone: Phone,
  sms: Smartphone,
  email: Mail,
  whatsapp: MessageSquare,
  in_person: Users,
  other: Globe,
};

// --- Status color map ---

const STATUS_COLORS: Record<CommStatus, string> = {
  completed:
    'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  scheduled:
    'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  failed:
    'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  no_answer:
    'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
  busy: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800',
  cancelled:
    'bg-gray-100 text-gray-500 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800',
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
    status: CommStatus;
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
          status: data.status,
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
        status: data.status,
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
      <div className="space-y-4">
        {/* Header: title + add button */}
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Phone className="h-4 w-4" />
            Comunicare ({logs.length})
          </h3>
          <Button variant="outline" className="h-8 text-sm px-3" onClick={handleAdd}>
            <Plus className="h-4 w-4 sm:mr-1" />
            <span className="hidden sm:inline">Log comunicare</span>
          </Button>
        </div>

        {/* Channel filter pills */}
        <div className="flex flex-wrap gap-1">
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

        <Separator />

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
      <AlertDialog
        open={!!deletingLogId}
        onOpenChange={(open) => !open && setDeletingLogId(null)}
      >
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
    </>
  );
}

// --- Log Entry Card ---

function CommunicationLogEntry({
  log,
  isOwner,
  onEdit,
  onDelete,
}: {
  log: CommunicationLog;
  isOwner: boolean;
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
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium">
              {CHANNEL_LABELS[log.channel]} &middot; {DIRECTION_LABELS[log.direction]}
            </span>
            <Badge
              variant="outline"
              className={`text-xs px-1.5 py-0 ${STATUS_COLORS[log.status] || ''}`}
            >
              {STATUS_LABELS[log.status] || log.status}
            </Badge>
          </div>
          {log.subject && <p className="text-sm font-medium mt-0.5">{log.subject}</p>}
          {log.body_preview && (
            <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{log.body_preview}</p>
          )}
        </div>

        {/* Hover actions */}
        {isOwner && (
          <div className="flex gap-0.5 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onDelete}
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
    status: CommStatus;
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
  const [formStatus, setFormStatus] = useState<CommStatus>('completed');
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
      setFormStatus(log.status);
      setFormDuration(log.duration_seconds ? String(Math.round(log.duration_seconds / 60)) : '');
      setFormStartedAt(new Date(log.started_at));
    } else {
      setFormChannel('phone');
      setFormDirection('outbound');
      setFormSubject('');
      setFormBody('');
      setFormStatus('completed');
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
      status: formStatus,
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
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{log ? 'Editează Comunicare' : 'Log Comunicare'}</DialogTitle>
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

          {/* Status + Durată (conditional) */}
          <div className={`grid gap-3 ${formChannel === 'phone' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div className="space-y-1.5">
              <Label className="text-sm">Status</Label>
              <Select value={formStatus} onValueChange={(v) => setFormStatus(v as CommStatus)}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
          </div>

          {/* Data interacțiunii */}
          <div className="space-y-1.5">
            <Label className="text-sm">Data interacțiunii</Label>
            <DateTimePicker
              value={formStartedAt}
              onChange={(d) => setFormStartedAt(d)}
              placeholder="Selectează data și ora"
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
