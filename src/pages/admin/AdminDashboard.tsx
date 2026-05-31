import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminActivityFeed } from '@/components/admin/AdminActivityFeed';
import { AdminAlertsColumn } from '@/components/admin/AdminAlertsColumn';
import { AdminKPIStrip } from '@/components/admin/AdminKPIStrip';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminReportsPanel } from '@/components/admin/AdminReportsPanel';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { AdminSystemStatus } from '@/components/admin/AdminSystemStatus';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAdminStats } from '@/hooks/useAdminData';

// Auth gating is handled by ProtectedRoute (allowedRoles=['saas_admin']) in App.tsx.

const ALERT_FILTER_MAP: Record<string, string> = {
  emailsBounced: 'email_status=bounced',
  trialExpiringSoon: 'status=trial',
  pendingApproval: 'status=pending',
  templatesPending: 'tab=documents',
};

const VALID_TABS = ['overview', 'reports', 'system'] as const;

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') ?? '';
  const [activeTab, setActiveTab] = useState(
    (VALID_TABS as readonly string[]).includes(initialTab) ? initialTab : 'overview'
  );
  const today = format(new Date(), 'EEEE, d MMMM yyyy', { locale: ro });

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === 'overview') next.delete('tab');
        else next.set('tab', value);
        return next;
      },
      { replace: true }
    );
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Panou Admin" description={today} />

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="overview">Prezentare</TabsTrigger>
          <TabsTrigger value="reports">Rapoarte</TabsTrigger>
          <TabsTrigger value="system">Sistem</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <OverviewTab navigate={navigate} />
        </TabsContent>

        <TabsContent value="reports" className="mt-4">
          <AdminReportsPanel />
        </TabsContent>

        <TabsContent value="system" className="mt-4">
          <AdminSystemStatus />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function OverviewTab({ navigate }: { navigate: ReturnType<typeof useNavigate> }) {
  const { data: stats, isLoading, isError, refetch } = useAdminStats();

  if (isLoading) return <AdminStateBlock variant="loading" />;
  if (isError || !stats) {
    return (
      <div role="alert">
        <AdminStateBlock
          variant="error"
          message="Nu s-au putut încărca statisticile."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <AdminKPIStrip
        stats={stats}
        onAlertsClick={() => {
          document.getElementById('admin-alerts-column')?.scrollIntoView({ behavior: 'smooth' });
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
    </div>
  );
}
