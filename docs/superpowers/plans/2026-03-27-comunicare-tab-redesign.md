# Comunicare Tab Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the Comunicare tab to match sibling tabs (Note/Sarcini), fix React bugs, add edit/duration/date fields, deduplicate dialog, and add optimistic updates.

**Architecture:** Three changes: (1) `useCommunicationLogs` hook gets `updateLog` mutation + optimistic updates on all 3 mutations, (2) `CustomerCommunicationTab.tsx` full rewrite removing Card wrapper, deduplicating dialog, adding edit/delete-confirm/hover-actions, (3) `CustomerDetailsPage.tsx` minor TabsContent className fix + sidebar spacing fix.

**Tech Stack:** React 18, TanStack Query, Supabase, shadcn/ui, TailwindCSS, date-fns

---

### Task 1: Add `updateLog` mutation + optimistic updates to hook

**Files:**
- Modify: `src/hooks/useCommunicationLogs.ts`

- [ ] **Step 1: Add `UpdateLogInput` interface after `AddLogInput`**

```ts
export interface UpdateLogInput {
  id: string;
  direction?: CommDirection;
  channel?: CommChannel;
  subject?: string | null;
  body_preview?: string | null;
  status?: CommStatus;
  started_at?: string;
  duration_seconds?: number | null;
}
```

- [ ] **Step 2: Change query ordering from `created_at` to `started_at`**

In the `queryFn`, change:
```ts
.order('created_at', { ascending: false })
```
to:
```ts
.order('started_at', { ascending: false })
```

- [ ] **Step 3: Add optimistic updates to `addLog` mutation**

Replace the entire `addLog` mutation with:

```ts
const addLog = useMutation({
  mutationFn: async (input: AddLogInput) => {
    if (!profile?.dealership_id || !profile?.id) throw new Error('Date invalide');
    const { data, error } = await supabase
      .from('communication_logs')
      .insert({
        dealership_id: profile.dealership_id,
        agent_id: profile.id,
        customer_id: input.customer_id,
        sale_id: input.sale_id ?? null,
        task_id: input.task_id ?? null,
        direction: input.direction,
        channel: input.channel,
        subject: input.subject || null,
        body_preview: input.body_preview || null,
        status: input.status || 'completed',
        started_at: input.started_at || new Date().toISOString(),
        duration_seconds: input.duration_seconds ?? null,
        is_manual: true,
      })
      .select('*, agent:profiles!communication_logs_agent_id_fkey(id, full_name, avatar_url)')
      .single();
    if (error) throw error;
    return data as CommunicationLog;
  },
  onMutate: async (input) => {
    await queryClient.cancelQueries({ queryKey });
    const previous = queryClient.getQueryData<CommunicationLog[]>(queryKey);
    const optimistic: CommunicationLog = {
      id: `temp-${Date.now()}`,
      dealership_id: profile?.dealership_id || '',
      customer_id: input.customer_id,
      sale_id: input.sale_id ?? null,
      task_id: input.task_id ?? null,
      agent_id: profile?.id || '',
      direction: input.direction,
      channel: input.channel,
      subject: input.subject || null,
      body_preview: input.body_preview || null,
      status: input.status || 'completed',
      started_at: input.started_at || new Date().toISOString(),
      duration_seconds: input.duration_seconds ?? null,
      is_manual: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      agent: profile ? { id: profile.id, full_name: profile.full_name || '', avatar_url: null } : null,
    };
    queryClient.setQueryData<CommunicationLog[]>(queryKey, (old = []) => [optimistic, ...old]);
    return { previous };
  },
  onError: (_err, _vars, context) => {
    if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    toast.error('Nu s-a putut înregistra comunicarea.');
  },
  onSuccess: async (newLog) => {
    toast.success('Comunicare înregistrată');
    if (profile?.dealership_id && profile?.id && customerId) {
      const channelLabel = CHANNEL_LABELS[newLog.channel] || newLog.channel;
      const dirLabel = DIRECTION_LABELS[newLog.direction] || newLog.direction;
      await logActivity({
        dealershipId: profile.dealership_id,
        userId: profile.id,
        userName: profile.full_name || 'Utilizator',
        actionType: 'communication_logged',
        entityType: 'communication',
        customerId,
        description: `Comunicare ${dirLabel.toLowerCase()} (${channelLabel})${newLog.subject ? `: ${newLog.subject}` : ''}`,
      });
      queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] });
    }
  },
  onSettled: () => {
    queryClient.invalidateQueries({ queryKey });
  },
});
```

- [ ] **Step 4: Add optimistic updates to `deleteLog` mutation**

Replace the entire `deleteLog` mutation with:

```ts
const deleteLog = useMutation({
  mutationFn: async (logId: string) => {
    const { data, error } = await supabase
      .from('communication_logs')
      .delete()
      .eq('id', logId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Înregistrarea nu a fost găsită');
    return logId;
  },
  onMutate: async (logId) => {
    await queryClient.cancelQueries({ queryKey });
    const previous = queryClient.getQueryData<CommunicationLog[]>(queryKey);
    queryClient.setQueryData<CommunicationLog[]>(queryKey, (old = []) =>
      old.filter((l) => l.id !== logId)
    );
    return { previous };
  },
  onError: (_err, _vars, context) => {
    if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    toast.error('Nu s-a putut șterge comunicarea.');
  },
  onSuccess: async () => {
    toast.success('Comunicare ștearsă');
    if (profile?.dealership_id && profile?.id && customerId) {
      await logActivity({
        dealershipId: profile.dealership_id,
        userId: profile.id,
        userName: profile.full_name || 'Utilizator',
        actionType: 'communication_deleted',
        entityType: 'communication',
        customerId,
        description: 'Comunicare ștearsă',
      });
      queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] });
    }
  },
  onSettled: () => {
    queryClient.invalidateQueries({ queryKey });
  },
});
```

- [ ] **Step 5: Add `updateLog` mutation with optimistic updates**

Add after `deleteLog`:

```ts
const updateLog = useMutation({
  mutationFn: async (input: UpdateLogInput) => {
    const { id, ...updates } = input;
    const { data, error } = await supabase
      .from('communication_logs')
      .update(updates)
      .eq('id', id)
      .select('*, agent:profiles!communication_logs_agent_id_fkey(id, full_name, avatar_url)')
      .single();
    if (error) throw error;
    return data as CommunicationLog;
  },
  onMutate: async (input) => {
    await queryClient.cancelQueries({ queryKey });
    const previous = queryClient.getQueryData<CommunicationLog[]>(queryKey);
    queryClient.setQueryData<CommunicationLog[]>(queryKey, (old = []) =>
      old.map((l) => (l.id === input.id ? { ...l, ...input, updated_at: new Date().toISOString() } : l))
    );
    return { previous };
  },
  onError: (_err, _vars, context) => {
    if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    toast.error('Nu s-a putut actualiza comunicarea.');
  },
  onSuccess: () => {
    toast.success('Comunicare actualizată');
  },
  onSettled: () => {
    queryClient.invalidateQueries({ queryKey });
  },
});
```

- [ ] **Step 6: Update return statement**

Change:
```ts
return { logs, isLoading, addLog, deleteLog };
```
to:
```ts
return { logs, isLoading, addLog, deleteLog, updateLog };
```

- [ ] **Step 7: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 8: Commit**

```bash
git add src/hooks/useCommunicationLogs.ts
git commit -m "feat: add updateLog mutation + optimistic updates to useCommunicationLogs"
```

---

### Task 2: Rewrite `CustomerCommunicationTab.tsx`

**Files:**
- Rewrite: `src/components/customers/CustomerCommunicationTab.tsx`

- [ ] **Step 1: Write the complete rewritten file**

The file has 3 exports: `CustomerCommunicationTab` (main tab), `LogCommunicationDialog` (reusable dialog for add+edit), and `CommunicationLogEntry` (log card).

```tsx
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
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/CustomerCommunicationTab.tsx
git commit -m "feat: rewrite Comunicare tab — remove Card, add edit/delete-confirm/duration/date, deduplicate dialog"
```

---

### Task 3: Fix `CustomerDetailsPage.tsx` — TabsContent padding + sidebar spacing

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 1: Fix Communication TabsContent className to match sibling tabs**

Change:
```tsx
className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
```
to:
```tsx
className="flex-1 min-h-0 data-[state=inactive]:hidden px-4 pb-4 mt-0"
```

This matches the Notes tab pattern exactly.

- [ ] **Step 2: Fix sidebar section spacing — add bottom padding to items container**

The last nav item in each section touches the `<hr>` separator on hover. The items container `<div className="overflow-hidden space-y-1 px-2">` needs bottom padding.

Change both instances (General section and Tranzacții section) of:
```tsx
<div className="overflow-hidden space-y-1 px-2">
```
to:
```tsx
<div className="overflow-hidden space-y-1 px-2 pb-1">
```

There are also potentially other sections (Activitate). Apply the same change to ALL `overflow-hidden space-y-1 px-2` containers in the sidebar nav.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 4: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "fix: communication tab padding + sidebar nav spacing before separator"
```

---

### Task 4: Verify in browser + final tsc check

**Files:** None (verification only)

- [ ] **Step 1: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 2: Verify in browser**

Open `http://localhost:8080`, navigate to a customer detail page, click on "Comunicare" tab:

1. No Card wrapper — tab content matches Notes/Sarcini layout
2. Filter pills are h-8 text-sm (32px, 14px)
3. "Log comunicare" button is h-8
4. Click "Log comunicare" → dialog opens with all fields (canal, direcție, subiect, detalii, status, data)
5. Select "Telefon" as canal → "Durată (min)" field appears
6. Select "Email" → duration field disappears
7. Submit a log → appears instantly (optimistic) at top of list
8. Hover over own log → edit (pencil) + delete (trash) icons appear
9. Click edit → dialog opens pre-filled with log data
10. Click delete → AlertDialog confirmation appears
11. Sidebar: last item in each section does NOT touch the separator on hover

- [ ] **Step 3: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: post-review adjustments for Comunicare tab"
```
