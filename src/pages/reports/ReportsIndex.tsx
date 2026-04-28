import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CalendarIcon, ChevronsUpDown, Filter, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AgentsTab } from '@/features/reports/components/tabs/agents/AgentsTab';
import { DashboardTab } from '@/features/reports/components/tabs/dashboard/DashboardTab';
import { FinancialTab } from '@/features/reports/components/tabs/financial/FinancialTab';
import { IntrastatTab } from '@/features/reports/components/tabs/intrastat/IntrastatTab';
import { InventoryTab } from '@/features/reports/components/tabs/inventory/InventoryTab';
import { LeadsTab } from '@/features/reports/components/tabs/leads/LeadsTab';
import { PipelineForecastTab } from '@/features/reports/components/tabs/pipeline/PipelineForecastTab';
import { SalesAgentsTab } from '@/features/reports/components/tabs/sales-agents/SalesAgentsTab';
import { SalesDetailTab } from '@/features/reports/components/tabs/sales-detail/SalesDetailTab';
import { ServiceTab } from '@/features/reports/components/tabs/service/ServiceTab';
import { REPORT_TAB_IDS, REPORT_TABS, tabSupports } from '@/features/reports/schema';
import { type ReportFilters, useProfiles, useUniqueBrands } from '@/hooks/useReportData';
import { cn } from '@/lib/utils';

export type Currency = 'EUR' | 'RON';

type DatePreset = 'all' | 'today' | '7d' | '30d' | '90d' | 'custom';

const presetLabel: Record<DatePreset, string> = {
  all: 'Toate',
  today: 'Azi',
  '7d': '7 zile',
  '30d': '30 zile',
  '90d': '90 zile',
  custom: 'Personalizat',
};

function getPresetDates(preset: DatePreset): { from: Date | null; to: Date | null } {
  if (preset === 'all') return { from: null, to: null };
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  const from = new Date();
  from.setHours(0, 0, 0, 0);

  switch (preset) {
    case 'today':
      return { from, to: now };
    case '7d': {
      from.setDate(from.getDate() - 7);
      return { from, to: now };
    }
    case '30d': {
      from.setDate(from.getDate() - 30);
      return { from, to: now };
    }
    case '90d': {
      from.setDate(from.getDate() - 90);
      return { from, to: now };
    }
    default:
      return { from: null, to: null };
  }
}

/** Diacritics-insensitive search */
const normalize = (s?: string | null) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const ReportsIndex = () => {
  const location = useLocation();
  const initialTab = (REPORT_TAB_IDS as readonly string[]).includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : 'inventory';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [preset, setPreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState<Date | undefined>();
  const [customTo, setCustomTo] = useState<Date | undefined>();
  const [agentIds, setAgentIds] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [brandSearch, setBrandSearch] = useState('');
  const [agentSearch, setAgentSearch] = useState('');
  const [agentOpen, setAgentOpen] = useState(false);
  const [brandOpen, setBrandOpen] = useState(false);
  const [exportSlotContainer, setExportSlotContainer] = useState<HTMLDivElement | null>(null);

  const profilesQ = useProfiles();
  const profiles = profilesQ.data || [];
  const allBrands = useUniqueBrands();

  // Active-tab-aware filters: per-tab supportedFilters list zeroes out any
  // dimension the active tab does not consume. State is preserved across tab
  // switches (so brand selection isn't lost when you visit Dashboard) but
  // stale dimensions never reach a hook that would silently ignore them.
  const filters: ReportFilters = useMemo(() => {
    const activeFrom = preset === 'custom' ? customFrom || null : getPresetDates(preset).from;
    const activeTo = preset === 'custom' ? customTo || null : getPresetDates(preset).to;
    return {
      from: tabSupports(activeTab, 'date') ? activeFrom : null,
      to: tabSupports(activeTab, 'date') ? activeTo : null,
      agentIds: tabSupports(activeTab, 'agent') ? agentIds : [],
      brands: tabSupports(activeTab, 'brand') ? brands : [],
    };
  }, [activeTab, preset, customFrom, customTo, agentIds, brands]);

  // hasActiveFilters reflects what the user can actually toggle from this tab,
  // not stale state from prior tabs — so the "Resetează" button only appears
  // when the visible filters are non-default.
  const hasActiveFilters =
    (tabSupports(activeTab, 'date') && preset !== 'all') ||
    (tabSupports(activeTab, 'agent') && agentIds.length > 0) ||
    (tabSupports(activeTab, 'brand') && brands.length > 0);

  const resetFilters = () => {
    setPreset('all');
    setCustomFrom(undefined);
    setCustomTo(undefined);
    setAgentIds([]);
    setBrands([]);
  };

  const toggleAgent = (id: string) => {
    setAgentIds((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));
  };

  const toggleBrand = (b: string) => {
    setBrands((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  };

  const filteredBrands = brandSearch
    ? allBrands.filter((b) => normalize(b).includes(normalize(brandSearch)))
    : allBrands;

  const filteredProfiles = agentSearch
    ? profiles.filter((p) => normalize(p.full_name || '').includes(normalize(agentSearch)))
    : profiles;

  const agentLabel =
    agentIds.length === 0
      ? 'Toți agenții'
      : agentIds.length === 1
        ? profiles.find((p) => p.id === agentIds[0])?.full_name || 'Agent'
        : `${agentIds.length} agenți`;

  const brandLabel =
    brands.length === 0
      ? 'Toate mărcile'
      : brands.length === 1
        ? brands[0]
        : `${brands.length} mărci`;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold">Rapoarte</h1>
        <p className="text-sm text-muted-foreground">
          Analize detaliate inventar, vânzări, lead-uri, financiar și dashboard
        </p>
      </div>

      {/* Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          setActiveTab(val);
          window.history.replaceState(null, '', `${location.pathname}#${val}`);
        }}
        className="space-y-4"
      >
        <TabsList className="w-full flex overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {REPORT_TABS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id} className="flex-1 shrink-0">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* Filter Bar — visible only on tabs whose config declares at least one supported filter */}
        {(tabSupports(activeTab, 'date') ||
          tabSupports(activeTab, 'agent') ||
          tabSupports(activeTab, 'brand')) && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-3">
            <Filter className="h-4 w-4 text-muted-foreground" />

            {/* Date presets */}
            {tabSupports(activeTab, 'date') && (
              <div className="flex items-center gap-1 rounded-md border bg-background p-0.5">
                {(['all', 'today', '7d', '30d', '90d', 'custom'] as DatePreset[]).map((p) => (
                  <Button
                    key={p}
                    variant={preset === p ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => setPreset(p)}
                    className="h-8 px-2.5 text-sm rounded-md"
                  >
                    {presetLabel[p]}
                  </Button>
                ))}
              </div>
            )}

            {/* Custom date range pickers */}
            {tabSupports(activeTab, 'date') && preset === 'custom' && (
              <div className="flex items-center gap-1.5">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 rounded-md text-sm">
                      <CalendarIcon className="h-3.5 w-3.5 mr-1" />
                      {customFrom ? format(customFrom, 'd MMM yyyy', { locale: ro }) : 'De la'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={customFrom}
                      onSelect={setCustomFrom}
                      locale={ro}
                    />
                  </PopoverContent>
                </Popover>
                <span className="text-sm text-muted-foreground">—</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 rounded-md text-sm">
                      <CalendarIcon className="h-3.5 w-3.5 mr-1" />
                      {customTo ? format(customTo, 'd MMM yyyy', { locale: ro }) : 'Până la'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={customTo}
                      onSelect={setCustomTo}
                      locale={ro}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            )}

            {/* Agent multi-select */}
            {tabSupports(activeTab, 'agent') && (
              <Popover
                open={agentOpen}
                onOpenChange={(open) => {
                  setAgentOpen(open);
                  if (!open) setAgentSearch('');
                }}
              >
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className={cn(
                      'justify-between font-normal',
                      agentIds.length > 0 && 'border-primary/50'
                    )}
                  >
                    {agentLabel}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[220px] p-0" align="start">
                  <Command shouldFilter={false}>
                    <CommandInput
                      placeholder="Caută agent..."
                      value={agentSearch}
                      onValueChange={setAgentSearch}
                    />
                    <CommandList>
                      <CommandEmpty>Niciun rezultat.</CommandEmpty>
                      <CommandGroup>
                        {filteredProfiles.map((p) => (
                          <CommandItem key={p.id} value={p.id} onSelect={() => toggleAgent(p.id)}>
                            <Checkbox
                              checked={agentIds.includes(p.id)}
                              className="mr-2 pointer-events-none"
                            />
                            {p.full_name || 'Agent'}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                  {agentIds.length > 0 && (
                    <>
                      <div className="border-t" />
                      <button
                        type="button"
                        className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors w-full"
                        onClick={() => {
                          setAgentIds([]);
                          setAgentOpen(false);
                          setAgentSearch('');
                        }}
                      >
                        <X className="h-3.5 w-3.5" /> Resetează
                      </button>
                    </>
                  )}
                </PopoverContent>
              </Popover>
            )}

            {/* Brand multi-select with search */}
            {tabSupports(activeTab, 'brand') && (
              <Popover
                open={brandOpen}
                onOpenChange={(open) => {
                  setBrandOpen(open);
                  if (!open) setBrandSearch('');
                }}
              >
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className={cn(
                      'justify-between font-normal',
                      brands.length > 0 && 'border-primary/50'
                    )}
                  >
                    {brandLabel}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[220px] p-0" align="start">
                  <Command shouldFilter={false}>
                    <CommandInput
                      placeholder="Caută marca..."
                      value={brandSearch}
                      onValueChange={setBrandSearch}
                    />
                    <CommandList>
                      <CommandEmpty>Nu s-a găsit nicio marcă.</CommandEmpty>
                      <CommandGroup>
                        {filteredBrands.map((b) => (
                          <CommandItem key={b} value={b} onSelect={() => toggleBrand(b)}>
                            <Checkbox
                              checked={brands.includes(b)}
                              className="mr-2 pointer-events-none"
                            />
                            {b}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                  {brands.length > 0 && (
                    <>
                      <div className="border-t" />
                      <button
                        type="button"
                        className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors w-full"
                        onClick={() => {
                          setBrands([]);
                          setBrandOpen(false);
                          setBrandSearch('');
                        }}
                      >
                        <X className="h-3.5 w-3.5" /> Resetează
                      </button>
                    </>
                  )}
                </PopoverContent>
              </Popover>
            )}

            {/* Reset */}
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-9 px-2 text-sm rounded-md"
              >
                <X className="h-3.5 w-3.5 mr-1" /> Resetează
              </Button>
            )}

            {/* Export buttons slot — filled by each tab component via portal */}
            <div ref={setExportSlotContainer} className="ml-auto flex items-center gap-2" />
          </div>
        )}

        {/* Export slot for tabs whose config has no supported filters (no filter bar above) */}
        {!tabSupports(activeTab, 'date') &&
          !tabSupports(activeTab, 'agent') &&
          !tabSupports(activeTab, 'brand') && (
            <div ref={setExportSlotContainer} className="flex items-center gap-2 justify-end" />
          )}

        <TabsContent value="inventory">
          <InventoryTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="sales">
          <SalesAgentsTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="sales-detail">
          <SalesDetailTab filters={filters} />
        </TabsContent>

        <TabsContent value="financial">
          <FinancialTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="service">
          <ServiceTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="leads">
          <LeadsTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="pipeline">
          <PipelineForecastTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="agents">
          <AgentsTab filters={filters} exportSlotRef={exportSlotContainer} />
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
