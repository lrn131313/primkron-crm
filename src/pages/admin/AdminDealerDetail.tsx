import { format, isValid } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ArrowLeft, Car, Info, Mail, Phone, Settings2, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAdminDealerDetail } from '@/hooks/useAdminData';
import { useAuth } from '@/hooks/useAuth';

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (!isValid(d)) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);

const carStatusBadge = (status: string) => {
  const map: Record<string, { label: string; colors: string }> = {
    available: {
      label: 'Disponibil',
      colors:
        'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
    },
    reserved: {
      label: 'Rezervat',
      colors:
        'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
    },
    sold: {
      label: 'Vândut',
      colors:
        'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
    },
  };
  const info = map[status] || { label: status, colors: '' };
  return (
    <Badge variant="outline" className={`rounded-md ${info.colors}`}>
      {info.label}
    </Badge>
  );
};

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right max-w-[60%]">{value || EMPTY}</span>
    </div>
  );
}

const TABS = [
  { value: 'info', label: 'Info', icon: Info },
  { value: 'users', label: 'Utilizatori', icon: Users },
  { value: 'cars', label: 'Mașini', icon: Car },
  { value: 'features', label: 'Features', icon: Settings2 },
] as const;

export default function AdminDealerDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, isLoading: authLoading } = useAuth();
  const { data, isLoading, error } = useAdminDealerDetail(id || null);
  const [activeTab, setActiveTab] = useState('info');

  // Guard: wait for auth, then check role
  if (authLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (profile?.role !== 'saas_admin') {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-sm text-muted-foreground">Acces restricționat.</p>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-sm text-destructive">Eroare la încărcarea datelor dealerului.</p>
      </div>
    );
  }

  // Loading
  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const { dealer, profiles, cars, onboarding, features, totals } = data;
  const hasAccess = !!onboarding?.step_payment_method;
  const isComplete = !!onboarding?.is_complete;
  const soldCount = cars.filter((c) => c.status === 'sold').length;

  return (
    <div className="flex flex-col gap-6 lg:h-[calc(100vh-100px)]">
      {/* Back button */}
      <Button
        variant="ghost"
        size="sm"
        className="gap-2 shrink-0 self-start"
        onClick={() => navigate('/administrare/dealers')}
      >
        <ArrowLeft className="h-4 w-4" />
        Înapoi la dealeri
      </Button>

      {/* Header Card */}
      <Card className="shrink-0 shadow-sm transition-colors">
        <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold leading-none tracking-tight">
                  {dealer.company_name}
                </h1>
                {hasAccess ? (
                  <Badge
                    variant="outline"
                    className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
                  >
                    Activ
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="rounded-md bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800"
                  >
                    În așteptare
                  </Badge>
                )}
                {isComplete ? (
                  <Badge
                    variant="outline"
                    className="rounded-md bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800"
                  >
                    Onboarding complet
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="rounded-md bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800"
                  >
                    Onboarding:{' '}
                    {[
                      onboarding?.step_company_info && 'Companie',
                      onboarding?.step_team && 'Echipă',
                      onboarding?.step_payment_method && 'Plată',
                    ]
                      .filter(Boolean)
                      .join(', ') || 'neînceput'}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                {dealer.email && (
                  <span className="flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5" />
                    {dealer.email}
                  </span>
                )}
                {dealer.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5" />
                    {dealer.phone}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6">
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div className="text-lg font-bold leading-none">{totals.users}</div>
              <div className="text-xs text-muted-foreground mt-1">Utilizatori</div>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div className="text-lg font-bold leading-none">{totals.cars}</div>
              <div className="text-xs text-muted-foreground mt-1">Mașini</div>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div className="text-lg font-bold leading-none">{soldCount}</div>
              <div className="text-xs text-muted-foreground mt-1">Vândute</div>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div className="text-lg font-bold leading-none">{totals.contracts}</div>
              <div className="text-xs text-muted-foreground mt-1">Contracte</div>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div className="text-lg font-bold leading-none">
                {formatCurrency(totals.revenue ?? 0)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">Venit</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 min-h-0 flex flex-col">
        {/* Desktop tabs */}
        <TabsList className="w-full justify-start overflow-x-auto shrink-0 gap-1 hidden sm:flex">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="gap-1.5 px-3">
              <Icon className="h-4 w-4" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* Mobile tabs */}
        <div className="sm:hidden">
          <Select value={activeTab} onValueChange={setActiveTab}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TABS.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Info Tab */}
        <TabsContent
          value="info"
          className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
        >
          <Card className="shadow-sm transition-colors">
            <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
              <InfoRow label="Nume companie" value={dealer.company_name} />
              <InfoRow label="CUI" value={dealer.cui} />
              <InfoRow label="Nr. Reg. Comerț" value={dealer.reg_number} />
              <InfoRow label="Email" value={dealer.email} />
              <InfoRow label="Telefon" value={dealer.phone} />
              <InfoRow
                label="Adresă"
                value={
                  [dealer.address, dealer.city, dealer.county].filter(Boolean).join(', ') || EMPTY
                }
              />
              <InfoRow
                label="Data înregistrării"
                value={safeFormat(dealer.created_at, 'dd MMM yyyy')}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Utilizatori Tab */}
        <TabsContent
          value="users"
          className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
        >
          <Card className="shadow-sm transition-colors">
            <CardContent className="p-0">
              <Table className="table-fixed w-full">
                <TableHeader className="sticky top-0 z-10 bg-muted/40">
                  <TableRow>
                    <TableHead className="text-[12.5px]">Nume</TableHead>
                    <TableHead className="text-[12.5px]">Email</TableHead>
                    <TableHead className="text-[12.5px]">Rol</TableHead>
                    <TableHead className="text-[12.5px] text-right">Data înregistrării</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profiles.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-center text-sm text-muted-foreground py-8"
                      >
                        Niciun utilizator
                      </TableCell>
                    </TableRow>
                  ) : (
                    profiles.map((p) => (
                      <TableRow key={p.id} className="hover:bg-muted/50">
                        <TableCell className="text-sm font-medium">
                          {p.full_name || EMPTY}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{p.email}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="rounded-md">
                            {p.role === 'saas_admin'
                              ? 'Admin'
                              : p.role === 'owner'
                                ? 'Owner'
                                : p.role === 'agent'
                                  ? 'Agent'
                                  : p.role}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground text-right">
                          {safeFormat(p.created_at, 'dd MMM yyyy')}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Mașini Tab */}
        <TabsContent
          value="cars"
          className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
        >
          <Card className="shadow-sm transition-colors">
            <CardContent className="p-0">
              <Table className="table-fixed w-full">
                <TableHeader className="sticky top-0 z-10 bg-muted/40">
                  <TableRow>
                    <TableHead className="text-[12.5px]">Mașină</TableHead>
                    <TableHead className="text-[12.5px]">An</TableHead>
                    <TableHead className="text-[12.5px]">Status</TableHead>
                    <TableHead className="text-[12.5px] text-right">Preț</TableHead>
                    <TableHead className="text-[12.5px] text-right">Data adăugării</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cars.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="text-center text-sm text-muted-foreground py-8"
                      >
                        Nicio mașină
                      </TableCell>
                    </TableRow>
                  ) : (
                    cars.map((c) => (
                      <TableRow key={c.id} className="hover:bg-muted/50">
                        <TableCell className="text-sm font-medium">
                          {c.make} {c.model}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {c.year || EMPTY}
                        </TableCell>
                        <TableCell>{carStatusBadge(c.status || 'unknown')}</TableCell>
                        <TableCell className="text-sm text-right">
                          {c.sale_price ? formatCurrency(c.sale_price) : EMPTY}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground text-right">
                          {safeFormat(c.created_at, 'dd MMM yyyy')}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Features Tab */}
        <TabsContent
          value="features"
          className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
        >
          <Card className="shadow-sm transition-colors">
            <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
              {features.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Niciun feature activat
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {features.map((f) => (
                    <Badge
                      key={f.feature_code}
                      variant="outline"
                      className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
                    >
                      {f.feature_code}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
