import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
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
import { supabase } from '@/integrations/supabase/client';

export interface RescheduleValues {
  date: string;
  route: string;
  duration: string;
}

export interface TestDriveRescheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultRoute?: string | null;
  isPending: boolean;
  onSubmit: (values: RescheduleValues) => Promise<void> | void;
  /** Car id used for overlap pre-check; required to call check_td_overlap. */
  carId?: string | null;
  /** Current test drive id to exclude from overlap check (otherwise self-overlap). */
  testDriveId?: string;
}

export function TestDriveRescheduleDialog({
  open,
  onOpenChange,
  defaultRoute,
  isPending,
  onSubmit,
  carId,
  testDriveId,
}: TestDriveRescheduleDialogProps) {
  const [date, setDate] = useState('');
  const [route, setRoute] = useState('');
  const [duration, setDuration] = useState('');
  const [checkingOverlap, setCheckingOverlap] = useState(false);

  // Reset on close — local state should not persist between sessions
  useEffect(() => {
    if (!open) {
      setDate('');
      setRoute('');
      setDuration('');
      setCheckingOverlap(false);
    }
  }, [open]);

  const submit = async () => {
    if (!date || isPending || checkingOverlap) return;

    // TD-X2: pre-check overlap on the same car (mirroring Add/Edit dialogs).
    // The reschedule_test_drive RPC has no built-in overlap guard; without
    // this check the user could reschedule into an active slot for the same
    // car and end up with two scheduled TDs at conflicting times.
    if (carId && duration) {
      setCheckingOverlap(true);
      try {
        const { data: hasOverlap, error } = await supabase.rpc('check_td_overlap', {
          p_car_id: carId,
          p_date: date,
          p_duration_minutes: parseInt(duration, 10),
          p_exclude_td_id: testDriveId ?? null,
        });
        if (error) throw error;
        if (hasOverlap) {
          toast.error('Există deja un test drive activ pe această mașină în intervalul selectat.');
          return;
        }
      } catch (err) {
        toast.error('Nu s-a putut verifica suprapunerea cu alte test drive-uri.');
        return;
      } finally {
        setCheckingOverlap(false);
      }
    }

    void onSubmit({ date, route, duration });
  };

  // Closing-time-aware max duration
  const CLOSING_MINUTES = 22 * 60;
  let maxDur = 120;
  if (date) {
    try {
      const start = new Date(date);
      if (!Number.isNaN(start.getTime())) {
        const startMin = start.getHours() * 60 + start.getMinutes();
        maxDur = Math.min(maxDur, Math.max(CLOSING_MINUTES - startMin, 0));
      }
    } catch {
      /* ignore */
    }
  }
  const durationOpts = Array.from({ length: Math.floor(maxDur / 5) }, (_, i) => (i + 1) * 5);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reprogramează Test Drive</DialogTitle>
          <DialogDescription>
            Se va anula acest test drive și se va crea unul nou cu același client și mașină.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Data și ora *</Label>
            <DateTimePicker
              value={date ? new Date(date) : undefined}
              onChange={(d) => setDate(d?.toISOString() || '')}
              placeholder="Selectează data și ora"
              minHour={6}
              maxHour={21}
              maxMinute={30}
              className="h-8 text-sm"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="reschedule-route">Rută</Label>
            <Input
              id="reschedule-route"
              placeholder={defaultRoute || 'ex: Centru → Periferie'}
              value={route}
              onChange={(e) => setRoute(e.target.value)}
              className="h-8 text-sm"
            />
          </div>
          <div className="space-y-2">
            <Label>Durată</Label>
            <Select value={duration} onValueChange={setDuration}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue placeholder="Selectează durata" />
              </SelectTrigger>
              <SelectContent>
                {durationOpts.length > 0 ? (
                  durationOpts.map((min) => (
                    <SelectItem key={min} value={String(min)}>
                      {min >= 60
                        ? `${Math.floor(min / 60)}h ${min % 60 ? `${min % 60}min` : ''}`
                        : `${min} min`}
                    </SelectItem>
                  ))
                ) : (
                  <SelectItem value="0" disabled>
                    {date && maxDur <= 0
                      ? 'Ora depășește programul (22:00)'
                      : 'Selectează mai întâi data'}
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-sm"
            onClick={() => onOpenChange(false)}
          >
            Anulează
          </Button>
          <Button
            size="sm"
            className="h-8 text-sm"
            onClick={submit}
            disabled={!date || isPending || checkingOverlap}
          >
            {(isPending || checkingOverlap) && (
              <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
            )}
            Reprogramează
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
