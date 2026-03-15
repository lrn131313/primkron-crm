import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Globe,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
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
  useCommunicationLogs,
} from '@/hooks/useCommunicationLogs';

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

// --- Safe format ---

function safeFormatDate(dateStr: string | null | undefined, fmt: string): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return format(d, fmt, { locale: ro });
}

// --- Props ---

interface CustomerCommunicationTabProps {
  customerId: string;
  saleId?: string | null;
  /** When true, opens the add dialog immediately (used from SaleDetailPage quick actions) */
  autoOpen?: boolean;
  onAutoOpenHandled?: () => void;
}

// --- Component ---

export function CustomerCommunicationTab({
  customerId,
  saleId,
  autoOpen,
  onAutoOpenHandled,
}: CustomerCommunicationTabProps) {
  const { logs, isLoading, addLog, deleteLog } = useCommunicationLogs(customerId);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [channelFilter, setChannelFilter] = useState<CommChannel | 'all'>('all');

  // Form state
  const [formChannel, setFormChannel] = useState<CommChannel>('phone');
  const [formDirection, setFormDirection] = useState<CommDirection>('outbound');
  const [formSubject, setFormSubject] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formStatus, setFormStatus] = useState<CommStatus>('completed');

  // Handle autoOpen from SaleDetailPage quick actions
  const handleOpenDialog = () => {
    setFormChannel('phone');
    setFormDirection('outbound');
    setFormSubject('');
    setFormBody('');
    setFormStatus('completed');
    setIsDialogOpen(true);
  };

  // Auto-open effect
  if (autoOpen && !isDialogOpen) {
    handleOpenDialog();
    onAutoOpenHandled?.();
  }

  const handleSubmit = () => {
    const input: AddLogInput = {
      customer_id: customerId,
      sale_id: saleId ?? null,
      direction: formDirection,
      channel: formChannel,
      subject: formSubject.trim() || undefined,
      body_preview: formBody.trim() || undefined,
      status: formStatus,
    };
    addLog.mutate(input, {
      onSuccess: () => {
        setIsDialogOpen(false);
      },
    });
  };

  // Filtered logs
  const filteredLogs =
    channelFilter === 'all' ? logs : logs.filter((l) => l.channel === channelFilter);

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Phone className="h-4 w-4" />
              Comunicare
            </CardTitle>
            <Button size="sm" variant="outline" onClick={handleOpenDialog}>
              <Plus className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">Log comunicare</span>
            </Button>
          </div>
          {/* Channel filter */}
          <div className="flex flex-wrap gap-1 pt-2">
            <Button
              size="sm"
              variant={channelFilter === 'all' ? 'default' : 'outline'}
              className="h-7 text-xs px-2"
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
                  className="h-7 text-xs px-2"
                  onClick={() => setChannelFilter(value)}
                >
                  {label} ({count})
                </Button>
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 px-4 sm:px-6">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : filteredLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              {channelFilter === 'all'
                ? 'Nicio comunicare înregistrată.'
                : `Nicio comunicare de tip ${CHANNEL_LABELS[channelFilter]}.`}
            </p>
          ) : (
            <div className="space-y-2">
              {filteredLogs.map((log) => (
                <CommunicationLogEntry key={log.id} log={log} onDelete={deleteLog} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Communication Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log comunicare</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Canal</Label>
                <Select value={formChannel} onValueChange={(v) => setFormChannel(v as CommChannel)}>
                  <SelectTrigger>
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
              <div className="space-y-2">
                <Label>Direcție</Label>
                <Select
                  value={formDirection}
                  onValueChange={(v) => setFormDirection(v as CommDirection)}
                >
                  <SelectTrigger>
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
            <div className="space-y-2">
              <Label>Subiect</Label>
              <Input
                value={formSubject}
                onChange={(e) => setFormSubject(e.target.value)}
                placeholder="Subiect comunicare (opțional)"
              />
            </div>
            <div className="space-y-2">
              <Label>Detalii / Rezumat</Label>
              <Textarea
                value={formBody}
                onChange={(e) => setFormBody(e.target.value)}
                placeholder="Rezumatul conversației (opțional)"
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={formStatus} onValueChange={(v) => setFormStatus(v as CommStatus)}>
                <SelectTrigger>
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Anulează
            </Button>
            <Button onClick={handleSubmit} disabled={addLog.isPending}>
              {addLog.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  Se salvează...
                </>
              ) : (
                'Salvează'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// --- Log Entry sub-component ---

function CommunicationLogEntry({
  log,
  onDelete,
}: {
  log: CommunicationLog;
  onDelete: ReturnType<typeof useCommunicationLogs>['deleteLog'];
}) {
  const ChannelIcon = CHANNEL_ICONS[log.channel] || Globe;
  const DirectionIcon = log.direction === 'inbound' ? ArrowDownLeft : ArrowUpRight;
  const directionColor = log.direction === 'inbound' ? 'text-blue-500' : 'text-green-500';

  return (
    <div className="rounded-md border p-3 space-y-1.5">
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
              className={`text-[10px] px-1.5 py-0 ${STATUS_COLORS[log.status] || ''}`}
            >
              {STATUS_LABELS[log.status] || log.status}
            </Badge>
          </div>
          {log.subject && <p className="text-sm mt-0.5">{log.subject}</p>}
          {log.body_preview && (
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{log.body_preview}</p>
          )}
        </div>

        {/* Delete button */}
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
          onClick={() => onDelete.mutate(log.id)}
          disabled={onDelete.isPending}
          title="Șterge"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Footer: agent + time */}
      <Separator />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{log.agent?.full_name || 'Necunoscut'}</span>
        <span>{safeFormatDate(log.created_at, 'dd MMM yyyy, HH:mm')}</span>
      </div>
    </div>
  );
}

// --- Standalone dialog for SaleDetailPage quick action ---

export function LogCommunicationDialog({
  open,
  onOpenChange,
  customerId,
  saleId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  saleId?: string;
}) {
  const { addLog } = useCommunicationLogs(customerId);
  const [formChannel, setFormChannel] = useState<CommChannel>('phone');
  const [formDirection, setFormDirection] = useState<CommDirection>('outbound');
  const [formSubject, setFormSubject] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formStatus, setFormStatus] = useState<CommStatus>('completed');

  const resetForm = () => {
    setFormChannel('phone');
    setFormDirection('outbound');
    setFormSubject('');
    setFormBody('');
    setFormStatus('completed');
  };

  const handleSubmit = () => {
    const input: AddLogInput = {
      customer_id: customerId,
      sale_id: saleId ?? null,
      direction: formDirection,
      channel: formChannel,
      subject: formSubject.trim() || undefined,
      body_preview: formBody.trim() || undefined,
      status: formStatus,
    };
    addLog.mutate(input, {
      onSuccess: () => {
        resetForm();
        onOpenChange(false);
      },
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) resetForm();
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Log comunicare</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Canal</Label>
              <Select value={formChannel} onValueChange={(v) => setFormChannel(v as CommChannel)}>
                <SelectTrigger>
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
            <div className="space-y-2">
              <Label>Direcție</Label>
              <Select
                value={formDirection}
                onValueChange={(v) => setFormDirection(v as CommDirection)}
              >
                <SelectTrigger>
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
          <div className="space-y-2">
            <Label>Subiect</Label>
            <Input
              value={formSubject}
              onChange={(e) => setFormSubject(e.target.value)}
              placeholder="Subiect comunicare (opțional)"
            />
          </div>
          <div className="space-y-2">
            <Label>Detalii / Rezumat</Label>
            <Textarea
              value={formBody}
              onChange={(e) => setFormBody(e.target.value)}
              placeholder="Rezumatul conversației (opțional)"
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={formStatus} onValueChange={(v) => setFormStatus(v as CommStatus)}>
              <SelectTrigger>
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
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              resetForm();
              onOpenChange(false);
            }}
          >
            Anulează
          </Button>
          <Button onClick={handleSubmit} disabled={addLog.isPending}>
            {addLog.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                Se salvează...
              </>
            ) : (
              'Salvează'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
