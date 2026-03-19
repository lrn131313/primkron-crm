import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { BarChart3, CalendarIcon, ChevronsUpDown, Filter, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AgentReports } from '@/components/reports/AgentReports';
import { EntrepreneurDashboard } from '@/components/reports/EntrepreneurDashboard';
import { IntrastatReport } from '@/components/reports/IntrastatReport';
import { FinancialReports } from '@/components/reports/FinancialReports';
import { InventoryReports } from '@/components/reports/InventoryReports';
import { LeadReports } from '@/components/reports/LeadReports';
import { PipelineForecastReport } from '@/components/reports/PipelineForecastReport';
import { SalesAgentReports } from '@/components/reports/SalesAgentReports';
import { ServiceReports } from '@/components/reports/ServiceReports';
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
import { type ReportFilters, useProfiles, useUniqueBrands } from '@/hooks/useReportData';
import { cn } from '@/lib/utils';

export type Currency = 'EUR' | 'RON';
export const DEFAULT_EXCHANGE_RATE = 5.0;

export const formatCurrency = (v: number | null | undefined, currency: Currency) => {
  const val = v ?? 0;
  const displayVal = currency === 'RON' ? val * DEFAULT_EXCHANGE_RATE : val;
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: currency === 'RON' ? 'RON' : 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(displayVal);
};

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

const validTabs = [
  'inventory',
  'sales',
  'financial',
  'service',
  'leads',
  'pipeline',
  'agents',
  'intrastat',
  'dashboard',
];

const ReportsIndex = () => {
  const location = useLocation();
  const initialTab = validTabs.includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : 'inventory';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [currency, setCurrency] = useState<Currency>('EUR');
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

  const filters: ReportFilters = useMemo(() => {
    if (preset === 'custom') {
      return { from: customFrom || null, to: customTo || null, agentIds, brands };
    }
    const { from, to } = getPresetDates(preset);
    return { from, to, agentIds, brands };
  }, [preset, customFrom, customTo, agentIds, brands]);

  const hasActiveFilters = preset !== 'all' || agentIds.length > 0 || brands.length > 0;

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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-6 w-6" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">Rapoarte</h1>
            <p className="text-sm text-muted-foreground">
              Analize detaliate inventar, vânzări, lead-uri, financiar și dashboard
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-md border p-1">
          <Button
            variant={currency === 'EUR' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setCurrency('EUR')}
            className="h-8 px-3 text-sm font-semibold rounded-md"
          >
            € EUR
          </Button>
          <Button
            variant={currency === 'RON' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setCurrency('RON')}
            className="h-8 px-3 text-sm font-semibold rounded-md"
          >
            RON
          </Button>
        </div>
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
          <TabsTrigger value="inventory" className="flex-1 shrink-0">
            Inventar
          </TabsTrigger>
          <TabsTrigger value="sales" className="flex-1 shrink-0">
            Vânzări & Agenți
          </TabsTrigger>
          <TabsTrigger value="financial" className="flex-1 shrink-0">
            Financiar
          </TabsTrigger>
          <TabsTrigger value="service" className="flex-1 shrink-0">
            Service
          </TabsTrigger>
          <TabsTrigger value="leads" className="flex-1 shrink-0">
            Lead-uri
          </TabsTrigger>
          <TabsTrigger value="pipeline" className="flex-1 shrink-0">
            Pipeline
          </TabsTrigger>
          <TabsTrigger value="agents" className="flex-1 shrink-0">
            Agenți
          </TabsTrigger>
          <TabsTrigger value="intrastat" className="flex-1 shrink-0">
            Intrastat
          </TabsTrigger>
          <TabsTrigger value="dashboard" className="flex-1 shrink-0">
            Dashboard Antreprenor
          </TabsTrigger>
        </TabsList>

        {/* Filter Bar — below tabs, hidden on tabs that don't support filtering */}
        {['inventory', 'sales', 'financial', 'service', 'leads', 'agents', 'intrastat'].includes(
          activeTab
        ) && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-3">
            <Filter className="h-4 w-4 text-muted-foreground" />

            {/* Date presets */}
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

            {/* Custom date range pickers */}
            {preset === 'custom' && (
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

            {/* Brand multi-select with search */}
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

        {/* Export slot for tabs without filters (pipeline, dashboard) */}
        {!['inventory', 'sales', 'financial', 'service', 'leads', 'agents', 'intrastat'].includes(
          activeTab
        ) && <div ref={setExportSlotContainer} className="flex items-center gap-2 justify-end" />}

        <TabsContent value="inventory">
          <InventoryReports
            currency={currency}
            filters={filters}
            exportSlotRef={exportSlotContainer}
          />
        </TabsContent>

        <TabsContent value="sales">
          <SalesAgentReports
            currency={currency}
            filters={filters}
            exportSlotRef={exportSlotContainer}
          />
        </TabsContent>

        <TabsContent value="financial">
          <FinancialReports
            currency={currency}
            filters={filters}
            exportSlotRef={exportSlotContainer}
          />
        </TabsContent>

        <TabsContent value="service">
          <ServiceReports
            currency={currency}
            filters={filters}
            exportSlotRef={exportSlotContainer}
          />
        </TabsContent>

        <TabsContent value="leads">
          <LeadReports filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="pipeline">
          <PipelineForecastReport currency={currency} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="agents">
          <AgentReports currency={currency} filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="intrastat">
          <IntrastatReport filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>

        <TabsContent value="dashboard">
          <EntrepreneurDashboard currency={currency} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ReportsIndex;
