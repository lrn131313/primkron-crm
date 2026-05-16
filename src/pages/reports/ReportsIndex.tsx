import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { AgentMultiSelect } from '@/features/reports/components/_shared/AgentMultiSelect';
import { BrandMultiSelect } from '@/features/reports/components/_shared/BrandMultiSelect';
import {
  type DatePreset,
  DatePresetButton,
} from '@/features/reports/components/_shared/DatePresetButton';
import { RoleScopeChip } from '@/features/reports/components/_shared/RoleScopeChip';
import {
  SectionedTabStrip,
  type TabSection,
} from '@/features/reports/components/_shared/SectionedTabStrip';
import { AgentsTab } from '@/features/reports/components/tabs/agents/AgentsTab';
import { DashboardTab } from '@/features/reports/components/tabs/dashboard/DashboardTab';
import { FinancialTab } from '@/features/reports/components/tabs/financial/FinancialTab';
import { HomeTab } from '@/features/reports/components/tabs/home/HomeTab';
import { IntrastatTab } from '@/features/reports/components/tabs/intrastat/IntrastatTab';
import { InventoryTab } from '@/features/reports/components/tabs/inventory/InventoryTab';
import { LeadsTab } from '@/features/reports/components/tabs/leads/LeadsTab';
import { PipelineForecastTab } from '@/features/reports/components/tabs/pipeline/PipelineForecastTab';
import { SalesAgentsTab } from '@/features/reports/components/tabs/sales-agents/SalesAgentsTab';
import { SalesDetailTab } from '@/features/reports/components/tabs/sales-detail/SalesDetailTab';
import { ServiceTab } from '@/features/reports/components/tabs/service/ServiceTab';
import {
  AGENT_TAB_IDS,
  defaultTabForRole,
  getTabConfig,
  OWNER_TAB_IDS,
  type ReportTabId,
  tabLabelForRole,
  tabSupports,
} from '@/features/reports/schema';
import { useAuth } from '@/hooks/useAuth';
import { type ReportFilters, useProfiles, useUniqueBrands } from '@/hooks/useReportData';

// Re-exported so consumers can import Currency from this module (preserved from
// prior version — tabs pull the active currency from CurrencyContext internally).
export type Currency = 'EUR' | 'RON';

const ReportsIndex = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useAuth();

  const visibleTabIds = useMemo<readonly ReportTabId[]>(
    () => (role === 'agent' ? AGENT_TAB_IDS : OWNER_TAB_IDS),
    [role]
  );

  const sections = useMemo<TabSection[]>(() => {
    const grouped = new Map<string, { id: string; label: string }[]>();
    visibleTabIds.forEach((id) => {
      const cfg = getTabConfig(id);
      if (!cfg) return;
      const arr = grouped.get(cfg.group) ?? [];
      arr.push({ id, label: tabLabelForRole(id, role) });
      grouped.set(cfg.group, arr);
    });
    return Array.from(grouped.entries()).map(([group, tabs]) => ({ group, tabs }));
  }, [visibleTabIds, role]);

  const initial = (() => {
    const fromHash = location.hash.slice(1) as ReportTabId;
    if ((visibleTabIds as readonly string[]).includes(fromHash)) return fromHash;
    return defaultTabForRole(role);
  })();
  const [activeTab, setActiveTab] = useState<ReportTabId>(initial);

  useEffect(() => {
    if (!(visibleTabIds as readonly string[]).includes(activeTab)) {
      const fallback = defaultTabForRole(role);
      setActiveTab(fallback);
      navigate(`#${fallback}`, { replace: true });
    }
  }, [visibleTabIds, activeTab, role, navigate]);

  const [preset, setPreset] = useState<DatePreset>('30d');
  const [customFrom, setCustomFrom] = useState<Date | null>(null);
  const [customTo, setCustomTo] = useState<Date | null>(null);
  const [agentIds, setAgentIds] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [exportSlotContainer, setExportSlotContainer] = useState<HTMLDivElement | null>(null);

  const profilesQ = useProfiles();
  const allProfiles = profilesQ.data ?? [];

  // useUniqueBrands returns string[] directly (not a query object).
  const allBrands = useUniqueBrands();

  const filters: ReportFilters = useMemo(
    () => ({
      from: tabSupports(activeTab, 'date') ? customFrom : null,
      to: tabSupports(activeTab, 'date') ? customTo : null,
      agentIds: tabSupports(activeTab, 'agent') ? agentIds : [],
      brands: tabSupports(activeTab, 'brand') ? brands : [],
    }),
    [activeTab, customFrom, customTo, agentIds, brands]
  );

  const isAgent = role === 'agent';
  const tabConfig = getTabConfig(activeTab);
  const showFilterBar = !!tabConfig && tabConfig.supportedFilters.length > 0;

  const hasActiveFilters =
    (tabSupports(activeTab, 'date') &&
      (preset !== '30d' || customFrom !== null || customTo !== null)) ||
    (tabSupports(activeTab, 'agent') && !isAgent && agentIds.length > 0) ||
    (tabSupports(activeTab, 'brand') && brands.length > 0);

  const resetFilters = () => {
    setPreset('30d');
    setCustomFrom(null);
    setCustomTo(null);
    setAgentIds([]);
    setBrands([]);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Rapoarte</h1>
        <p className="text-sm text-muted-foreground">
          Analize detaliate pe inventar, vânzări, financiar și performanță echipă
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          setActiveTab(v as ReportTabId);
          navigate(`#${v}`, { replace: true });
        }}
      >
        <SectionedTabStrip activeTab={activeTab} sections={sections} />

        {showFilterBar ? (
          <div className="flex flex-wrap items-center gap-2 mb-6 pb-3 border-b border-border">
            {tabSupports(activeTab, 'date') && (
              <DatePresetButton
                preset={preset}
                customFrom={customFrom}
                customTo={customTo}
                onChange={(p, from, to) => {
                  setPreset(p);
                  setCustomFrom(from);
                  setCustomTo(to);
                }}
              />
            )}
            {tabSupports(activeTab, 'agent') &&
              (isAgent ? (
                <RoleScopeChip label="Doar datele tale" />
              ) : (
                <AgentMultiSelect
                  agents={allProfiles.map((p) => ({ id: p.id, full_name: p.full_name }))}
                  selected={agentIds}
                  onChange={setAgentIds}
                />
              ))}
            {tabSupports(activeTab, 'brand') && (
              <BrandMultiSelect brands={allBrands} selected={brands} onChange={setBrands} />
            )}
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="text-sm h-8">
                <X className="h-3 w-3 mr-1" />
                Resetează
              </Button>
            )}
            <div ref={setExportSlotContainer} className="ml-auto flex items-center gap-2" />
          </div>
        ) : (
          /* Export slot for tabs with no supported filters (e.g. Acasă, Dashboard) */
          <div ref={setExportSlotContainer} className="flex items-center gap-2 justify-end mb-4" />
        )}

        <TabsContent value="acasa">
          <HomeTab />
        </TabsContent>
        <TabsContent value="inventory">
          <InventoryTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="service">
          <ServiceTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="leads">
          <LeadsTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="sales">
          <SalesAgentsTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="sales-detail">
          {/* SalesDetailTab has no exportSlotRef prop */}
          <SalesDetailTab filters={filters} />
        </TabsContent>
        <TabsContent value="agents">
          <AgentsTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="pipeline">
          <PipelineForecastTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="financial">
          <FinancialTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="intrastat">
          <IntrastatTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="dashboard">
          <DashboardTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ReportsIndex;
