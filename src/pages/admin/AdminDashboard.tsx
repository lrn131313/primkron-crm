import { format, isValid } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Building2,
  ChevronRight,
  Clock,
  Puzzle,
  Settings,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminStats, useRecentDealers } from '@/hooks/useAdminData';

// Auth gating is handled by ProtectedRoute (allowedRoles=['saas_admin']) in App.tsx.

export default function AdminDashboard() {
  const { data: stats, isLoading: statsLoading, isError: statsError } = useAdminStats();
  const {
    data: recentDealers,
    isLoading: dealersLoading,
    isError: dealersError,
  } = useRecentDealers();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-bold">Panou Admin</h1>
        <p className="text-sm text-muted-foreground">Administrare CRM Dealership</p>
      </div>

      {/* Stats Grid */}
      {statsError ? (
        <div className="rounded-md border bg-destructive/10 p-3 text-sm flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <span>Nu s-au putut încărca statisticile.</span>
        </div>
      ) : statsLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-md" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {(
            [
              { label: 'Total Dealeri', value: stats?.totalDealerships ?? 0 },
              { label: 'Dealeri Activi', value: stats?.activeDealerships ?? 0 },
              { label: 'În Așteptare', value: stats?.pendingDealerships ?? 0 },
              { label: 'Total Utilizatori', value: stats?.totalUsers ?? 0 },
              { label: 'Total Mașini', value: stats?.totalCars ?? 0 },
              { label: 'Features Active', value: stats?.totalFeatures ?? 0 },
            ] as const
          ).map((stat) => (
            <div key={stat.label} className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              <p className="text-lg font-bold">{stat.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/*
          Stretched-link pattern: only the <Link> on CardTitle is in the focus
          tree, but its ::after pseudo-element covers the whole card so the
          full surface stays clickable. Avoids wrapping multiple semantic
          blocks (header + content) in a single anchor.
        */}
        <Card className="relative hover:bg-muted/50 transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="bg-blue-100 dark:bg-blue-950 p-2 rounded-md">
                  <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <CardTitle>
                    <Link
                      to="/administrare/dealers"
                      className="after:absolute after:inset-0 focus:outline-none"
                    >
                      Administrare Dealeri
                    </Link>
                  </CardTitle>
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
        </Card>

        <Card className="relative hover:bg-muted/50 transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="bg-amber-100 dark:bg-amber-950 p-2 rounded-md">
                  <Puzzle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <CardTitle>
                    <Link
                      to="/administrare/features"
                      className="after:absolute after:inset-0 focus:outline-none"
                    >
                      Feature Flags
                    </Link>
                  </CardTitle>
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
          {dealersError ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <span>Nu s-au putut încărca dealerii recenți.</span>
            </div>
          ) : dealersLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-md" />
              ))}
            </div>
          ) : !recentDealers || recentDealers.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Niciun dealer înregistrat încă
            </p>
          ) : (
            <div className="space-y-3">
              {recentDealers.map((dealer) => {
                const createdAt = dealer.created_at ? new Date(dealer.created_at) : null;
                return (
                  <div
                    key={dealer.id}
                    className="flex items-center justify-between p-3 bg-muted/50 rounded-md"
                  >
                    <div className="flex items-center gap-3">
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{dealer.company_name}</span>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {createdAt && isValid(createdAt)
                        ? format(createdAt, 'dd MMM yyyy', { locale: ro })
                        : '—'}
                    </span>
                  </div>
                );
              })}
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
