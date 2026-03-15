import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Activity, Car, CheckSquare, FileText, TrendingUp, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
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

const getActivityIcon = (entityType: string | null) => {
  switch (entityType) {
    case 'cars':
      return Car;
    case 'customers':
      return Users;
    case 'contracts':
      return FileText;
    case 'tasks':
      return CheckSquare;
    case 'sales_pipeline':
      return TrendingUp;
    default:
      return Activity;
  }
};

const translateDescription = (desc: string | null): string | null => {
  if (!desc) return desc;
  const translations: Record<string, string> = {
    'Updated customers': 'Client actualizat',
    'Created customers': 'Client creat',
    'Deleted customers': 'Client șters',
    'Updated cars': 'Mașină actualizată',
    'Created cars': 'Mașină adăugată',
    'Deleted cars': 'Mașină ștearsă',
    'Updated contracts': 'Contract actualizat',
    'Created contracts': 'Contract creat',
    'Updated tasks': 'Task actualizat',
    'Created tasks': 'Task creat',
  };
  return translations[desc] ?? desc;
};

const getActionBadge = (actionType: string) => {
  if (actionType.includes('created')) {
    return (
      <Badge
        variant="outline"
        className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
      >
        Creat
      </Badge>
    );
  }
  if (actionType.includes('updated')) {
    return (
      <Badge variant="outline" className="rounded-md">
        Modificat
      </Badge>
    );
  }
  if (actionType.includes('deleted')) {
    return (
      <Badge
        variant="outline"
        className="rounded-md bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
      >
        Șters
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="rounded-md">
      Acțiune
    </Badge>
  );
};

export const RecentActivity = () => {
  const navigate = useNavigate();
  const { dealershipId } = useAuth();

  const { data: activities, isLoading } = useQuery({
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

  if (!isLoading && (!activities || activities.length === 0)) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader className="shrink-0">
          <CardTitle className="text-base">Activitate Recentă</CardTitle>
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
        <CardTitle className="text-base">Activitate Recentă</CardTitle>
      </CardHeader>
      <CardContent className="p-0 flex-1 overflow-hidden">
        <div className="h-full overflow-y-auto px-6 pb-6 space-y-4">
          {(activities ?? []).map((activity) => {
            const Icon = getActivityIcon(activity.entity_type);
            return (
              <div key={activity.id} className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">
                      {activity.user_name || 'Utilizator'}
                    </span>
                    {getActionBadge(activity.action_type)}
                  </div>
                  <p className="text-sm text-muted-foreground truncate">
                    {translateDescription(activity.description) || activity.action_type}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {activity.created_at
                      ? formatDistanceToNow(new Date(activity.created_at), {
                          addSuffix: true,
                          locale: ro,
                        })
                      : ''}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="shrink-0 flex items-center justify-between border-t pt-3 mt-2 px-6">
          <button
            onClick={() => navigate('/reports')}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Rapoarte →
          </button>
        </div>
      </CardContent>
    </Card>
  );
};
