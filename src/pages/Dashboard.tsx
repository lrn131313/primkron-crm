import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertsItpRcaCard } from '@/components/dashboard/AlertsItpRcaCard';
import { InventoryAgeCard } from '@/components/dashboard/InventoryAgeCard';
import { RecentActivity } from '@/components/dashboard/RecentActivity';
import { RecentSalesCard } from '@/components/dashboard/RecentSalesCard';
import { RecentTasks } from '@/components/dashboard/RecentTasks';
import { SalesTrendChart } from '@/components/dashboard/SalesTrendChart';
import { StatsCards } from '@/components/dashboard/StatsCards';
import { StockStatusChart } from '@/components/dashboard/StockStatusChart';
import { TopBrandsChart } from '@/components/dashboard/TopBrandsChart';
import { UpcomingTestDrives } from '@/components/dashboard/UpcomingTestDrives';
import { FeatureLock } from '@/components/feature/FeatureLock';
import { useAuth } from '@/hooks/useAuth';

const Dashboard = () => {
  const { profile } = useAuth();
  const today = format(new Date(), 'EEEE, d MMMM yyyy', { locale: ro });

  return (
    <div className="space-y-5">
      {/* Welcome + Date */}
      <div>
        <h1 className="text-xl font-bold">
          Bine ai venit, {profile?.full_name?.split(' ')[0] || 'Utilizator'}!
        </h1>
        <p className="text-sm text-muted-foreground capitalize">{today}</p>
      </div>

      {/* Stats Cards */}
      <StatsCards />

      {/* — Detalii Operaționale — */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-1 h-5 rounded-full bg-green-500" />
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Detalii Operaționale
          </h2>
        </div>
        <div className="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 [&>*]:h-[350px] md:[&>*]:h-[400px]">
          <InventoryAgeCard />
          <FeatureLock feature="module.sales" variant="widget">
            <RecentSalesCard />
          </FeatureLock>
          <RecentActivity />
        </div>
      </div>

      {/* — Activitate Curentă — */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-1 h-5 rounded-full bg-orange-500" />
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Activitate Curentă
          </h2>
        </div>
        <div className="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          <FeatureLock feature="module.test_drive" variant="widget">
            <UpcomingTestDrives />
          </FeatureLock>
          <FeatureLock feature="module.tasks" variant="widget">
            <RecentTasks />
          </FeatureLock>
          <AlertsItpRcaCard />
        </div>
      </div>

      {/* — Statistici — */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-1 h-5 rounded-full bg-blue-500" />
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Statistici
          </h2>
        </div>
        <div className="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 [&>*]:h-[300px] md:[&>*]:h-[350px]">
          <FeatureLock feature="module.sales" variant="widget">
            <SalesTrendChart />
          </FeatureLock>
          <StockStatusChart />
          <TopBrandsChart />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
