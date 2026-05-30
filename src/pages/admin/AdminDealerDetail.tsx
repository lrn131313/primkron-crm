import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Activity as ActivityIcon,
  Boxes,
  Building2,
  Car,
  CreditCard,
  FileText,
  HardDrive,
  IdCard,
  LayoutDashboard,
  LinkIcon,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import { DocumentsTab } from '@/components/admin/dealer-detail/DocumentsTab';
import { IntegrationsTab } from '@/components/admin/dealer-detail/IntegrationsTab';
import { ModulesTab } from '@/components/admin/dealer-detail/ModulesTab';
import { OnboardingTab } from '@/components/admin/dealer-detail/OnboardingTab';
import { PlanBillingTab } from '@/components/admin/dealer-detail/PlanBillingTab';
import { ReferralTab } from '@/components/admin/dealer-detail/ReferralTab';
import { StorageTab } from '@/components/admin/dealer-detail/StorageTab';
import { TeamTab } from '@/components/admin/dealer-detail/TeamTab';
import {
  DetailPageHeader,
  DetailPageLayout,
  type DetailPageTab,
  type KPICardConfig,
  kpiColors,
  type SidebarSection,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useAdminDealerDetail } from '@/hooks/useAdminDealerDetail';
import { PLAN_LABEL } from '@/lib/planLabels';

const EMPTY = '—';

/** Tab panels other than Overview carry no KPI strip, so they need their own
 *  top gap to sit 20px below the sticky header (matches the KPI region's pt-5
 *  on Overview). */
const TAB_CLASS = 'px-4 pt-5 pb-4';

const formatDate = (iso: string | null | undefined, fmt = 'dd MMM yyyy'): string => {
  if (!iso) return EMPTY;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const VALID_TABS = [
  'overview',
  'team',
  'modules',
  'storage',
  'ids',
  'integrations',
  'billing',
  'referral',
  'onboarding',
  'documents',
  'activity',
];

export default function AdminDealerDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, isError } = useAdminDealerDetail(id);
  const { activeTab, changeTab } = useDetailPageTabs({
    validTabs: VALID_TABS,
    defaultTab: 'overview',
  });

  // Sidebar nav — built regardless of load state (counts use optional chaining).
  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
        {
          id: 'team',
          label: 'Echipă',
          Icon: Users,
          count: data?.team_members?.length || undefined,
        },
        { id: 'ids', label: 'IDs', Icon: IdCard },
        { id: 'activity', label: 'Activitate', Icon: ActivityIcon },
      ],
    },
    {
      key: 'operational',
      label: 'Operațional',
      items: [
        { id: 'modules', label: 'Module', Icon: Boxes },
        { id: 'storage', label: 'Storage', Icon: HardDrive },
        { id: 'integrations', label: 'Integrări', Icon: LinkIcon },
        { id: 'documents', label: 'Documente', Icon: FileText },
      ],
    },
    {
      key: 'comercial',
      label: 'Comercial',
      items: [
        { id: 'billing', label: 'Plan & Billing', Icon: CreditCard },
        { id: 'referral', label: 'Referral', Icon: UserPlus },
        { id: 'onboarding', label: 'Onboarding', Icon: Sparkles },
      ],
    },
  ];

  // Header identity, KPI strip and tab panels depend on loaded data.
  // DetailPageLayout short-circuits to skeleton / 404 before rendering these
  // when data is absent, so building them inside a `data` guard keeps TS
  // narrowed and the work cheap.
  const content = data
    ? (() => {
        const { dealership: d, owner_profile, subscription, counts, recent_activity } = data;
        const addressDisplay =
          [d.address, d.city, d.county, d.country].filter(Boolean).join(', ') || EMPTY;
        const ibanDisplay = d.iban ? `${d.iban} (${d.bank_name ?? EMPTY})` : EMPTY;

        const identity = (
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-blue-100 dark:bg-blue-950 p-2 rounded-md shrink-0">
              <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold truncate">{d.company_name}</h1>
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
        );

        // Overview KPIs render in the DetailPageLayout KPI region — OUTSIDE the
        // content card, with the standard pt-5/mb-5 gaps (matches CRM detail pages).
        const overviewKpis: KPICardConfig[] = [
          {
            label: 'Utilizatori',
            value: String(counts.users),
            icon: Users,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Mașini',
            value: String(counts.cars),
            icon: Car,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Clienți',
            value: String(counts.customers),
            icon: Users,
            iconBg: kpiColors.green.bg,
            iconColor: kpiColors.green.text,
          },
          {
            label: 'Vânzări',
            value: String(counts.sales),
            icon: CreditCard,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
        ];

        const tabs: DetailPageTab[] = [
          {
            id: 'overview',
            content: (
              <Card>
                <CardContent className="pt-5 space-y-2 text-sm">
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
                  <InfoRow label="Înregistrat la" value={formatDate(d.created_at)} />
                </CardContent>
              </Card>
            ),
          },
          {
            id: 'team',
            className: TAB_CLASS,
            content: <TeamTab members={data.team_members ?? []} />,
          },
          {
            id: 'modules',
            className: TAB_CLASS,
            content: <ModulesTab modules={data.module_stats} counts={counts} />,
          },
          {
            id: 'storage',
            className: TAB_CLASS,
            content: <StorageTab usage={data.storage_usage} />,
          },
          {
            id: 'ids',
            className: TAB_CLASS,
            content: (
              <Card>
                <CardContent className="space-y-3 pt-5">
                  <InfoRow label="CUI" value={d.cui || EMPTY} />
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
            ),
          },
          {
            id: 'integrations',
            className: TAB_CLASS,
            content: <IntegrationsTab integrations={data.integrations} />,
          },
          {
            id: 'billing',
            className: TAB_CLASS,
            content: (
              <PlanBillingTab
                dealership={d}
                ownerProfile={owner_profile}
                subscription={subscription}
              />
            ),
          },
          {
            id: 'referral',
            className: TAB_CLASS,
            content: <ReferralTab referral={data.referral} />,
          },
          {
            id: 'onboarding',
            className: TAB_CLASS,
            content: <OnboardingTab onboarding={data.onboarding} />,
          },
          { id: 'documents', className: TAB_CLASS, content: <DocumentsTab dealershipId={d.id} /> },
          {
            id: 'activity',
            className: TAB_CLASS,
            content: (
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
            ),
          },
        ];

        return { identity, tabs, kpiConfigs: { overview: overviewKpis, default: [] } };
      })()
    : null;

  return (
    <DetailPageLayout
      isLoading={isLoading}
      entityExists={!isError && !!data}
      notFoundRedirect="/administrare/dealeri"
      notFoundMessage="Nu s-a putut încărca dealerul."
      header={
        <DetailPageHeader
          backTo="/administrare/dealeri"
          backLabel="Înapoi la dealeri"
          identity={content?.identity ?? null}
        />
      }
      sidebarSections={sidebarSections}
      sidebarStorageKey="admin-dealer-nav-collapsed"
      activeTab={activeTab}
      onTabChange={changeTab}
      kpiConfigs={content?.kpiConfigs ?? {}}
      tabs={content?.tabs ?? []}
    />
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
