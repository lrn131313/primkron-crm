import { addMinutes, format } from 'date-fns';
import { Clock } from 'lucide-react';
import { useEffect } from 'react';

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTestDriveFormInstance } from '@/features/test-drives/form/context/TestDriveFormContext';
import { getAgentLabel } from '@/features/test-drives/form/helpers';
import { useAuth } from '@/hooks/useAuth';
import { useTeamMembers } from '@/hooks/useTeamMembers';

const CLOSING_MINUTES = 22 * 60;
const MAX_DURATION = 120;

function computeMaxDuration(tdDate: string | undefined): number {
  if (!tdDate) return MAX_DURATION;
  try {
    const start = new Date(tdDate);
    if (Number.isNaN(start.getTime())) return MAX_DURATION;
    const startMinutes = start.getHours() * 60 + start.getMinutes();
    const remaining = CLOSING_MINUTES - startMinutes;
    return Math.min(MAX_DURATION, Math.max(remaining, 0));
  } catch {
    return MAX_DURATION;
  }
}

/**
 * Durată + Agent (2-col grid) plus computed end-time readout. Clamps
 * duration when the user picks a later slot so the picker can never
 * offer a value that runs past 22:00.
 */
export function ScheduleSection() {
  const { form } = useTestDriveFormInstance();
  const { members: teamMembers } = useTeamMembers();
  const { role } = useAuth();
  const isAgent = role === 'agent';

  const watchedDate = form.watch('test_drive_date');
  const watchedDuration = form.watch('test_drive_duration');

  // Clamp duration when max changes (e.g. user shifts start later).
  useEffect(() => {
    if (!watchedDate || !watchedDuration) return;
    const maxDur = computeMaxDuration(watchedDate);
    if (watchedDuration > maxDur) {
      form.setValue('test_drive_duration', maxDur > 0 ? maxDur : 0);
    }
  }, [watchedDate, watchedDuration, form]);

  const maxDuration = computeMaxDuration(watchedDate);
  const durationOptions = Array.from(
    { length: Math.floor(maxDuration / 5) },
    (_, i) => (i + 1) * 5
  );

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="test_drive_duration"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="text-sm">Durată</FormLabel>
              <Select
                onValueChange={(val) => field.onChange(Number(val))}
                value={field.value ? String(field.value) : ''}
              >
                <FormControl>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Selectează durata" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className="max-h-[200px]">
                  {durationOptions.length > 0 ? (
                    durationOptions.map((min) => (
                      <SelectItem key={min} value={String(min)}>
                        {min >= 60
                          ? `${Math.floor(min / 60)}h ${min % 60 ? `${min % 60}min` : ''}`
                          : `${min} min`}
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value="0" disabled>
                      {watchedDate && maxDuration <= 0
                        ? 'Ora depășește programul (22:00)'
                        : 'Selectează mai întâi ora'}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
              {watchedDate && maxDuration < MAX_DURATION && maxDuration > 0 && (
                <p className="text-xs text-muted-foreground">
                  Durată maximă: {maxDuration} min (programul se închide la 22:00)
                </p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="assigned_agent_id"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="text-sm">Agent</FormLabel>
              <Select onValueChange={field.onChange} value={field.value} disabled={isAgent}>
                <FormControl>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Selectează agentul" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {teamMembers.map((agent) => (
                    <SelectItem key={agent.id} value={agent.id}>
                      {getAgentLabel(agent)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <EndTimeDisplay />
    </>
  );
}

/**
 * Read-only helper row that shows the computed end time (start + duration)
 * so the user can sanity-check before saving. Hidden until both fields
 * are filled.
 */
function EndTimeDisplay() {
  const { form } = useTestDriveFormInstance();
  const tdDate = form.watch('test_drive_date');
  const tdDuration = form.watch('test_drive_duration');
  if (!tdDate || !tdDuration) return null;
  try {
    const startDate = new Date(tdDate);
    if (Number.isNaN(startDate.getTime())) return null;
    const endDate = addMinutes(startDate, tdDuration);
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground rounded-md border bg-muted/30 h-8 px-3">
        <Clock className="h-4 w-4" />
        <span>
          Ora estimată de sfârșit:{' '}
          <span className="font-medium text-foreground">{format(endDate, 'HH:mm')}</span>
        </span>
      </div>
    );
  } catch {
    return null;
  }
}
