# CarDetailPage Design Overhaul — Info Tab, KPIs, Card Design, Shared Tabs

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform CarDetailPage from a raw data view into a sales-agent-first dashboard with contextual KPIs, an Info overview tab, gradient card design on all sections, and shared tabs (Tasks, TestDrive, Reservations, Notes) cloned 1:1 from CustomerDetailsPage.

**Architecture:** Add `CarDetailKPIs` component (contextual per tab, same pattern as `CustomerDetailKPIs`). Replace `gallery` default with `info` tab combining 2-column layout (vehicle identity + sidebar with status/pricing). Apply gradient card styling (`rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5`) on all tab sections. Reuse Customer tab components where identical (TasksTab, TestDriveTab, ReservationsTab, NotesTab patterns).

**Tech Stack:** React 18, TailwindCSS, shadcn/ui, existing hooks (useCars, useCarReservationsByCar, useTestDrivesByCar, useTasks, useServiceOrders, useCarNotes, useCarActivityLog, useCurrencyFormat)

---

## Design Reference (CustomerDetailsPage Gold Standard)

All cards use this CSS pattern:
```
rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5
```

Card header pattern:
```tsx
<h3 className="text-sm font-semibold flex items-center gap-2">
  <Icon className="h-4 w-4 text-primary" />
  Title
</h3>
```

KPI grid: `grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5`

Info tab layout: `grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start`

Tab content class: `flex-1 min-h-0 data-[state=inactive]:hidden px-4 pb-4 mt-0`

---

## File Structure

### Files to CREATE:
| File | Responsibility | ~Lines |
|------|---------------|--------|
| `src/components/cars/detail/CarDetailKPIs.tsx` | Contextual KPI cards per active tab | ~250 |
| `src/components/cars/detail/CarInfoTab.tsx` | Default Info/Overview tab with 2-column layout | ~350 |

### Files to MODIFY:
| File | Changes |
|------|---------|
| `src/components/cars/CarDetailPage.tsx` | Add info tab, KPIs, reorder sidebar, change default to 'info' |
| `src/components/cars/detail/CarSpecsTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarFinancialsTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarNotesTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarServiceTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarTasksTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarTestDrivesTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarReservationsTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarGalleryTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarPricesTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarDocumentsTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarActivityTab.tsx` | Apply gradient card design |
| `src/components/cars/detail/CarEquipmentDetailTab.tsx` | Apply gradient card design |

### Files NOT modified:
- `src/pages/cars/CarDetailPageRoute.tsx` — unchanged, still orchestrates data
- `src/components/cars/detail/CarDetailHeader.tsx` — already done
- `src/components/cars/detail/CarDetailSidebar.tsx` — structure unchanged, only section order updates

---

## Tasks

### Task 1: Create CarDetailKPIs component

**Files:**
- Create: `src/components/cars/detail/CarDetailKPIs.tsx`

- [ ] **Step 1: Create the KPI component**

Clone the exact structure from `src/components/customers/CustomerDetailKPIs.tsx`. Same `KpiCardConfig` interface, same `colors` map, same render function. Different data configs per tab.

```tsx
// src/components/cars/detail/CarDetailKPIs.tsx
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle,
  Clock,
  ClipboardList,
  CreditCard,
  DollarSign,
  Gauge,
  Lock,
  TrendingUp,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';

function formatPercent(value: number | null | undefined): string {
  if (value == null) return '—';
  return `${value.toFixed(1)}%`;
}

interface KpiCardConfig {
  label: string;
  value: string;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  onClick?: () => void;
}

export interface CarDetailKPIsProps {
  activeTab: string;
  car: {
    list_price?: number | null;
    total_cost?: number | null;
    mileage?: number | null;
    created_at?: string | null;
    invoice_date?: string | null;
  };
  changeTab: (tab: string) => void;
  // Reservation KPIs
  activeResCount?: number;
  expiringTodayCount?: number;
  depositResCount?: number;
  totalDepositValue?: number;
  // Test Drive KPIs
  scheduledTdCount?: number;
  completedTdCount?: number;
  interestRate?: number;
  cancelledTdCount?: number;
  // Task KPIs
  openTasksCount?: number;
  overdueTasksCount?: number;
  completedTasksCount?: number;
  // Service KPIs
  activeServiceCount?: number;
  completedServiceCount?: number;
  totalServiceCost?: number;
}

const colors = {
  blue: { bg: 'bg-blue-100 dark:bg-blue-950', text: 'text-blue-600' },
  rose: { bg: 'bg-rose-100 dark:bg-rose-950', text: 'text-rose-600' },
  emerald: { bg: 'bg-emerald-100 dark:bg-emerald-950', text: 'text-emerald-600' },
  amber: { bg: 'bg-amber-100 dark:bg-amber-950', text: 'text-amber-600' },
  green: { bg: 'bg-green-100 dark:bg-green-950', text: 'text-green-600' },
  purple: { bg: 'bg-purple-100 dark:bg-purple-950', text: 'text-purple-600' },
  red: { bg: 'bg-red-100 dark:bg-red-950', text: 'text-red-600' },
} as const;

export function CarDetailKPIs(props: CarDetailKPIsProps) {
  const fmt = useCurrencyFormat();
  const { activeTab, car, changeTab } = props;

  const hasListPrice = car.list_price != null && car.list_price > 0;
  const hasTotalCost = car.total_cost != null && car.total_cost > 0;
  const potentialProfit = hasListPrice && hasTotalCost ? car.list_price! - car.total_cost! : null;
  const profitMargin = potentialProfit != null && hasTotalCost
    ? (potentialProfit / car.total_cost!) * 100
    : null;
  const daysInInventory = (() => {
    const d = car.invoice_date || car.created_at;
    if (!d) return 0;
    return Math.ceil(Math.abs(Date.now() - new Date(d).getTime()) / 86400000);
  })();
  const daysColor = daysInInventory <= 30 ? colors.green : daysInInventory <= 60 ? colors.amber : colors.red;

  const configs: Record<string, KpiCardConfig[]> = {
    info: [
      {
        label: 'Preț Vânzare',
        value: fmt(car.list_price),
        icon: DollarSign,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
        onClick: () => changeTab('financials'),
      },
      {
        label: 'Cost Total',
        value: fmt(car.total_cost),
        icon: CreditCard,
        iconBg: colors.rose.bg,
        iconColor: colors.rose.text,
        onClick: () => changeTab('financials'),
      },
      {
        label: 'Marjă',
        value: formatPercent(profitMargin),
        icon: TrendingUp,
        iconBg: potentialProfit != null && potentialProfit >= 0 ? colors.green.bg : colors.red.bg,
        iconColor: potentialProfit != null && potentialProfit >= 0 ? colors.green.text : colors.red.text,
        onClick: () => changeTab('financials'),
      },
      {
        label: 'Zile în Stoc',
        value: String(daysInInventory),
        icon: Clock,
        iconBg: daysColor.bg,
        iconColor: daysColor.text,
      },
    ],
    financials: [
      {
        label: 'Cost Total',
        value: fmt(car.total_cost),
        icon: CreditCard,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Preț Vânzare',
        value: fmt(car.list_price),
        icon: DollarSign,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
      },
      {
        label: 'Profit Potențial',
        value: fmt(potentialProfit),
        icon: TrendingUp,
        iconBg: potentialProfit != null && potentialProfit >= 0 ? colors.green.bg : colors.red.bg,
        iconColor: potentialProfit != null && potentialProfit >= 0 ? colors.green.text : colors.red.text,
      },
      {
        label: 'Zile în Stoc',
        value: String(daysInInventory),
        icon: Clock,
        iconBg: daysColor.bg,
        iconColor: daysColor.text,
      },
    ],
    reservations: [
      {
        label: 'Active',
        value: String(props.activeResCount ?? 0),
        icon: Lock,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Expiră azi',
        value: String(props.expiringTodayCount ?? 0),
        icon: Clock,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
      },
      {
        label: 'Cu avans',
        value: String(props.depositResCount ?? 0),
        icon: CreditCard,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Total avans',
        value: fmt(props.totalDepositValue),
        icon: DollarSign,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
      },
    ],
    testdrives: [
      {
        label: 'Programate',
        value: String(props.scheduledTdCount ?? 0),
        icon: CalendarClock,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Finalizate',
        value: String(props.completedTdCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Rata interes',
        value: formatPercent(props.interestRate),
        icon: TrendingUp,
        iconBg: colors.purple.bg,
        iconColor: colors.purple.text,
      },
      {
        label: 'Anulate',
        value: String(props.cancelledTdCount ?? 0),
        icon: XCircle,
        iconBg: colors.red.bg,
        iconColor: colors.red.text,
      },
    ],
    tasks: [
      {
        label: 'Deschise',
        value: String(props.openTasksCount ?? 0),
        icon: ClipboardList,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Restante',
        value: String(props.overdueTasksCount ?? 0),
        icon: AlertTriangle,
        iconBg: colors.red.bg,
        iconColor: colors.red.text,
      },
      {
        label: 'Finalizate',
        value: String(props.completedTasksCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Zile în Stoc',
        value: String(daysInInventory),
        icon: Clock,
        iconBg: daysColor.bg,
        iconColor: daysColor.text,
      },
    ],
    service: [
      {
        label: 'Active',
        value: String(props.activeServiceCount ?? 0),
        icon: Wrench,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Finalizate',
        value: String(props.completedServiceCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Cost Service',
        value: fmt(props.totalServiceCost),
        icon: CreditCard,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
      },
      {
        label: 'Kilometraj',
        value: car.mileage != null ? `${new Intl.NumberFormat('ro-RO').format(car.mileage)} km` : '—',
        icon: Gauge,
        iconBg: colors.purple.bg,
        iconColor: colors.purple.text,
      },
    ],
  };

  // Tabs without KPIs: gallery, specs, equipment, notes, activity, prices, documents
  const kpis = configs[activeTab];
  if (!kpis) return null;

  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5">
      {kpis.map((kpi) => {
        const Icon = kpi.icon;
        const isClickable = !!kpi.onClick;
        return (
          <Card
            key={kpi.label}
            className={isClickable ? 'cursor-pointer hover:shadow-md transition-shadow' : 'transition-shadow'}
            onClick={kpi.onClick}
          >
            <CardContent className="pt-4 pb-4 px-4">
              <div className="flex items-center gap-3">
                <div className={`rounded-md p-2 ${kpi.iconBg}`}>
                  <Icon className={`h-5 w-5 ${kpi.iconColor}`} />
                </div>
                <div>
                  <p className="text-base font-bold leading-tight tabular-nums">{kpi.value}</p>
                  <p className="text-xs text-muted-foreground leading-tight">{kpi.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/components/cars/detail/CarDetailKPIs.tsx
git commit -m "feat: add CarDetailKPIs with contextual KPIs per tab"
```

---

### Task 2: Create CarInfoTab component

**Files:**
- Create: `src/components/cars/detail/CarInfoTab.tsx`

The Info tab uses the Customer info tab 2-column layout pattern exactly:
- `grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start`
- LEFT: Cover photo + Vehicle Details card (collapsible, with FieldGrid bare sections)
- RIGHT 360px: Status & Alerte card + Prețuri & Negociere card + Notă Rapidă card

- [ ] **Step 1: Create CarInfoTab.tsx**

```tsx
// src/components/cars/detail/CarInfoTab.tsx
import {
  AlertTriangle,
  Calendar,
  Car as CarIcon,
  ChevronDown,
  ClipboardList,
  DollarSign,
  ExternalLink,
  Fuel,
  Gauge,
  Image as ImageIcon,
  Key,
  MapPin,
  Settings,
  Shield,
  StickyNote,
  Tag,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Carousel, type CarouselApi, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import { useQuery } from '@tanstack/react-query';
import { FieldGrid } from '@/components/customers/FieldGrid';
import type { Car } from '@/hooks/useCars';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { cn, safeFormatDate } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { CarStatusBadge } from '../CarStatusBadge';
import { ItpRcaAlerts } from '../ItpRcaBadge';

interface CarInfoTabProps {
  car: Car;
  carSale?: { id: string; status: string; customer?: { first_name?: string; last_name?: string; company_name?: string; customer_type?: string } | null } | null;
  activePipelineDeals?: { id: string; deal_name: string; stage: string }[];
}

export function CarInfoTab({ car, carSale, activePipelineDeals = [] }: CarInfoTabProps) {
  const fmt = useCurrencyFormat();

  // Cover image
  const { data: carImages } = useQuery({
    queryKey: ['car-images', car.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('car_images')
        .select('*')
        .eq('car_id', car.id)
        .order('is_primary', { ascending: false })
        .order('display_order', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!car.id,
  });
  const images = carImages || [];
  const coverUrl = images[0]?.url || car.primary_image_url;

  // Details collapse
  const [detailsExpanded, setDetailsExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(`crm:car_details_expanded:${car.id}`);
      return saved !== null ? saved === 'true' : true;
    } catch { return true; }
  });
  const toggleDetails = () => {
    const next = !detailsExpanded;
    setDetailsExpanded(next);
    try { localStorage.setItem(`crm:car_details_expanded:${car.id}`, String(next)); } catch {}
  };

  // Computed values
  const hasListPrice = car.list_price != null && car.list_price > 0;
  const hasTotalCost = car.total_cost != null && car.total_cost > 0;
  const potentialProfit = hasListPrice && hasTotalCost ? car.list_price! - car.total_cost! : null;
  const profitMargin = potentialProfit != null && hasTotalCost
    ? ((potentialProfit / car.total_cost!) * 100).toFixed(1)
    : null;
  const daysInInventory = (() => {
    const d = car.invoice_date || car.created_at;
    if (!d) return 0;
    return Math.ceil(Math.abs(Date.now() - new Date(d).getTime()) / 86400000);
  })();
  const daysColor = daysInInventory <= 30 ? 'text-green-600' : daysInInventory <= 60 ? 'text-amber-600' : 'text-red-600';

  const conditionLabel = car.vehicle_condition === 'new' ? 'Nou' : car.vehicle_condition === 'used' ? 'Second-hand' : car.vehicle_condition;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
      {/* ── LEFT COLUMN ── */}
      <div className="space-y-5">
        {/* Cover Photo */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={`${car.make} ${car.model}`}
              className="w-full h-64 object-cover rounded-lg"
            />
          ) : (
            <div className="flex flex-col items-center justify-center h-48 text-muted-foreground/40">
              <ImageIcon className="h-12 w-12 mb-2" />
              <p className="text-sm">Nicio imagine disponibilă</p>
            </div>
          )}
          {images.length > 1 && (
            <div className="flex gap-2 mt-3 overflow-x-auto">
              {images.slice(0, 5).map((img, i) => (
                <img
                  key={img.id}
                  src={img.url}
                  alt={`${car.make} ${car.model} ${i + 1}`}
                  className="w-16 h-16 object-cover rounded-md border border-border/60 shrink-0"
                />
              ))}
              {images.length > 5 && (
                <div className="w-16 h-16 rounded-md border border-border/60 bg-muted/30 flex items-center justify-center text-sm text-muted-foreground shrink-0">
                  +{images.length - 5}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Vehicle Details Card (collapsible) */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <CarIcon className="h-4 w-4 text-primary" />
              Detalii Vehicul
            </h3>
            <button
              type="button"
              onClick={toggleDetails}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              {detailsExpanded ? 'Ascunde' : 'Arată'}
              <ChevronDown className={cn('h-3 w-3 transition-transform duration-200', detailsExpanded && 'rotate-180')} />
            </button>
          </div>

          <div
            className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
            style={{ gridTemplateRows: detailsExpanded ? '1fr' : '0fr' }}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="bg-background rounded-md border border-border/60 p-3.5 divide-y divide-border">
                <FieldGrid
                  title="Specificații"
                  collapsible
                  bare
                  defaultExpanded
                  storageKey={`crm:car_specs:${car.id}`}
                  fields={[
                    { label: 'An', value: car.year ? String(car.year) : null },
                    { label: 'Km', value: car.mileage != null ? `${new Intl.NumberFormat('ro-RO').format(car.mileage)} km` : null },
                    { label: 'Combustibil', value: car.fuel_type },
                    { label: 'Transmisie', value: car.transmission === 'automatic' ? 'Automată' : car.transmission === 'manual' ? 'Manuală' : car.transmission },
                    { label: 'Putere', value: car.horsepower ? `${car.horsepower} CP` : null },
                    { label: 'Caroserie', value: car.body_type },
                    { label: 'Tracțiune', value: car.drivetrain },
                    { label: 'Capacitate', value: car.engine_capacity ? `${new Intl.NumberFormat('ro-RO').format(car.engine_capacity)} cmc` : null },
                  ]}
                />
                <FieldGrid
                  title="Identificare"
                  collapsible
                  bare
                  defaultExpanded
                  storageKey={`crm:car_ident:${car.id}`}
                  fields={[
                    { label: 'VIN', value: car.vin, copyable: true },
                    { label: 'Nr. Stoc', value: car.stock_number },
                    { label: 'Condiție', value: conditionLabel },
                    { label: 'Nr. Înmatriculare', value: car.registration_number },
                    { label: 'Serie CIV', value: car.civ_series },
                    { label: 'Nr. Chei', value: car.number_of_keys != null ? String(car.number_of_keys) : null },
                  ]}
                />
                <FieldGrid
                  title="Aspect & Origine"
                  collapsible
                  bare
                  storageKey={`crm:car_aspect:${car.id}`}
                  fields={[
                    { label: 'Exterior', value: car.exterior_color },
                    { label: 'Interior', value: car.interior_color },
                    { label: 'Tip culoare', value: car.color_type },
                    { label: 'Țara', value: car.country_of_origin },
                    { label: 'Furnizor', value: car.supplier },
                    { label: 'Locație', value: car.location },
                  ]}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Top Features (if any) */}
        {(car.features || []).length > 0 && (
          <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
            <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
              <Tag className="h-4 w-4 text-primary" />
              Dotări Principale
            </h3>
            <div className="flex flex-wrap gap-2">
              {(car.features || []).slice(0, 10).map((f) => (
                <Badge key={f} variant="secondary" className="text-xs">{f}</Badge>
              ))}
              {(car.features || []).length > 10 && (
                <Badge variant="outline" className="text-xs text-muted-foreground">
                  +{(car.features || []).length - 10} dotări
                </Badge>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── RIGHT SIDEBAR (360px) ── */}
      <div className="space-y-5">
        {/* Status & Alerte */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Status & Alerte
          </h3>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Status</span>
              <CarStatusBadge status={car.status || 'available'} />
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Condiție</span>
              <span className="text-sm font-medium">{conditionLabel || '—'}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Zile în Stoc</span>
              <span className={cn('text-sm font-bold', daysColor)}>{daysInInventory}</span>
            </div>

            {/* ITP / RCA inline */}
            <div className="pt-2 mt-1 border-t border-border/30">
              <ItpRcaAlerts itpExpiryDate={car.itp_expiry_date} rcaExpiryDate={car.rca_expiry_date} compact />
            </div>

            {/* Active sale */}
            {carSale && (
              <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/30 py-1.5">
                <span className="text-sm text-muted-foreground">Vânzare</span>
                <Link to={`/sales/${carSale.id}`} className="text-sm font-medium text-primary hover:underline flex items-center gap-1">
                  {carSale.status === 'completed' ? 'Finalizată' : 'În curs'}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            )}

            {/* Pipeline deals */}
            {activePipelineDeals.length > 0 && (
              <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/30 py-1.5">
                <span className="text-sm text-muted-foreground">Pipeline</span>
                <Badge variant="outline" className="text-xs">
                  {activePipelineDeals.length} deal{activePipelineDeals.length > 1 ? '-uri' : ''}
                </Badge>
              </div>
            )}
          </div>
        </div>

        {/* Prețuri & Negociere */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-primary" />
            Prețuri & Negociere
          </h3>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Preț Listat</span>
              <span className="text-sm font-bold">{fmt(car.list_price)}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Cost Total</span>
              <span className="text-sm font-medium">{fmt(car.total_cost)}</span>
            </div>
            <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/30 py-1.5">
              <span className="text-sm text-muted-foreground">Marjă Potențială</span>
              <span className={cn(
                'text-sm font-bold',
                potentialProfit != null && potentialProfit >= 0 ? 'text-green-600' : 'text-red-600'
              )}>
                {fmt(potentialProfit)} {profitMargin && `(${profitMargin}%)`}
              </span>
            </div>
            {car.msrp != null && car.msrp > 0 && (
              <div className="flex items-center justify-between py-1.5">
                <span className="text-sm text-muted-foreground">MSRP</span>
                <span className="text-sm font-medium">{fmt(car.msrp)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Note Interne */}
        {(car.notes || car.inspection_notes) && (
          <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <StickyNote className="h-4 w-4 text-primary" />
              Note
            </h3>
            <div className="space-y-3 text-sm">
              {car.notes && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Note interne</p>
                  <p className="whitespace-pre-line break-words">{car.notes}</p>
                </div>
              )}
              {car.inspection_notes && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Observații Inspecție</p>
                  <p className="whitespace-pre-line break-words">{car.inspection_notes}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/components/cars/detail/CarInfoTab.tsx
git commit -m "feat: add CarInfoTab with 2-column layout, vehicle details, status sidebar"
```

---

### Task 3: Update CarDetailPage orchestrator — add Info tab, KPIs, reorder sidebar

**Files:**
- Modify: `src/components/cars/CarDetailPage.tsx`

Changes:
1. Add `info` to VALID_TABS as first item, change default from `gallery` to `info`
2. Reorder SIDEBAR_SECTIONS to put Info first
3. Add `<CarDetailKPIs>` between mobile nav and Tabs (same placement as CustomerDetailKPIs)
4. Add `<TabsContent value="info">` with `<CarInfoTab>`
5. Import new components

- [ ] **Step 1: Update VALID_TABS and default**

Change:
```tsx
const VALID_TABS = ['info', 'gallery', 'specs', 'equipment', 'financials', 'prices', 'documents', 'reservations', 'testdrives', 'tasks', 'service', 'notes', 'activity'];
```

Default: `const activeTab = VALID_TABS.includes(hashTab) ? hashTab : 'info';`

- [ ] **Step 2: Reorder SIDEBAR_SECTIONS**

```tsx
const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'info', label: 'Info', Icon: CarFront },
      { id: 'gallery', label: 'Galerie', Icon: Image },
      { id: 'specs', label: 'Specificații', Icon: Settings },
      { id: 'equipment', label: 'Dotări', Icon: ListChecks },
    ],
  },
  {
    key: 'financiar',
    label: 'Financiar',
    items: [
      { id: 'financials', label: 'Financiar', Icon: DollarSign },
      { id: 'prices', label: 'Istoric Prețuri', Icon: TrendingUp },
      { id: 'documents', label: 'Documente', Icon: FileText },
    ],
  },
  {
    key: 'management',
    label: 'Management',
    items: [
      { id: 'reservations', label: 'Rezervări', Icon: CalendarClock },
      { id: 'testdrives', label: 'Test Drive', Icon: CarFront },
      { id: 'tasks', label: 'Sarcini', Icon: ClipboardList },
      { id: 'service', label: 'Service', Icon: Wrench },
    ],
  },
  {
    key: 'altele',
    label: 'Altele',
    items: [
      { id: 'notes', label: 'Note', Icon: MessageSquare },
      { id: 'activity', label: 'Activitate', Icon: History },
    ],
  },
];
```

- [ ] **Step 3: Add CarDetailKPIs between mobile nav and Tabs**

```tsx
<CarDetailKPIs
  activeTab={activeTab}
  car={car}
  changeTab={changeTab}
/>
```

- [ ] **Step 4: Add info TabsContent**

```tsx
<TabsContent value="info" className={tabCls}>
  <CarInfoTab car={car} carSale={carSale} activePipelineDeals={activePipelineDeals} />
</TabsContent>
```

- [ ] **Step 5: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 6: Verify in browser** — open a car page, confirm Info tab is default with KPIs + 2-column layout

- [ ] **Step 7: Commit**

```bash
git add src/components/cars/CarDetailPage.tsx
git commit -m "feat: add Info tab as default, contextual KPIs, reorder sidebar"
```

---

### Task 4: Apply gradient card design on ALL tab components

**Files:** All 12 tab components in `src/components/cars/detail/`

Every tab component that currently uses `<Card>` or plain `<div>` containers needs to switch to:
```
rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5
```

With card headers:
```tsx
<h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
  <Icon className="h-4 w-4 text-primary" />
  Title
</h3>
```

- [ ] **Step 1: Update CarSpecsTab.tsx** — replace `<Card>` wrappers with gradient div, update headers

- [ ] **Step 2: Update CarFinancialsTab.tsx** — replace Card wrappers with gradient div

- [ ] **Step 3: Update CarGalleryTab.tsx** — wrap in gradient card

- [ ] **Step 4: Update CarNotesTab.tsx** — wrap in gradient card with header

- [ ] **Step 5: Update CarServiceTab.tsx** — replace Card wrappers with gradient div

- [ ] **Step 6: Update CarTasksTab.tsx** — replace Card wrappers with gradient div

- [ ] **Step 7: Update CarTestDrivesTab.tsx** — replace Card wrappers with gradient div

- [ ] **Step 8: Update CarReservationsTab.tsx** — replace Card wrappers with gradient div

- [ ] **Step 9: Update CarPricesTab.tsx** — wrap in gradient card

- [ ] **Step 10: Update CarDocumentsTab.tsx** — wrap in gradient card

- [ ] **Step 11: Update CarActivityTab.tsx** — replace Card with gradient div

- [ ] **Step 12: Update CarEquipmentDetailTab.tsx** — replace Card wrappers with gradient div

- [ ] **Step 13: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 14: Verify in browser** — check each tab has consistent card design

- [ ] **Step 15: Commit**

```bash
git add src/components/cars/detail/
git commit -m "design: apply gradient card styling on all car detail tab components"
```

---

### Task 5: Rename "Observații" to "Note" in sidebar

**Files:**
- Modify: `src/components/cars/CarDetailPage.tsx` — sidebar section already updated in Task 3

This is already handled in Task 3's sidebar reorder. Verify the label says "Note" not "Observații".

- [ ] **Step 1: Verify sidebar label is "Note"** — already done in Task 3

- [ ] **Step 2: Commit** — included in Task 3 commit

---

### Task 6: Final verification and cleanup

- [ ] **Step 1: Run TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 2: Run Biome format**

```bash
npx @biomejs/biome format --write src/components/cars/detail/ src/components/cars/CarDetailPage.tsx
```

- [ ] **Step 3: Browser verification** — test all tabs, KPIs, responsive behavior

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "refactor: CarDetailPage design overhaul complete — Info tab, KPIs, gradient cards"
```

---

## Key Constraints

1. **Card design MUST match CustomerDetailsPage** — `rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5`
2. **KPI component MUST match CustomerDetailKPIs** — same grid, same Card/CardContent, same color presets
3. **Info tab default** — not gallery
4. **FieldGrid reuse** — import from `@/components/customers/FieldGrid` for vehicle details
5. **Romanian UI text** throughout
6. **No right 360px sidebar on non-info tabs** — only Info tab has the 2-column layout
7. **Props interface unchanged** — CarDetailPageRoute.tsx not modified
