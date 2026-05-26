import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Activity, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAllowedFeatures } from '@/hooks/useAllowedFeatures';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { FeatureKey } from '@/lib/featurePlans';

interface ActivityItem {
  id: string;
  action_type: string;
  entity_type: string | null;
  description: string | null;
  user_name: string | null;
  created_at: string | null;
}

// Slice 8 — plan tier gating for the recent-activity feed.
// Maps activity_log.entity_type → feature key. Entries whose module the
// dealership doesn't have in plan are filtered out client-side. (RLS
// already blocks reads on the source rows, but legacy activity_log
// entries can outlive their source after a downgrade, so we filter
// the breadcrumb feed too.)
const ENTITY_TO_FEATURE: Record<string, FeatureKey> = {
  sale: 'module.sales',
  sales: 'module.sales',
  task: 'module.tasks',
  tasks: 'module.tasks',
  test_drive: 'module.test_drive',
  test_drives: 'module.test_drive',
  contract: 'module.documents',
  contracts: 'module.documents',
  service_order: 'module.service',
  service_orders: 'module.service',
  invoice: 'module.invoices',
  invoices: 'module.invoices',
  team_message: 'module.messages',
  team_messages: 'module.messages',
};

export const RecentActivity = () => {
  const { dealershipId } = useAuth();
  const { allowed: allowedFeatures } = useAllowedFeatures();

  const {
    data: activities,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['recent-activity', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      // Fetch extra rows so the post-filter still produces ~5 items even
      // when several recent entries belong to gated modules.
      const { data, error } = await supabase
        .from('activity_log')
        .select('id, action_type, entity_type, description, user_name, created_at')
        .eq('dealership_id', dealershipId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as ActivityItem[];
    },
    enabled: !!dealershipId,
    placeholderData: keepPreviousData,
  });

  const filteredActivities = (activities ?? []).filter((a) => {
    if (!a.entity_type) return true;
    const feature = ENTITY_TO_FEATURE[a.entity_type];
    return !feature || allowedFeatures.has(feature);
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

  if (!isLoading && filteredActivities.length === 0) {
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
          {filteredActivities.slice(0, 5).map((activity) => (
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
