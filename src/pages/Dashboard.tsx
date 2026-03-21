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
import { PerformanceWidget } from '@/components/dashboard/PerformanceWidget';
import { UpcomingTestDrives } from '@/components/dashboard/UpcomingTestDrives';
import { useAuth } from '@/hooks/useAuth';

const Dashboard = () => {
  const { profile } = useAuth();
  const today = format(new Date(), 'EEEE, d MMMM yyyy', { locale: ro });

  return (
    <div className="space-y-6">
      {/* Welcome + Date */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold">
          Bine ai venit, {profile?.full_name?.split(' ')[0] || 'Utilizator'}!
        </h1>
        <p className="text-sm text-muted-foreground capitalize">{today}</p>
      </div>

      {/* Stats Cards */}
      <StatsCards />

      {/* Test Drives + Tasks + Alerts ITP/RCA + Performance */}
      <div className="grid gap-4 md:gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
        <UpcomingTestDrives />
        <RecentTasks />
        <AlertsItpRcaCard />
        <PerformanceWidget />
      </div>

      {/* Charts Row: Sales Trend + Stock Status + Top Brands */}
      <div className="grid gap-4 md:gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 [&>*]:h-[300px] md:[&>*]:h-[350px]">
        <SalesTrendChart />
        <StockStatusChart />
        <TopBrandsChart />
      </div>

      {/* Inventory Age + Recent Sales + Recent Activity */}
      <div className="grid gap-4 md:gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 [&>*]:h-[350px] md:[&>*]:h-[400px]">
        <InventoryAgeCard />
        <RecentSalesCard />
        <RecentActivity />
      </div>
    </div>
  );
};

export default Dashboard;
