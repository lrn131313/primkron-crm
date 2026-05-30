import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AdminActivityFeed } from '@/components/admin/AdminActivityFeed';
import { AdminAlertsColumn } from '@/components/admin/AdminAlertsColumn';
import { AdminKPIStrip } from '@/components/admin/AdminKPIStrip';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { Button } from '@/components/ui/button';
import { useAdminStats } from '@/hooks/useAdminData';

// Auth gating is handled by ProtectedRoute (allowedRoles=['saas_admin']) in App.tsx.

const ALERT_FILTER_MAP: Record<string, string> = {
  emailsBounced: 'email_status=bounced',
  trialExpiringSoon: 'status=trial',
  pendingApproval: 'status=pending',
  templatesPending: 'tab=documents',
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { data: stats, isLoading, isError, refetch } = useAdminStats();
  const today = format(new Date(), 'EEEE, d MMMM yyyy', { locale: ro });

  return (
    <div className="space-y-5 max-w-7xl">
      <AdminPageHeader
        title="Panou Admin"
        description={today}
        action={
          <Button size="sm" onClick={() => navigate('/administrare/dealeri?action=invite')}>
            <Plus aria-hidden="true" className="h-4 w-4 mr-1.5" />
            Invită dealer
          </Button>
        }
      />

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : isError || !stats ? (
        <div role="alert">
          <AdminStateBlock
            variant="error"
            message="Nu s-au putut încărca statisticile."
            onRetry={() => refetch()}
          />
        </div>
      ) : (
        <>
          <AdminKPIStrip
            stats={stats}
            onAlertsClick={() => {
              document
                .getElementById('admin-alerts-column')
                ?.scrollIntoView({ behavior: 'smooth' });
            }}
          />
          <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-3">
            <AdminActivityFeed />
            <div id="admin-alerts-column">
              <AdminAlertsColumn
                counts={stats.alertCounts}
                onCardClick={(category) => {
                  navigate(`/administrare/dealeri?${ALERT_FILTER_MAP[category]}`);
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
