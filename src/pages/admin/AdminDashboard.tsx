import { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { format, isValid } from 'date-fns';
import { ro } from 'date-fns/locale';
import { useAuth } from '@/hooks/useAuth';
import { useAdminStats, useRecentDealers } from '@/hooks/useAdminData';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Building2,
  Puzzle,
  Settings,
  Shield,
  TrendingUp,
  Clock,
  ChevronRight,
} from 'lucide-react';

export default function AdminDashboard() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { data: stats, isLoading: statsLoading } = useAdminStats();
  const { data: recentDealers, isLoading: dealersLoading } = useRecentDealers();

  useEffect(() => {
    if (!authLoading && role !== 'saas_admin') {
      navigate('/login', { replace: true });
    }
  }, [role, authLoading, navigate]);

  if (authLoading) {
    return null;
  }

  if (role !== 'saas_admin') {
    return null;
  }

  if (statsLoading || dealersLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-md" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Panou Admin</h1>
        <p className="text-sm text-muted-foreground">Administrare CRM Dealership</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">Total Dealeri</p>
          <p className="text-lg font-bold">{stats?.totalDealerships ?? 0}</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">Dealeri Activi</p>
          <p className="text-lg font-bold">{stats?.activeDealerships ?? 0}</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">În Așteptare</p>
          <p className="text-lg font-bold">{stats?.pendingDealerships ?? 0}</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">Total Utilizatori</p>
          <p className="text-lg font-bold">{stats?.totalUsers ?? 0}</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">Total Mașini</p>
          <p className="text-lg font-bold">{stats?.totalCars ?? 0}</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">Features Active</p>
          <p className="text-lg font-bold">{stats?.totalFeatures ?? 0}</p>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="hover:bg-muted/50 transition-colors">
          <Link to="/admin/dealers">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="bg-blue-100 dark:bg-blue-950 p-2 rounded-md">
                    <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <CardTitle>Administrare Dealeri</CardTitle>
                    <CardDescription>Acordă acces, șterge dealeri</CardDescription>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex gap-4 text-sm">
                <span className="text-amber-600 dark:text-amber-400 font-medium">
                  {stats?.pendingDealerships ?? 0} în așteptare
                </span>
                <span className="text-green-600 dark:text-green-400 font-medium">
                  {stats?.activeDealerships ?? 0} activi
                </span>
              </div>
            </CardContent>
          </Link>
        </Card>

        <Card className="hover:bg-muted/50 transition-colors">
          <Link to="/admin/features">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="bg-amber-100 dark:bg-amber-950 p-2 rounded-md">
                    <Puzzle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div>
                    <CardTitle>Feature Flags</CardTitle>
                    <CardDescription>Gestionează features per dealership</CardDescription>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {stats?.totalFeatures ?? 0} features definite
              </p>
            </CardContent>
          </Link>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Dealeri Recenți
          </CardTitle>
          <CardDescription>Ultimii dealeri înregistrați</CardDescription>
        </CardHeader>
        <CardContent>
          {!recentDealers || recentDealers.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Niciun dealer înregistrat încă
            </p>
          ) : (
            <div className="space-y-3">
              {recentDealers.map((dealer) => (
                <div
                  key={dealer.id}
                  className="flex items-center justify-between p-3 bg-muted/50 rounded-md"
                >
                  <div className="flex items-center gap-3">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{dealer.company_name}</span>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {dealer.created_at && isValid(new Date(dealer.created_at))
                      ? format(new Date(dealer.created_at), 'dd MMM yyyy', { locale: ro })
                      : '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Future Sections Placeholder */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-dashed opacity-60">
          <CardContent className="pt-6 text-center">
            <TrendingUp className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
            <p className="text-sm text-muted-foreground">Rapoarte & Statistici</p>
            <p className="text-xs text-muted-foreground">În curând</p>
          </CardContent>
        </Card>

        <Card className="border-dashed opacity-60">
          <CardContent className="pt-6 text-center">
            <Settings className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
            <p className="text-sm text-muted-foreground">Setări Sistem</p>
            <p className="text-xs text-muted-foreground">În curând</p>
          </CardContent>
        </Card>

        <Card className="border-dashed opacity-60">
          <CardContent className="pt-6 text-center">
            <Shield className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
            <p className="text-sm text-muted-foreground">Audit Log</p>
            <p className="text-xs text-muted-foreground">În curând</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
