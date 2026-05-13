import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { LIMIT_CAP, warnIfCapped } from '@/lib/reportUtils';

interface TDRow {
  id: string;
  status: string;
  test_drive_interested: boolean | null;
  car_id: string | null;
}

const monthStartIso = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
};

export const TestDriveEngineSection = () => {
  const { profile, dealershipId } = useAuth();
  const me = profile?.id;
  const enabled = Boolean(me && dealershipId);

  const tdQ = useQuery({
    enabled,
    staleTime: 5 * 60_000,
    queryKey: ['home-td-engine', me, dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('test_drives')
        .select('id, status, test_drive_interested, car_id')
        .eq('dealership_id', dealershipId!)
        .eq('assigned_agent_id', me!)
        .gte('test_drive_date', monthStartIso())
        .limit(LIMIT_CAP);
      if (error) throw error;
      warnIfCapped('test_drives (home td engine)', data);
      return (data ?? []) as TDRow[];
    },
  });

  const stages = useMemo(() => {
    const rows = tdQ.data ?? [];
    const booked = rows.length;
    const confirmed = rows.filter((r) => r.status !== 'cancelled').length;
    const completed = rows.filter((r) => r.status === 'completed').length;
    const interested = rows.filter((r) => r.test_drive_interested === true).length;
    return [
      { label: 'Programate', count: booked, color: 'bg-blue-500' },
      { label: 'Confirmate', count: confirmed, color: 'bg-cyan-500' },
      { label: 'Făcute', count: completed, color: 'bg-violet-500' },
      { label: 'Interesat', count: interested, color: 'bg-emerald-500' },
    ];
  }, [tdQ.data]);

  const max = Math.max(...stages.map((s) => s.count), 1);

  return (
    <section className="mb-8">
      <h2 className="text-sm font-semibold mb-3">Motor test drive (luna asta)</h2>
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-4 gap-4">
            {stages.map((s) => (
              <div key={s.label} className="flex flex-col items-center">
                <p className="text-2xl font-bold tabular-nums mb-1">{s.count}</p>
                <p className="text-xs text-muted-foreground mb-2">{s.label}</p>
                <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full ${s.color}`}
                    style={{ width: `${(s.count / max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </section>
  );
};
