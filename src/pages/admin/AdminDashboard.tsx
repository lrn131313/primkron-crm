import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminAlertsColumn } from '@/components/admin/AdminAlertsColumn';
import { AdminKPIStrip } from '@/components/admin/AdminKPIStrip';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminReportsPanel } from '@/components/admin/AdminReportsPanel';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { AdminSystemStatus } from '@/components/admin/AdminSystemStatus';
import { AdminSystemStatusCard } from '@/components/admin/AdminSystemStatusCard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAdminStats } from '@/hooks/useAdminData';

// Auth gating is handled by ProtectedRoute (allowedRoles=['saas_admin']) in App.tsx.

/* Unde te duce fiecare alarmă. Cele care încep cu „/" sunt ecrane de sine
   stătătoare; restul sunt filtre peste lista de dealeri. */
const ALERT_FILTER_MAP: Record<string, string> = {
  emailsBounced: 'email_status=bounced',
  trialExpiringSoon: 'status=trial',
  pendingApproval: 'status=pending',
  templatesPending: 'tab=documents',
  invoicesFailed: '/administrare/facturi-abonamente',
};

const VALID_TABS = ['reports', 'system'] as const;

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') ?? '';
  const [activeTab, setActiveTab] = useState(
    (VALID_TABS as readonly string[]).includes(initialTab) ? initialTab : 'reports'
  );
  const today = format(new Date(), 'EEEE, d MMMM yyyy', { locale: ro });

  const { data: stats, isLoading, isError, refetch } = useAdminStats();

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === 'reports') next.delete('tab');
        else next.set('tab', value);
        return next;
      },
      { replace: true }
    );
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Panou Admin" description={today} />

      {/* Operational snapshot — always visible above the tabs. */}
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
          <div id="admin-alerts-column">
            <AdminAlertsColumn
              counts={stats.alertCounts}
              onCardClick={(category) => {
                const tinta = ALERT_FILTER_MAP[category];
                navigate(tinta.startsWith('/') ? tinta : `/administrare/dealeri?${tinta}`);
              }}
              supportNewCount={stats.alertCounts.supportNewTickets}
              onSupportClick={() => navigate('/administrare/suport')}
            />
          </div>
        </>
      )}

      <AdminSystemStatusCard />

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="reports">Rapoarte</TabsTrigger>
          <TabsTrigger value="system">Sistem</TabsTrigger>
        </TabsList>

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
