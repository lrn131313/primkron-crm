import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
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
import { Textarea } from '@/components/ui/textarea';
import {
  CHANNELS,
  type CommChannel,
  type CommDirection,
  type CommunicationLog,
  DIRECTIONS,
  useCommunicationLogs,
} from '@/hooks/useCommunicationLogs';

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
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const isDirty = log
    ? formChannel !== log.channel ||
      formDirection !== log.direction ||
      formSubject !== (log.subject || '') ||
      formBody !== (log.body_preview || '') ||
      formDuration !==
        (log.duration_seconds != null ? String(Math.round(log.duration_seconds / 60)) : '')
    : formSubject.trim() !== '' || formBody.trim() !== '' || formDuration !== '';

  const handleClose = () => {
    if (isDirty) {
      setShowCloseConfirm(true);
    } else {
      onOpenChange(false);
    }
  };

  const confirmClose = () => {
    setShowCloseConfirm(false);
    onOpenChange(false);
  };

  // Reset form when dialog opens or log changes
  useEffect(() => {
    if (!open) return;
    if (log) {
      setFormChannel(log.channel);
      setFormDirection(log.direction);
      setFormSubject(log.subject || '');
      setFormBody(log.body_preview || '');
      setFormDuration(
        log.duration_seconds != null ? String(Math.round(log.duration_seconds / 60)) : ''
      );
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
    if (!formSubject.trim()) {
      toast.error('Subiectul este obligatoriu.');
      return;
    }
    const durationMin = formDuration ? Number.parseInt(formDuration, 10) : null;
    if (durationMin !== null && (durationMin < 0 || durationMin > 999)) {
      toast.error('Durata trebuie să fie între 0 și 999 minute.');
      return;
    }
    const data = {
      channel: formChannel,
      direction: formDirection,
      subject: formSubject.trim(),
      body_preview: formBody.trim(),
      duration_seconds:
        durationMin != null && !Number.isNaN(durationMin) ? durationMin * 60 : null,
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
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) handleClose();
          else onOpenChange(v);
        }}
      >
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">
              {log ? 'Editează Comunicare' : 'Log Comunicare'}
            </DialogTitle>
            <DialogDescription>
              {log ? 'Modifică detaliile comunicării.' : 'Înregistrează o nouă comunicare.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {/* Subiect (obligatoriu) */}
            <div className="space-y-1.5">
              <Label className="text-sm">
                Subiect <span className="text-destructive">*</span>
              </Label>
              <Input
                value={formSubject}
                onChange={(e) => setFormSubject(e.target.value)}
                placeholder="Subiect comunicare"
                maxLength={200}
                className="h-8 text-sm"
                required
              />
            </div>

            {/* Detalii */}
            <div className="space-y-1.5">
              <Label className="text-sm">Detalii / Rezumat</Label>
              <Textarea
                value={formBody}
                onChange={(e) => setFormBody(e.target.value)}
                placeholder="Rezumatul conversației (opțional)"
                rows={2}
                maxLength={2000}
                className="text-sm resize-none min-h-[56px]"
              />
            </div>

            {/* Canal + Direcție */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

          <DialogFooter className="pt-1">
            <Button variant="outline" className="h-8" onClick={handleClose}>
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

      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
            <AlertDialogDescription>
              Datele introduse nu au fost salvate și vor fi pierdute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmClose}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Închide fără salvare
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
