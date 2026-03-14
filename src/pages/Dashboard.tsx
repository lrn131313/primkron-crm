import { StatsCards } from '@/components/dashboard/StatsCards';
import { RecentActivity } from '@/components/dashboard/RecentActivity';
import { RecentTasks } from '@/components/dashboard/RecentTasks';
import { UpcomingTestDrives } from '@/components/dashboard/UpcomingTestDrives';
import { InventoryAgeCard } from '@/components/dashboard/InventoryAgeCard';
import { SalesTrendChart } from '@/components/dashboard/SalesTrendChart';
import { TopBrandsChart } from '@/components/dashboard/TopBrandsChart';
import { StockStatusChart } from '@/components/dashboard/StockStatusChart';
import { AlertsItpRcaCard } from '@/components/dashboard/AlertsItpRcaCard';
import { DashboardTasksWidget } from '@/components/tasks/DashboardTasksWidget';
import { RecentSalesCard } from '@/components/dashboard/RecentSalesCard';
import { useAuth } from '@/hooks/useAuth';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';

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

      {/* Test Drives + Tasks + Alerts ITP/RCA */}
      <div className="grid gap-4 md:gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 [&>*]:h-[350px] md:[&>*]:h-[400px]">
        <UpcomingTestDrives />
        <RecentTasks />
        <AlertsItpRcaCard />
      </div>

      {/* Charts Row: Sales Trend + Stock Status + Top Brands */}
      <div className="grid gap-4 md:gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 [&>*]:h-[300px] md:[&>*]:h-[350px]">
        <SalesTrendChart />
        <StockStatusChart />
        <TopBrandsChart />
      </div>

      {/* Tasks Widget */}
      <DashboardTasksWidget />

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
