import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Activity as ActivityIcon,
  ArrowLeft,
  Building2,
  CreditCard,
  FileText,
  Mail,
  MapPin,
  Phone,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAdminDealerDetail } from '@/hooks/useAdminDealerDetail';

const EMPTY = '—';

const PLAN_LABEL: Record<string, string> = {
  basic: 'Silver',
  premium: 'Gold',
  enterprise: 'Platinum',
};

const formatDate = (iso: string | null | undefined, fmt = 'dd MMM yyyy'): string => {
  if (!iso) return EMPTY;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

export default function AdminDealerDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, isError, refetch } = useAdminDealerDetail(id);

  if (isLoading) return <AdminStateBlock variant="loading" />;
  if (isError || !data) {
    return (
      <AdminStateBlock
        variant="error"
        message="Nu s-a putut încărca dealerul."
        onRetry={() => refetch()}
      />
    );
  }

  const { dealership: d, owner_profile, subscription, counts, recent_activity } = data;

  const addressDisplay =
    [d.address, d.city, d.county, d.country].filter(Boolean).join(', ') || EMPTY;
  const ibanDisplay = d.iban ? `${d.iban} (${d.bank_name ?? EMPTY})` : EMPTY;

  return (
    <div className="space-y-5">
      {/* Sticky header */}
      <header className="sticky top-0 z-10 -mx-4 px-4 py-3 bg-background border-b">
        <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
          <Link to="/administrare/dealeri">
            <ArrowLeft className="h-4 w-4 mr-1.5" aria-hidden="true" />
            Înapoi la dealeri
          </Link>
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-blue-100 dark:bg-blue-950 p-2 rounded-md">
              <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold">{d.company_name}</h1>
              <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                <span className="font-mono">{d.cui || EMPTY}</span>
                {subscription?.plan_code && (
                  <Badge variant="outline">
                    {PLAN_LABEL[subscription.plan_code] ?? subscription.plan_code}
                  </Badge>
                )}
                <Badge variant={d.is_active ? 'default' : 'outline'}>
                  {d.is_active ? 'Activ' : 'În așteptare'}
                </Badge>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">
        {/* Main tabs */}
        <Tabs defaultValue="info" className="space-y-4">
          <TabsList>
            <TabsTrigger value="info">Info</TabsTrigger>
            <TabsTrigger value="billing">Billing</TabsTrigger>
            <TabsTrigger value="activity">Activitate</TabsTrigger>
            <TabsTrigger value="users">Utilizatori</TabsTrigger>
            <TabsTrigger value="documents">Documente</TabsTrigger>
          </TabsList>

          <TabsContent value="info">
            <Card>
              <CardContent className="space-y-3 pt-5">
                <InfoRow
                  icon={<Mail className="h-4 w-4" aria-hidden="true" />}
                  label="Email"
                  value={d.email || EMPTY}
                />
                <InfoRow
                  icon={<Phone className="h-4 w-4" aria-hidden="true" />}
                  label="Telefon"
                  value={d.phone ?? EMPTY}
                />
                <InfoRow
                  icon={<MapPin className="h-4 w-4" aria-hidden="true" />}
                  label="Adresă"
                  value={addressDisplay}
                />
                <InfoRow
                  icon={<CreditCard className="h-4 w-4" aria-hidden="true" />}
                  label="IBAN"
                  value={ibanDisplay}
                />
                <InfoRow label="Plătitor TVA" value={d.vat_payer ? 'Da' : 'Nu'} />
                {owner_profile && (
                  <div className="border-t pt-3 mt-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                      Owner
                    </div>
                    <InfoRow label="Nume" value={owner_profile.full_name || EMPTY} />
                    <InfoRow label="Email" value={owner_profile.email || EMPTY} />
                    <InfoRow
                      label="Ultimul login"
                      value={
                        owner_profile.last_login
                          ? formatDate(owner_profile.last_login, 'dd MMM yyyy HH:mm')
                          : 'Niciodată'
                      }
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="billing">
            <Card>
              <CardContent className="pt-5">
                {subscription ? (
                  <div className="space-y-2 text-sm">
                    <InfoRow
                      label="Plan curent"
                      value={
                        subscription.plan_code
                          ? (PLAN_LABEL[subscription.plan_code] ?? subscription.plan_code)
                          : EMPTY
                      }
                    />
                    <InfoRow label="Status" value={subscription.status || EMPTY} />
                    {subscription.trial_ends_at && (
                      <InfoRow
                        label="Trial expiră la"
                        value={formatDate(subscription.trial_ends_at)}
                      />
                    )}
                    {subscription.current_period_end && (
                      <InfoRow
                        label="Următoarea reînnoire"
                        value={formatDate(subscription.current_period_end)}
                      />
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Niciun abonament activ.</p>
                )}
                <p className="text-xs text-muted-foreground mt-4 italic">
                  Istoric plăți + emiteri Stripe vin în sub-proiectul #2 (self-serve plans).
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="activity">
            <Card>
              <CardContent className="pt-5">
                {recent_activity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nicio activitate înregistrată.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {recent_activity.map((a) => (
                      <li key={a.id} className="rounded-md bg-muted/40 px-3 py-2 text-xs">
                        <div className="font-medium">{a.description ?? a.action_type}</div>
                        <div className="text-muted-foreground mt-0.5">
                          {a.user_name ?? 'Sistem'} ·{' '}
                          {formatDate(a.created_at, 'dd MMM yyyy HH:mm')}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="users">
            <Card>
              <CardContent className="pt-5">
                <p className="text-sm text-muted-foreground">
                  {counts.users} utilizatori activi. Listă detaliată vine în următoarea iterație.
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="documents">
            <Card>
              <CardContent className="pt-5">
                <p className="text-sm text-muted-foreground">
                  Template-uri document — vezi{' '}
                  <Link to="/administrare/documente" className="underline">
                    /administrare/documente
                  </Link>
                  .
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Sidebar stats */}
        <aside className="space-y-3">
          <Card>
            <CardContent className="pt-5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Statistici
              </div>
              <StatRow
                icon={<Users className="h-4 w-4" aria-hidden="true" />}
                label="Utilizatori"
                value={counts.users}
              />
              <StatRow
                icon={<FileText className="h-4 w-4" aria-hidden="true" />}
                label="Mașini"
                value={counts.cars}
              />
              <StatRow
                icon={<ActivityIcon className="h-4 w-4" aria-hidden="true" />}
                label="Clienți"
                value={counts.customers}
              />
              <StatRow
                icon={<ActivityIcon className="h-4 w-4" aria-hidden="true" />}
                label="Vânzări"
                value={counts.sales}
              />
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon?: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 text-sm">
      {icon && <span className="text-muted-foreground mt-0.5">{icon}</span>}
      <span className="text-muted-foreground w-28 shrink-0">{label}</span>
      <span className="flex-1">{value || EMPTY}</span>
    </div>
  );
}

function StatRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <span className="font-semibold">{value}</span>
    </div>
  );
}
