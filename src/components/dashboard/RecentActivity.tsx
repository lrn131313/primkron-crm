import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Activity, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface ActivityItem {
  id: string;
  action_type: string;
  entity_type: string | null;
  description: string | null;
  user_name: string | null;
  created_at: string | null;
}

export const RecentActivity = () => {
  const { dealershipId } = useAuth();

  const {
    data: activities,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['recent-activity', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('activity_log')
        .select('id, action_type, entity_type, description, user_name, created_at')
        .eq('dealership_id', dealershipId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      return data as ActivityItem[];
    },
    enabled: !!dealershipId,
    placeholderData: keepPreviousData,
  });

  if (isError) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader className="shrink-0">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Activity className="h-4 w-4 text-[#FF4500]" />
            Activitate Recentă
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex items-center gap-2 text-sm text-muted-foreground">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <span>Nu s-a putut încărca activitatea recentă.</span>
        </CardContent>
      </Card>
    );
  }

  if (!isLoading && (!activities || activities.length === 0)) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader className="shrink-0">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Activity className="h-4 w-4 text-[#FF4500]" />
            Activitate Recentă
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
          <Activity className="h-10 w-10 mb-3" />
          <p className="text-sm">Nu există activitate înregistrată încă.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="shrink-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Activity className="h-4 w-4 text-[#FF4500]" />
          Activitate Recentă
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col">
        <div className="space-y-2">
          {(activities ?? []).slice(0, 5).map((activity) => (
            <div key={activity.id} className="rounded-md p-2.5 bg-muted/50">
              <p className="text-[13px] font-medium truncate">
                {activity.description || activity.action_type}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {activity.user_name || 'Utilizator'}
                {' · '}
                {activity.created_at
                  ? formatDistanceToNow(new Date(activity.created_at), {
                      addSuffix: true,
                      locale: ro,
                    })
                  : ''}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};
