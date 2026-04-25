import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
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
}

export function TestDriveRescheduleDialog({
  open,
  onOpenChange,
  defaultRoute,
  isPending,
  onSubmit,
}: TestDriveRescheduleDialogProps) {
  const [date, setDate] = useState('');
  const [route, setRoute] = useState('');
  const [duration, setDuration] = useState('');

  // Reset on close — local state should not persist between sessions
  useEffect(() => {
    if (!open) {
      setDate('');
      setRoute('');
      setDuration('');
    }
  }, [open]);

  const submit = () => {
    if (!date || isPending) return;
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
          <Button size="sm" className="h-8 text-sm" onClick={submit} disabled={!date || isPending}>
            {isPending && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
            Reprogramează
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
