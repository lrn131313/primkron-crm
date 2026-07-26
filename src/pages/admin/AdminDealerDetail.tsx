import {
  Boxes,
  Building2,
  Car,
  CreditCard,
  FileText,
  HardDrive,
  LayoutDashboard,
  LinkIcon,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import { AdminDealerBranding } from '@/components/admin/dealer-detail/AdminDealerBranding';
import { DocumentsTab } from '@/components/admin/dealer-detail/DocumentsTab';
import { IntegrationsTab } from '@/components/admin/dealer-detail/IntegrationsTab';
import { ModulesTab } from '@/components/admin/dealer-detail/ModulesTab';
import { OnboardingTab } from '@/components/admin/dealer-detail/OnboardingTab';
import { PlanBillingTab } from '@/components/admin/dealer-detail/PlanBillingTab';
import { ReferralTab } from '@/components/admin/dealer-detail/ReferralTab';
import { StorageTab } from '@/components/admin/dealer-detail/StorageTab';
import { TeamTab } from '@/components/admin/dealer-detail/TeamTab';
import { FieldGrid } from '@/components/customers/FieldGrid';
import {
  DetailPageHeader,
  DetailPageLayout,
  type DetailPageTab,
  type KPICardConfig,
  kpiColors,
  type SidebarSection,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { useAdminDealerDetail } from '@/hooks/useAdminDealerDetail';
import { resolveBankAccounts } from '@/lib/bankAccounts';
import { safeFormatDate } from '@/lib/utils';

/** Tab panels other than Overview carry no KPI strip, so they need their own
 *  top gap to sit 20px below the sticky header (matches the KPI region's pt-5
 *  on Overview). */
const TAB_CLASS = 'px-4 pt-5 pb-4';

const VALID_TABS = [
  'overview',
  'team',
  'modules',
  'storage',
  'integrations',
  'billing',
  'referral',
  'onboarding',
  'documents',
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
        { id: 'overview', label: 'Info', Icon: LayoutDashboard },
        {
          id: 'team',
          label: 'Echipă',
          Icon: Users,
          count: data?.team_members?.length || undefined,
        },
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
        const { dealership: d, owner_profile, subscription, counts } = data;
        const onboarding = data.onboarding;
        // Prin resolver: dealerii nemutați încă au contul doar în coloanele vechi.
        const dealerBankAccounts = resolveBankAccounts(d.bank_accounts, d);

        const identity = (
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-blue-100 dark:bg-blue-950 p-2 rounded-md shrink-0">
              <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold truncate">{d.company_name}</h1>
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
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between mb-4 h-8">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <LayoutDashboard className="h-4 w-4 text-primary" aria-hidden="true" />
                    Prezentare
                  </h3>
                </div>

                <FieldGrid
                  title="Companie"
                  collapsible
                  bare
                  defaultExpanded
                  storageKey={`admin-dealer-companie:${d.id}`}
                  fields={[
                    { label: 'Denumire', value: d.company_name, copyable: true },
                    { label: 'CUI', value: d.cui, copyable: true },
                    { label: 'Reg. Comerț', value: d.reg_commerce, copyable: true },
                    { label: 'Email', value: d.email, copyable: true, linkType: 'email' },
                    { label: 'Telefon', value: d.phone, copyable: true, linkType: 'phone' },
                  ]}
                />

                <FieldGrid
                  title="Contact & Adresă"
                  collapsible
                  bare
                  defaultExpanded
                  storageKey={`admin-dealer-adresa:${d.id}`}
                  fields={[
                    { label: 'Adresă', value: d.address, copyable: true },
                    { label: 'Oraș', value: d.city },
                    { label: 'Județ', value: d.county },
                    { label: 'Cod Poștal', value: d.postal_code },
                    { label: 'Țară', value: d.country },
                  ]}
                />

                <FieldGrid
                  title="Fiscal & Bancar"
                  collapsible
                  bare
                  defaultExpanded
                  storageKey={`admin-dealer-fiscal:${d.id}`}
                  fields={[
                    { label: 'Plătitor TVA', value: d.vat_payer ? 'Da' : 'Nu' },
                    // Un rând de câmpuri per cont; cu unul singur etichetele
                    // rămân exact cele dinainte. Fără niciun cont, tot trei
                    // câmpuri goale. IBAN-ul se copiază NEFORMATAT — se lipește
                    // într-un ordin de plată, nu într-un document.
                    ...(dealerBankAccounts.length === 0
                      ? [
                          { label: 'IBAN', value: null },
                          { label: 'Bancă', value: null },
                          { label: 'Sucursală', value: null },
                        ]
                      : dealerBankAccounts.flatMap((account, index) => {
                          const suffix = index === 0 ? '' : ` ${index + 1}`;
                          return [
                            { label: `IBAN${suffix}`, value: account.iban, copyable: true },
                            { label: `Bancă${suffix}`, value: account.bank_name },
                            { label: `Sucursală${suffix}`, value: account.bank_branch },
                          ];
                        })),
                  ]}
                />

                <AdminDealerBranding dealershipId={d.id} logoUrl={d.logo_url} />

                <FieldGrid
                  title="Onboarding"
                  collapsible
                  bare
                  defaultExpanded
                  storageKey={`admin-dealer-onboarding:${d.id}`}
                  fields={[
                    {
                      label: 'Progres',
                      value: onboarding
                        ? `${onboarding.completed_steps} / ${onboarding.total_steps} pași`
                        : null,
                    },
                    {
                      label: 'Finalizat',
                      value: onboarding?.completed_at
                        ? safeFormatDate(onboarding.completed_at, 'dd MMM yyyy')
                        : onboarding?.is_complete
                          ? 'Da'
                          : 'Nu',
                    },
                  ]}
                />

                <FieldGrid
                  title="Sistem"
                  collapsible
                  bare
                  defaultExpanded
                  storageKey={`admin-dealer-sistem:${d.id}`}
                  fields={[
                    { label: 'ID Dealer', value: d.id, copyable: true },
                    { label: 'Owner', value: owner_profile?.full_name ?? null },
                    {
                      label: 'Email Owner',
                      value: owner_profile?.email ?? null,
                      copyable: true,
                      linkType: 'email',
                    },
                    {
                      label: 'Ultimul login owner',
                      value: owner_profile?.last_login
                        ? safeFormatDate(owner_profile.last_login, 'dd MMM yyyy HH:mm')
                        : 'Niciodată',
                    },
                    { label: 'Creat la', value: safeFormatDate(d.created_at, 'dd MMM yyyy') },
                    { label: 'Status', value: d.status },
                    { label: 'Activ', value: d.is_active ? 'Activ' : 'Inactiv' },
                  ]}
                />
              </div>
            ),
          },
          {
            id: 'team',
            className: TAB_CLASS,
            content: <TeamTab members={data.team_members ?? []} dealershipId={d.id} />,
          },
          {
            id: 'modules',
            className: TAB_CLASS,
            content: (
              <ModulesTab
                dealershipId={d.id}
                dealerName={d.company_name}
                planCode={subscription?.plan_code ?? null}
                modules={data.module_stats}
                counts={counts}
              />
            ),
          },
          {
            id: 'storage',
            className: TAB_CLASS,
            content: (
              <StorageTab usage={data.storage_usage} modules={data.module_stats} counts={counts} />
            ),
          },
          {
            id: 'integrations',
            className: TAB_CLASS,
            content: (
              <IntegrationsTab
                integrations={data.integrations}
                dealershipId={d.id}
                planCode={subscription?.plan_code ?? null}
              />
            ),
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
          {
            id: 'documents',
            className: TAB_CLASS,
            content: (
              <DocumentsTab dealershipId={d.id} planCode={subscription?.plan_code ?? null} />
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
