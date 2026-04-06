import { ActivityFeed } from '@/components/detail-pages';
import { useCarActivityLog } from '@/hooks/useCarActivityLog';

export function CarActivityTab({ carId }: { carId: string }) {
  const { data: activityLog = [], isLoading, error } = useCarActivityLog(carId);

  return <ActivityFeed entries={activityLog} isLoading={isLoading} error={error} />;
}
