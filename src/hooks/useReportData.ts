import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useCurrency } from '@/contexts/CurrencyContext';
import { EMPTY_FILTERS, type ReportFilters } from '@/features/reports/schema';
import { useAuth } from '@/hooks/useAuth';
import type { Car } from '@/hooks/useCars';
import type { Contract } from '@/hooks/useContracts';
import type { Customer } from '@/hooks/useCustomers';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';
import { supabase } from '@/integrations/supabase/client';
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';
import { toRon } from '@/lib/money';
import { costulVanzarii } from '@/lib/money/costulVanzarii';
import { randInLei, sumaRandurilorInLei } from '@/lib/money/randCuMoneda';
import { queryKeys } from '@/lib/queryKeys';
import { daysAgo, daysBetween, fmt, inDateRange, LIMIT_CAP, warnIfCapped } from '@/lib/reportUtils';

/**
 * TOATE sumele din rapoartele de mai jos sunt în LEI.
 *
 * Motivul e că se amestecau. Costurile mașinii se introduc în lei
 * (`cars.price_ron` + `cost_*` → `total_cost`, coloană GENERATED), iar prețul de
 * vânzare în euro (`cars.list_price`, eticheta din formular: „Preț Vânzare
 * (EUR)"). Marja se calcula ca `list_price - total_cost` — o scădere între două
 * unități — în nouă locuri din fișierul ăsta. Cel mai costisitor era scorul de
 * risc: `margin < 0` dădea punctaj maxim de risc, așa că o mașină de 18.500 €
 * cu 90.000 lei cost ieșea „risc critic" deși marja ei reală era pozitivă
 * (18.500 € ≈ 96.844 lei ⇒ +6.844 lei).
 *
 * Hook-ul nici nu avea acces la curs — niciun `useCurrency` — deci era
 * STRUCTURAL incapabil să convertească. Acum îl are, iar euro se aduce în lei
 * înainte de orice scădere.
 *
 * Câmpurile în lei poartă sufixul `Ron` în nume, ca unitatea să nu mai depindă
 * de memoria cuiva. Unde cursul lipsește, marja e `null` și se afișează „—",
 * nu zero: o marjă calculată cu curs greșit arată exact ca una corectă.
 */

/**
 * Marja unei mașini, sau `null` când nu se poate ști.
 *
 * `cars.total_cost` e GENERATED cu `COALESCE(price_ron, 0) + …`, deci o mașină
 * căreia nu i s-a completat prețul de achiziție are cost **zero**, nu „lipsă".
 * Scăzând zero, raportul arăta marjă egală cu prețul întreg și „100%" — adică
 * profit total pe o mașină al cărei cost pur și simplu nu fusese introdus.
 * Prețul de achiziție e câmp obligatoriu în formular, deci zero înseamnă date
 * incomplete, nu o mașină primită gratis.
 *
 * Aceeași alegere o face deja `useFinancialReport` (RAPO-Q12), care scoate din
 * cohortă contractele fără cost calculabil în loc să le treacă drept profit.
 */
/**
 * Cursul la care se raportează un contract: cel ÎNGHEȚAT la generare, dacă
 * există, altfel cel de azi.
 *
 * Fără el, aceeași vânzare încheiată acum șase luni raporta altă marjă în
 * fiecare zi, pe măsură ce se mișca cursul — deși în realitate nu se schimbase
 * nimic. `fx_rate_at_signing` e cursul BNR de la data documentului; NU se
 * folosește `lei_rate_used`, care e cursul comercial tipărit pe hârtie și poate
 * conține adaos (BNR+1%) sau o valoare negociată.
 *
 * Contractele de dinaintea coloanei (2026-07-27) n-au curs îngheţat și cad pe
 * cel curent — comportamentul de până acum, nu o regresie.
 */
function cursulContractului(
  // Câmpul e OBLIGATORIU în tip, nu opțional: altfel semnătura ar accepta și un
  // obiect care nu-l are, iar `undefined` ar cădea tăcut pe cursul de azi
  // pentru toate contractele. Așa, compilatorul verifică efectiv că
  // interogarea îl aduce.
  contract: { fx_rate_at_signing: number | null },
  cursAzi: number
): number {
  return contract.fx_rate_at_signing ?? cursAzi;
}

function marjaSauNimic(listPriceRon: number | null, totalCostRon: number): number | null {
  if (listPriceRon == null) return null;
  if (!(totalCostRon > 0)) return null;
  return listPriceRon - totalCostRon;
}

// Re-export the types so existing consumers (`@/hooks/useReportData`) keep
// working — schema.ts is the source of truth, this file is the data layer.
export { EMPTY_FILTERS, type ReportFilters } from '@/features/reports/schema';

/**
 * Wraps the caller-supplied filters with role-based scoping. When the
 * authenticated user has role 'agent', force `agentIds = [profile.id]` so
 * every Rapoarte query reads as "only mine", regardless of UI state. Owner
 * and saas_admin keep whatever the user picked.
 */
export const useRoleScopedFilters = (filters: ReportFilters): ReportFilters => {
  const { profile, role } = useAuth();
  return useMemo(() => {
    if (role === 'agent' && profile?.id) {
      return { ...filters, agentIds: [profile.id] };
    }
    return filters;
  }, [filters, role, profile?.id]);
};

// ---------- shared fetch hooks ----------

type ContractWithCar = Omit<Contract, 'car'> & {
  car?: {
    id: string;
    make: string;
    model: string;
    year: number;
    total_cost: number | null;
    list_price: number | null;
  };
};

export const useAllCars = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-cars', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('cars')
        .select('*')
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .limit(LIMIT_CAP);
      if (error) throw error;
      warnIfCapped('cars', data);
      return data as Car[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

const useSignedContracts = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-contracts', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('contracts')
        .select(`
          *,
          car:cars!contracts_car_id_fkey(id, make, model, year, total_cost, list_price)
        `)
        .eq('dealership_id', dealershipId)
        .eq('status', 'signed')
        // Doar documentele care SUNT o vânzare. Fără filtrul ăsta, orice
        // document marcat „Semnat" intra în venit cu prețul lui întreg — iar
        // un pachet cadru + Anexa 1 numără aceeași tranzacție de DOUĂ ori,
        // fiindcă anexa moștenește prețul contractului.
        //
        // Măsurat pe date reale (2026-07-27, într-o tranzacție dată apoi
        // rollback): o singură vânzare de 21.900 se raporta ca 58.800 — anexa
        // ei plus o ofertă nelegată — și ca 3 „vânzări" în loc de 1, deci și
        // `avgDealSize` ieșea greșit.
        //
        // Expunerea la momentul reparării: ZERO contracte semnate în bază. De
        // asta se repară acum — peste șase luni ar fi fost pe date murdare.
        // Aceeași listă o folosesc deja `useCars` și `useSaleStatusFlow`, iar
        // RPC-ul `get_monthly_sales` filtrează pe aceleași două tipuri, deci
        // graficul lunar și tabelele client-side ajung în sfârșit pe aceeași
        // cohortă.
        .in('document_type', SALES_CONTRACT_TYPES)
        .is('deleted_at', null)
        .limit(LIMIT_CAP);
      if (error) throw error;
      warnIfCapped('contracts', data);
      return data as ContractWithCar[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

const useAllCustomers = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-customers', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .limit(LIMIT_CAP);
      if (error) throw error;
      warnIfCapped('customers', data);
      return data as Customer[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

export const useProfiles = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-profiles', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url')
        .eq('dealership_id', dealershipId)
        .eq('is_active', true);
      if (error) throw error;
      return data as { id: string; full_name: string; avatar_url: string | null }[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

const usePipelineDeals = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-pipeline', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('sales_pipeline')
        .select('*')
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .limit(LIMIT_CAP);
      if (error) throw error;
      warnIfCapped('sales_pipeline', data);
      return data;
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

// ---------- RPC HOOKS ----------

export interface MonthlySalesPoint {
  month: string;
  totalSales: number;
  totalRevenue: number;
}

export const useMonthlySalesRPC = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-monthly-sales-rpc', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase.rpc('get_monthly_sales', {
        p_dealership_id: dealershipId,
      });
      if (error) throw error;
      return (data || []).map((d) => ({
        month: new Date(`${d.month_label}-01`).toLocaleDateString('ro-RO', {
          month: 'short',
          year: '2-digit',
        }),
        totalSales: d.total_sales || 0,
        totalRevenue: d.total_revenue || 0,
      })) as MonthlySalesPoint[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

export interface TopBrand {
  brand: string;
  count: number;
}

export const useTopBrandsRPC = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-top-brands-rpc', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase.rpc('get_top_brands_sold', {
        p_dealership_id: dealershipId,
      });
      if (error) throw error;
      return (data || []).map((d: { brand: string; sold_count: number }) => ({
        brand: d.brand || 'Necunoscut',
        count: d.sold_count || 0,
      })) as TopBrand[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

// ---------- UNIQUE BRANDS (for filter) ----------

export const useUniqueBrands = () => {
  const carsQ = useAllCars();
  return useMemo(() => {
    const brands = new Set<string>();
    (carsQ.data || []).forEach((c) => {
      if (c.make) brands.add(c.make);
    });
    return Array.from(brands).sort();
  }, [carsQ.data]);
};

// ---------- INVENTORY REPORT ----------

export interface AgeDistribution {
  range: string;
  count: number;
  value: number;
}

export interface CarCostRow {
  id: string;
  make: string;
  model: string;
  year: number;
  stockNumber: string;
  totalCostRon: number;
  /** `cars.list_price` (euro) adus în lei la cursul zilei. */
  listPriceRon: number | null;
  /** `null` când lipsește prețul sau cursul — se afișează „—", nu zero. */
  marginRon: number | null;
  marginPct: number | null;
  daysInStock: number;
  costTransport: number;
  costReconditioning: number;
  costDetailing: number;
  costTires: number;
  costMaintenance: number;
  costBuyerCommission: number;
  costAdPlatform: number;
  costTv: number;
  costRar: number;
  costTempPlates: number;
  costRca: number;
  costWarranty: number;
  costSaleCommission: number;
  costOther2: number;
  costOther3: number;
}

export interface RotationKpi {
  label: string;
  avgDays: number;
  count: number;
}

export interface AgingLoss {
  id: string;
  make: string;
  model: string;
  year: number;
  stockNumber: string;
  daysInStock: number;
  totalCostRon: number;
  listPriceRon: number | null;
  initialMarginRon: number | null;
  currentEstimatedValueRon: number | null;
  currentMarginRon: number | null;
  marginLossRon: number | null;
  marginLossPct: number | null;
  lossRon: number | null;
}

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface CarAtRisk {
  carId: string;
  carLabel: string;
  riskScore: number;
  riskLevel: RiskLevel;
  ageScore: number;
  priceScore: number;
  marginScore: number;
  daysInStock: number;
  listPriceRon: number | null;
  totalCostRon: number;
  marginRon: number | null;
}

export interface RotationBySource {
  source: string;
  avgDays: number;
  count: number;
}

export const useInventoryReport = (filters: ReportFilters = EMPTY_FILTERS) => {
  const effectiveFilters = useRoleScopedFilters(filters);
  const carsQ = useAllCars();
  const customersQ = useAllCustomers();
  const { exchangeRate } = useCurrency();
  const allCars = carsQ.data || [];
  const allCustomers = customersQ.data || [];

  const data = useMemo(() => {
    let cars = allCars;
    if (effectiveFilters.brands.length > 0)
      cars = cars.filter((c) => effectiveFilters.brands.includes(c.make));

    const available = cars.filter((c) => c.status === 'available');
    const sold = cars.filter((c) => c.status === 'sold');

    // Apply date range to sold cars (sold_at)
    const filteredSold =
      effectiveFilters.from || effectiveFilters.to
        ? sold.filter((c) => inDateRange(c.sold_at, effectiveFilters.from, effectiveFilters.to))
        : sold;

    // 1. Age distribution (available only)
    const ageBuckets: [string, number, number][] = [
      ['0-30 zile', 0, 30],
      ['31-60 zile', 31, 60],
      ['61-90 zile', 61, 90],
      ['91-120 zile', 91, 120],
      ['120+ zile', 121, Infinity],
    ];
    const ageDistribution: AgeDistribution[] = ageBuckets.map(([range, min, max]) => {
      const matching = available.filter((c) => {
        const stockDate = c.invoice_date;
        if (!stockDate) return false;
        const d = daysAgo(stockDate);
        return d >= min && d <= max;
      });
      return {
        range,
        count: matching.length,
        value: matching.reduce((s, c) => s + (c.total_cost || 0), 0),
      };
    });

    // 2. Cost per unit (all filtered cars)
    const costRows: CarCostRow[] = cars.map((c) => {
      const totalCostRon = c.total_cost || 0;
      // `list_price` e în EURO, `total_cost` în LEI. Conversia trebuie să se
      // întâmple ÎNAINTE de scădere, altfel „marja" e diferența dintre unități.
      const listPriceRon = toRon(c.list_price, 'EUR', exchangeRate);
      const marginRon = marjaSauNimic(listPriceRon, totalCostRon);
      return {
        id: c.id,
        make: c.make || '',
        model: c.model || '',
        year: c.year || 0,
        stockNumber: c.stock_number || '',
        totalCostRon,
        listPriceRon,
        marginRon,
        marginPct:
          marginRon != null && listPriceRon != null && listPriceRon > 0
            ? fmt((marginRon / listPriceRon) * 100)
            : null,
        daysInStock: c.invoice_date
          ? c.sold_at
            ? daysBetween(c.invoice_date!, c.sold_at)
            : daysAgo(c.invoice_date!)
          : 0,
        costTransport: c.cost_transport || 0,
        costReconditioning: c.cost_reconditioning || 0,
        costDetailing: c.cost_detailing || 0,
        costTires: c.cost_tires || 0,
        costMaintenance: c.cost_maintenance || 0,
        costBuyerCommission: c.cost_buyer_commission || 0,
        costAdPlatform: c.cost_ad_platform || 0,
        costTv: c.cost_tv || 0,
        costRar: c.cost_rar || 0,
        costTempPlates: c.cost_temp_plates || 0,
        costRca: c.cost_rca || 0,
        costWarranty: c.cost_warranty || 0,
        costSaleCommission: c.cost_sale_commission || 0,
        costOther2: c.cost_other_2 || 0,
        costOther3: c.cost_other_3 || 0,
      };
    });

    // 3. Total stock cost breakdown
    const totalStockCost = available.reduce((s, c) => s + (c.total_cost || 0), 0);
    const sumField = (field: keyof (typeof available)[0]) =>
      available.reduce((s, c) => s + (Number(c[field]) || 0), 0);
    const totalTransport = sumField('cost_transport');
    const totalReconditioning = sumField('cost_reconditioning');
    const totalDetailing = sumField('cost_detailing');
    const totalTires = sumField('cost_tires');
    const totalMaintenance = sumField('cost_maintenance');
    const totalOther = sumField('cost_other');
    const totalBuyerComm = sumField('cost_buyer_commission');
    const totalAdPlatform = sumField('cost_ad_platform');
    const totalTv = sumField('cost_tv');
    const totalRar = sumField('cost_rar');
    const totalTempPlates = sumField('cost_temp_plates');
    const totalRca = sumField('cost_rca');
    const totalWarranty = sumField('cost_warranty');
    const totalSaleComm = sumField('cost_sale_commission');
    const totalOther2 = sumField('cost_other_2');
    const totalOther3 = sumField('cost_other_3');
    const allExtraCosts =
      totalTransport +
      totalReconditioning +
      totalDetailing +
      totalTires +
      totalMaintenance +
      totalOther +
      totalBuyerComm +
      totalAdPlatform +
      totalTv +
      totalRar +
      totalTempPlates +
      totalRca +
      totalWarranty +
      totalSaleComm +
      totalOther2 +
      totalOther3;
    const costBreakdown = [
      { name: 'Transport', value: totalTransport },
      { name: 'Recondiționare', value: totalReconditioning },
      { name: 'Detailing', value: totalDetailing },
      { name: 'Anvelope', value: totalTires },
      { name: 'Mentenanță', value: totalMaintenance },
      { name: 'Alte Costuri', value: totalOther + totalOther2 + totalOther3 },
      { name: 'Comision Achizitor', value: totalBuyerComm },
      { name: 'Publicare Anunț', value: totalAdPlatform },
      { name: 'Cost T/V', value: totalTv },
      { name: 'RAR', value: totalRar },
      { name: 'Numere Provizorii', value: totalTempPlates },
      { name: 'RCA', value: totalRca },
      { name: 'Garanție Auto', value: totalWarranty },
      { name: 'Comision Vânzare', value: totalSaleComm },
      { name: 'Achiziție (rest)', value: Math.max(0, totalStockCost - allExtraCosts) },
    ].filter((item) => item.value > 0);

    // Stock rotation
    const soldWithDates = filteredSold.filter((c) => c.invoice_date && c.sold_at);
    const avgDaysToSell =
      soldWithDates.length > 0
        ? fmt(
            soldWithDates.reduce((s, c) => s + daysBetween(c.invoice_date!, c.sold_at!), 0) /
              soldWithDates.length
          )
        : 0;

    // Monthly rotation data (last 6 months)
    const now = new Date();
    const monthlyRotation = Array.from({ length: 6 }, (_, i) => {
      const month = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const monthEnd = new Date(
        now.getFullYear(),
        now.getMonth() - (5 - i) + 1,
        0,
        23,
        59,
        59,
        999
      );
      const monthLabel = month.toLocaleDateString('ro-RO', { month: 'short', year: '2-digit' });
      const monthSold = filteredSold.filter((c) => {
        if (!c.sold_at) return false;
        const d = new Date(c.sold_at);
        return d >= month && d <= monthEnd;
      });
      const monthSoldWithDates = monthSold.filter((c) => c.invoice_date);
      const avgDays =
        monthSoldWithDates.length > 0
          ? fmt(
              monthSoldWithDates.reduce((s, c) => s + daysBetween(c.invoice_date!, c.sold_at!), 0) /
                monthSoldWithDates.length
            )
          : 0;
      return { month: monthLabel, sold: monthSold.length, avgDays };
    });

    // KPI rotation per brand/model
    const byBrand = new Map<string, number[]>();
    const byModel = new Map<string, number[]>();
    // RAPO-P3: previous version built each bucket via `set(key, [...existing, x])`
    // which copies the entire bucket per row → O(n²) over the sold-car set.
    // Retrieve-or-create-then-push is O(n).
    soldWithDates.forEach((c) => {
      const days = daysBetween(c.invoice_date!, c.sold_at!);
      const brand = c.make || 'Necunoscut';
      const model = `${c.make} ${c.model}`;
      let brandArr = byBrand.get(brand);
      if (!brandArr) {
        brandArr = [];
        byBrand.set(brand, brandArr);
      }
      brandArr.push(days);
      let modelArr = byModel.get(model);
      if (!modelArr) {
        modelArr = [];
        byModel.set(model, modelArr);
      }
      modelArr.push(days);
    });

    const rotationByBrand: RotationKpi[] = Array.from(byBrand.entries())
      .filter(([, days]) => days.length > 0)
      .map(([label, days]) => ({
        label,
        avgDays: fmt(days.reduce((a, b) => a + b, 0) / days.length),
        count: days.length,
      }))
      .sort((a, b) => a.avgDays - b.avgDays);

    const rotationByModel: RotationKpi[] = Array.from(byModel.entries())
      .filter(([, days]) => days.length > 0)
      .map(([label, days]) => ({
        label,
        avgDays: fmt(days.reduce((a, b) => a + b, 0) / days.length),
        count: days.length,
      }))
      .sort((a, b) => a.avgDays - b.avgDays);

    // Rotation per lead source (join sold cars -> customer via sold_to -> lead_source)
    const customerMap = new Map(allCustomers.map((c) => [c.id, c]));
    const bySource = new Map<string, number[]>();
    // RAPO-P3: same retrieve-or-create-then-push pattern (see byBrand above).
    soldWithDates.forEach((c) => {
      const days = daysBetween(c.invoice_date!, c.sold_at!);
      const customer = c.sold_to ? customerMap.get(c.sold_to) : null;
      const source = customer?.lead_source || 'necunoscut';
      let sourceArr = bySource.get(source);
      if (!sourceArr) {
        sourceArr = [];
        bySource.set(source, sourceArr);
      }
      sourceArr.push(days);
    });

    const SOURCE_LABELS: Record<string, string> = {
      website: 'Website',
      referral: 'Recomandare',
      social_media: 'Social Media',
      walk_in: 'Walk-in',
      phone: 'Telefon',
      autovit: 'Autovit',
      olx: 'OLX',
      facebook_marketplace: 'Facebook Marketplace',
      other: 'Altele',
      necunoscut: 'Necunoscut',
    };

    const rotationBySource: RotationBySource[] = Array.from(bySource.entries())
      .filter(([, days]) => days.length > 0)
      .map(([source, days]) => ({
        source: SOURCE_LABELS[source] || source,
        avgDays: fmt(days.reduce((a, b) => a + b, 0) / days.length),
        count: days.length,
      }))
      .sort((a, b) => a.avgDays - b.avgDays);

    // Aging losses (>120 days)
    const agingCars: AgingLoss[] = available
      .filter((c) => c.invoice_date && daysAgo(c.invoice_date!) > 120)
      .map((c) => {
        const days = daysAgo(c.invoice_date!);
        const totalCostRon = c.total_cost || 0;
        // Prețul vine în euro, costul în lei — se aduc în aceeași unitate întâi.
        const listPriceRon = toRon(c.list_price, 'EUR', exchangeRate);
        const monthsOver4 = Math.max(0, (days - 120) / 30);
        const depreciatedPriceRon =
          listPriceRon == null ? null : listPriceRon * 0.95 ** monthsOver4;
        const initialMarginRon = marjaSauNimic(listPriceRon, totalCostRon);
        const currentMarginRon = marjaSauNimic(depreciatedPriceRon, totalCostRon);
        const marginLossRon =
          initialMarginRon == null || currentMarginRon == null
            ? null
            : initialMarginRon - currentMarginRon;
        return {
          id: c.id,
          make: c.make || '',
          model: c.model || '',
          year: c.year || 0,
          stockNumber: c.stock_number || '',
          daysInStock: days,
          totalCostRon,
          listPriceRon: listPriceRon == null ? null : fmt(listPriceRon),
          initialMarginRon: initialMarginRon == null ? null : fmt(initialMarginRon),
          currentEstimatedValueRon: depreciatedPriceRon == null ? null : fmt(depreciatedPriceRon),
          currentMarginRon: currentMarginRon == null ? null : fmt(currentMarginRon),
          marginLossRon: marginLossRon == null ? null : fmt(marginLossRon),
          marginLossPct:
            marginLossRon != null && initialMarginRon != null && initialMarginRon > 0
              ? fmt((marginLossRon / initialMarginRon) * 100)
              : null,
          lossRon: marginLossRon == null ? null : fmt(marginLossRon),
        };
      })
      .sort((a, b) => b.daysInStock - a.daysInStock);

    // Risk scoring for available cars
    const carsAtRisk: CarAtRisk[] = available
      .map((c) => {
        const days = c.invoice_date ? daysAgo(c.invoice_date!) : 0;
        const totalCostRon = c.total_cost || 0;
        // Prețul rămâne și în euro: comparația cu MSRP e euro-cu-euro, deci un
        // raport fără unitate. Dacă s-ar converti doar unul dintre termeni, un
        // scor care e corect azi s-ar strica.
        const listPriceEur = c.list_price || 0;
        const listPriceRon = toRon(c.list_price, 'EUR', exchangeRate);
        const marginRon = marjaSauNimic(listPriceRon, totalCostRon);
        const marginPct =
          marginRon != null && listPriceRon != null && listPriceRon > 0
            ? (marginRon / listPriceRon) * 100
            : null;

        // Age score (40% weight): 0-30=0, 31-60=15, 61-90=30, 91-120=60, 120+=100
        let ageScore = 0;
        if (days > 120) ageScore = 100;
        else if (days > 90) ageScore = 60;
        else if (days > 60) ageScore = 30;
        else if (days > 30) ageScore = 15;

        // Price vs Market score (30% weight) — ambele în EURO, raport fără unitate
        let priceScore = 40; // default when no msrp
        const msrp = (c as Record<string, unknown>).msrp as number | null; // TODO: add msrp to Car type
        if (msrp && msrp > 0) {
          if (listPriceEur > msrp * 1.1) priceScore = 80;
          else
            priceScore = Math.round(
              Math.max(0, Math.min(80, ((listPriceEur / msrp - 0.9) / 0.2) * 80))
            );
        }

        // Margin pressure score (30% weight)
        //
        // Aici se vedea cel mai scump amestecul de unități: `margin < 0` dădea
        // punctaj MAXIM de risc, iar marja era euro minus lei, deci aproape
        // orice mașină cu costuri normale ieșea „sub zero". Mașini profitabile
        // erau raportate drept risc critic. Acum ambii termeni sunt în lei.
        //
        // Fără preț sau fără curs nu se penalizează nimic — lipsa unei date nu e
        // o veste proastă despre mașină.
        let marginScore = 0;
        if (marginRon == null || marginPct == null) marginScore = 0;
        else if (marginRon < 0) marginScore = 100;
        else if (marginPct < 5) marginScore = 70;
        else if (marginPct < 10) marginScore = 40;

        const riskScore = Math.round(ageScore * 0.4 + priceScore * 0.3 + marginScore * 0.3);
        const riskLevel: RiskLevel =
          riskScore >= 80
            ? 'critical'
            : riskScore >= 60
              ? 'high'
              : riskScore >= 40
                ? 'medium'
                : 'low';

        return {
          carId: c.id,
          carLabel: `${c.make || ''} ${c.model || ''} ${c.year || ''}`.trim(),
          riskScore,
          riskLevel,
          ageScore,
          priceScore,
          marginScore,
          daysInStock: days,
          listPriceRon: listPriceRon == null ? null : fmt(listPriceRon),
          totalCostRon,
          marginRon: marginRon == null ? null : fmt(marginRon),
        };
      })
      .filter((c) => c.riskScore >= 30)
      .sort((a, b) => b.riskScore - a.riskScore);

    return {
      ageDistribution,
      costRows,
      totalStockCost,
      costBreakdown,
      avgDaysToSell,
      monthlyRotation,
      rotationByBrand,
      rotationByModel,
      rotationBySource,
      agingCars,
      carsAtRisk,
      availableCount: available.length,
      soldCount: filteredSold.length,
    };
  }, [
    allCars,
    allCustomers,
    effectiveFilters.from,
    effectiveFilters.to,
    effectiveFilters.brands,
    exchangeRate,
  ]);

  return { ...data, isLoading: carsQ.isLoading || customersQ.isLoading };
};

// ---------- SALES REPORT ----------

export interface AgentSales {
  agentId: string;
  agentName: string;
  salesCount: number;
  totalRevenue: number;
  totalMargin: number;
  avgMargin: number;
  marginPct: number;
  avgDiscount: number;
  avgDiscountPct: number;
  discountImpact: number;
}

export interface SaleMarginRow {
  contractId: string;
  carLabel: string;
  /** `contracts.sale_price` (euro) adus în lei. */
  salePriceRon: number | null;
  /**
   * `contracts.cost_at_signing` — deja în lei. `null` când nu se poate ști (nici
   * poza de la semnare, nici costul mașinii). Nu se înlocuiește cu zero: zero
   * ar face marja egală cu tot prețul de vânzare.
   */
  totalCostRon: number | null;
  marginRon: number | null;
  marginPct: number | null;
}

export const useSalesReport = (filters: ReportFilters = EMPTY_FILTERS) => {
  const effectiveFilters = useRoleScopedFilters(filters);
  const contractsQ = useSignedContracts();
  const profilesQ = useProfiles();
  const { exchangeRate } = useCurrency();
  const allContracts = contractsQ.data || [];
  const profiles = profilesQ.data || [];

  const data = useMemo(() => {
    const profileMap = new Map(profiles.map((p) => [p.id, p.full_name || 'Agent']));

    let contracts = allContracts;
    if (effectiveFilters.from || effectiveFilters.to) {
      contracts = contracts.filter((c) =>
        inDateRange(c.signed_date, effectiveFilters.from, effectiveFilters.to)
      );
    }
    if (effectiveFilters.agentIds.length > 0) {
      contracts = contracts.filter(
        (c) => c.created_by && effectiveFilters.agentIds.includes(c.created_by)
      );
    }
    if (effectiveFilters.brands.length > 0) {
      contracts = contracts.filter(
        (c) => c.car?.make && effectiveFilters.brands.includes(c.car.make)
      );
    }
    // Single cohort: drop contracts whose car FK is missing (orphaned/deleted car).
    // Keeps marginRows (per-car table) and agentSales (per-agent rollup) on the
    // same set so totals reconcile across the page — no "agent has 10 sales but
    // only 8 cars in margin table" inconsistency.
    contracts = contracts.filter((c) => c.car);

    // Margin per sold car
    const marginRows: SaleMarginRow[] = contracts
      .map((c) => {
        // `sale_price` e în EURO, `cost_at_signing` e poza lui `total_cost`,
        // deci în LEI. Se aduc în aceeași unitate înainte de scădere.
        const salePriceRon = toRon(c.sale_price, 'EUR', cursulContractului(c, exchangeRate));
        // Cost necunoscut ⇒ marjă necunoscută. Înainte `?? 0` o făcea egală cu
        // tot prețul, deci vânzarea despre care se știa cel mai puțin ieșea cea
        // mai profitabilă.
        const { ron: totalCostRon } = costulVanzarii(c);
        const marginRon =
          salePriceRon == null || totalCostRon == null ? null : salePriceRon - totalCostRon;
        return {
          contractId: c.id,
          carLabel: `${c.car?.make} ${c.car?.model} ${c.car?.year}`,
          salePriceRon,
          totalCostRon,
          marginRon,
          marginPct:
            marginRon != null && salePriceRon != null && salePriceRon > 0
              ? fmt((marginRon / salePriceRon) * 100)
              : null,
        };
      })
      // Rândurile fără marjă calculabilă merg la coadă, nu se amestecă printre
      // cele reale ca și cum ar avea marjă zero.
      .sort(
        (a, b) =>
          (b.marginRon ?? Number.NEGATIVE_INFINITY) - (a.marginRon ?? Number.NEGATIVE_INFINITY)
      );

    // Per-agent stats
    const agentMap = new Map<
      string,
      {
        sales: number;
        revenue: number;
        margin: number;
        discounts: number[];
        totalListPriceAtDiscount: number; // sum of list prices on discounted sales — basis for weighted % calc
      }
    >();
    contracts.forEach((c) => {
      const agentId = c.created_by || 'unknown';
      const entry = agentMap.get(agentId) || {
        sales: 0,
        revenue: 0,
        margin: 0,
        discounts: [],
        totalListPriceAtDiscount: 0,
      };
      entry.sales++;
      const salePriceRon = toRon(c.sale_price, 'EUR', cursulContractului(c, exchangeRate));
      const costRon = costulVanzarii(c).ron;
      // Vânzarea fără curs nu poate intra în rulaj: ar aduna euro peste lei.
      // Rulajul se știe și fără cost; marja, nu — deci ea sare separat.
      if (salePriceRon != null) {
        entry.revenue += salePriceRon;
        if (costRon != null) entry.margin += salePriceRon - costRon;
      }

      // Reducerea se calculează în EURO, unde e definită: preț de listă și preț
      // de vânzare sunt ambele în euro, deci scăderea e corectă fără conversie.
      // Se aduce în lei doar la final, ca să stea lângă rulaj și marjă.
      const listPriceEur = c.list_price_at_signing ?? c.car?.list_price ?? 0;
      if (listPriceEur > 0 && c.sale_price && c.sale_price < listPriceEur) {
        // Cursul CONTRACTULUI, nu cel de azi — la fel ca rulajul de mai sus.
        // Erau doi curși diferiți în același `if`: rulajul îngheţat la semnare,
        // reducerea recalculată în fiecare dimineață. Raportul „impact reduceri"
        // se mișca singur peste noapte, pe contracte încheiate demult.
        const cursul = cursulContractului(c, exchangeRate);
        const discountRon = toRon(listPriceEur - c.sale_price, 'EUR', cursul);
        const listPriceRon = toRon(listPriceEur, 'EUR', cursul);
        // Amândoi termenii în lei: `avgDiscountPct` e Σreducere / Σpreț-listă,
        // iar un raport între unități diferite ar fi la fel de fals ca scăderea.
        if (discountRon != null && listPriceRon != null) {
          entry.discounts.push(discountRon);
          entry.totalListPriceAtDiscount += listPriceRon;
        }
      }
      agentMap.set(agentId, entry);
    });

    const agentSales: AgentSales[] = Array.from(agentMap.entries()).map(([agentId, d]) => {
      const totalDiscount = d.discounts.reduce((a, b) => a + b, 0);
      return {
        agentId,
        agentName: profileMap.get(agentId) || 'Necunoscut',
        salesCount: d.sales,
        totalRevenue: d.revenue,
        totalMargin: fmt(d.margin),
        avgMargin: d.sales > 0 ? fmt(d.margin / d.sales) : 0,
        marginPct: d.revenue > 0 ? fmt((d.margin / d.revenue) * 100) : 0,
        avgDiscount: d.discounts.length > 0 ? fmt(totalDiscount / d.discounts.length) : 0,
        // Weighted average: Σdiscount / ΣlistPrice × 100. Avoids the high-%
        // bias of arithmetic mean — a 50% discount on a 5k car no longer
        // outweighs a 5% discount on a 100k car the way the old mean did.
        avgDiscountPct:
          d.totalListPriceAtDiscount > 0
            ? fmt((totalDiscount / d.totalListPriceAtDiscount) * 100)
            : 0,
        discountImpact: fmt(totalDiscount),
      };
    });

    return { marginRows, agentSales };
  }, [
    allContracts,
    profiles,
    effectiveFilters.from,
    effectiveFilters.to,
    effectiveFilters.agentIds,
    effectiveFilters.brands,
    exchangeRate,
  ]);

  return { ...data, isLoading: contractsQ.isLoading || profilesQ.isLoading };
};

// ---------- LEAD REPORT ----------

export interface LeadSourcePerf {
  source: string;
  total: number;
  converted: number;
  rate: number;
}

export interface AgentConversion {
  agentId: string;
  agentName: string;
  total: number;
  converted: number;
  rate: number;
}

export const useLeadReport = (filters: ReportFilters = EMPTY_FILTERS) => {
  const effectiveFilters = useRoleScopedFilters(filters);
  const customersQ = useAllCustomers();
  const profilesQ = useProfiles();
  const allCustomers = customersQ.data || [];
  const profiles = profilesQ.data || [];

  const data = useMemo(() => {
    const profileMap = new Map(profiles.map((p) => [p.id, p.full_name || 'Agent']));

    let customers = allCustomers;
    if (effectiveFilters.from || effectiveFilters.to) {
      customers = customers.filter((c) =>
        inDateRange(c.created_at, effectiveFilters.from, effectiveFilters.to)
      );
    }
    if (effectiveFilters.agentIds.length > 0) {
      customers = customers.filter(
        (c) => c.added_by && effectiveFilters.agentIds.includes(c.added_by)
      );
    }

    const totalLeads = customers.length;
    const converted = customers.filter((c) => c.lead_status === 'client').length;
    const lost = customers.filter((c) => c.lead_status === 'refuzat').length;
    const conversionRate = totalLeads > 0 ? fmt((converted / totalLeads) * 100) : 0;

    const conversionPie = [
      { name: 'Client', value: converted, fill: '#22c55e' },
      { name: 'Refuzat', value: lost, fill: '#ef4444' },
      { name: 'În curs', value: totalLeads - converted - lost, fill: '#3b82f6' },
    ].filter((d) => d.value > 0);

    const agentMapLead = new Map<string, { total: number; converted: number }>();
    customers.forEach((c) => {
      const agentId = c.added_by || 'unknown';
      const entry = agentMapLead.get(agentId) || { total: 0, converted: 0 };
      entry.total++;
      if (c.lead_status === 'client') entry.converted++;
      agentMapLead.set(agentId, entry);
    });

    const agentConversion: AgentConversion[] = Array.from(agentMapLead.entries())
      .map(([agentId, d]) => ({
        agentId,
        agentName: profileMap.get(agentId) || 'Necunoscut',
        total: d.total,
        converted: d.converted,
        rate: d.total > 0 ? fmt((d.converted / d.total) * 100) : 0,
      }))
      .sort((a, b) => b.rate - a.rate);

    const sourceMap = new Map<string, { total: number; converted: number }>();
    customers.forEach((c) => {
      const source = c.lead_source || 'Necunoscut';
      const entry = sourceMap.get(source) || { total: 0, converted: 0 };
      entry.total++;
      if (c.lead_status === 'client') entry.converted++;
      sourceMap.set(source, entry);
    });

    const leadSourcePerf: LeadSourcePerf[] = Array.from(sourceMap.entries())
      .map(([source, d]) => ({
        source,
        total: d.total,
        converted: d.converted,
        rate: d.total > 0 ? fmt((d.converted / d.total) * 100) : 0,
      }))
      .sort((a, b) => b.rate - a.rate);

    return {
      totalLeads,
      converted,
      lost,
      conversionRate,
      conversionPie,
      agentConversion,
      leadSourcePerf,
    };
  }, [
    allCustomers,
    profiles,
    effectiveFilters.from,
    effectiveFilters.to,
    effectiveFilters.agentIds,
  ]);

  return { ...data, isLoading: customersQ.isLoading || profilesQ.isLoading };
};

// ---------- LEAD FUNNEL ----------

export interface CohortRow {
  cohort: string;
  total: number;
  contacted: number;
  testDrive: number;
  converted: number;
  conversionRate: number;
}

export interface LeadFunnelData {
  totalLeads: number;
  contactedCount: number;
  contactedRate: number;
  testDriveCount: number;
  testDriveRate: number;
  convertedCount: number;
  convertedRate: number;
  avgCycleTimeDays: number;
  avgFirstContactDays: number;
  cohorts: CohortRow[];
  funnelSteps: { name: string; value: number; fill: string }[];
  sourceConversion: {
    source: string;
    total: number;
    contacted: number;
    testDrive: number;
    converted: number;
    rate: number;
    totalRevenue: number;
    totalMargin: number;
    avgRevenuePerLead: number;
  }[];
}

const useCustomerActivity = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-customer-activity', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      // Funnel reports use the last ~24 months. Bounding the query window
      // prevents the 10k cap from silently dropping recent activity (the
      // previous ASC + limit(10000) truncated newest rows for active dealerships).
      const earliest = new Date();
      earliest.setFullYear(earliest.getFullYear() - 2);
      const { data, error } = await supabase
        .from('activity_log')
        .select('customer_id, created_at')
        .eq('dealership_id', dealershipId)
        .not('customer_id', 'is', null)
        .gte('created_at', earliest.toISOString())
        .order('created_at', { ascending: false })
        .limit(LIMIT_CAP);
      if (error) throw error;
      warnIfCapped('activity_log (customer activity, 24mo)', data);
      return data as { customer_id: string | null; created_at: string | null }[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

// RAPO-Q8: lead-funnel `testDriveCount` used to derive from useSignedContracts()
// only — counted customers whose SIGNED contract had a test_drive_date. That
// dropped every TD on an unsigned/lost/draft deal and any TD logged only in the
// test_drives table. This dedicated hook pulls customer_ids straight from
// test_drives so the funnel reflects all customers who ever took a TD.
const useTestDriveCustomerIds = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  return useQuery({
    queryKey: ['report-td-customer-ids', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('test_drives')
        .select('customer_id')
        .eq('dealership_id', dealershipId)
        .not('customer_id', 'is', null)
        .limit(LIMIT_CAP);
      if (error) throw error;
      warnIfCapped('test_drives (lead funnel)', data);
      return data as { customer_id: string }[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

export const useLeadFunnel = (filters: ReportFilters = EMPTY_FILTERS) => {
  const effectiveFilters = useRoleScopedFilters(filters);
  const customersQ = useAllCustomers();
  const contractsQ = useSignedContracts();
  const activityQ = useCustomerActivity();
  const testDrivesQ = useTestDriveCustomerIds();
  const { exchangeRate } = useCurrency();
  const allCustomers = customersQ.data || [];
  const allContracts = contractsQ.data || [];
  const activityData = activityQ.data || [];
  const testDriveRows = testDrivesQ.data || [];

  const data = useMemo((): LeadFunnelData => {
    // Filter customers
    let customers = allCustomers;
    if (effectiveFilters.from || effectiveFilters.to) {
      customers = customers.filter((c) =>
        inDateRange(c.created_at, effectiveFilters.from, effectiveFilters.to)
      );
    }
    if (effectiveFilters.agentIds.length > 0) {
      customers = customers.filter(
        (c) => c.added_by && effectiveFilters.agentIds.includes(c.added_by)
      );
    }

    const customerIds = new Set(customers.map((c) => c.id));
    const totalLeads = customers.length;

    // Build first-activity map (first activity per customer = first contact proxy).
    // RAPO-Q6: useCustomerActivity loads activity_log ordered DESC (so newest
    // rows survive the LIMIT_CAP cap). The previous "if not has, set" pattern
    // therefore stored the NEWEST activity as "first contact" → avgFirstContactDays
    // collapsed to near-zero and the contacted-rate funnel was meaningless. Now
    // keep the EARLIEST ISO timestamp seen per customer (ISO is lexicographically
    // sortable, so string `<` matches calendar order).
    const firstActivityMap = new Map<string, string>();
    activityData.forEach((a) => {
      if (!a.customer_id || !a.created_at) return;
      const existing = firstActivityMap.get(a.customer_id);
      if (!existing || a.created_at < existing) {
        firstActivityMap.set(a.customer_id, a.created_at);
      }
    });

    // Contacted: has last_contact_date or any activity
    const contactedCustomers = customers.filter(
      (c) => c.last_contact_date || firstActivityMap.has(c.id)
    );
    const contactedCount = contactedCustomers.length;
    const contactedRate = totalLeads > 0 ? fmt((contactedCount / totalLeads) * 100) : 0;

    // First contact SLA: avg days from created_at to first activity
    const firstContactDays: number[] = [];
    customers.forEach((c) => {
      if (!c.created_at) return;
      const firstActivity = firstActivityMap.get(c.id);
      if (firstActivity) {
        const days =
          (new Date(firstActivity).getTime() - new Date(c.created_at).getTime()) / 86_400_000;
        if (days >= 0) firstContactDays.push(days);
      }
    });
    const avgFirstContactDays =
      firstContactDays.length > 0
        ? fmt(firstContactDays.reduce((a, b) => a + b, 0) / firstContactDays.length)
        : 0;

    // RAPO-Q8: Test drive = any customer in the cohort with a row in `test_drives`.
    // Previously this was derived from useSignedContracts() (only contracts with
    // test_drive_date), which silently dropped TDs that didn't end in a signed
    // contract (the most common case in a funnel context).
    const customerTestDrives = new Set<string>();
    testDriveRows.forEach((td) => {
      if (td.customer_id && customerIds.has(td.customer_id)) {
        customerTestDrives.add(td.customer_id);
      }
    });
    const testDriveCount = customerTestDrives.size;
    const testDriveRate = totalLeads > 0 ? fmt((testDriveCount / totalLeads) * 100) : 0;

    // Converted: lead_status === 'client'
    const convertedCustomers = customers.filter((c) => c.lead_status === 'client');
    const convertedCount = convertedCustomers.length;
    const convertedRate = totalLeads > 0 ? fmt((convertedCount / totalLeads) * 100) : 0;

    // Lead-to-sale cycle time: created_at → contract.signed_date
    const signedContracts = allContracts.filter(
      (c) =>
        c.status === 'signed' && c.signed_date && c.customer_id && customerIds.has(c.customer_id)
    );
    const customerCreatedMap = new Map(customers.map((c) => [c.id, c.created_at]));
    const cycleTimes: number[] = [];
    signedContracts.forEach((c) => {
      const createdAt = customerCreatedMap.get(c.customer_id);
      if (createdAt && c.signed_date) {
        const days = daysBetween(createdAt, c.signed_date);
        if (days >= 0) cycleTimes.push(days);
      }
    });
    const avgCycleTimeDays =
      cycleTimes.length > 0 ? fmt(cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length) : 0;

    // Funnel visualization
    const funnelSteps = [
      { name: 'Lead-uri Noi', value: totalLeads, fill: '#3b82f6' },
      { name: 'Contactați', value: contactedCount, fill: '#8b5cf6' },
      { name: 'Test Drive', value: testDriveCount, fill: '#f59e0b' },
      { name: 'Convertiți', value: convertedCount, fill: '#22c55e' },
    ];

    // Cohort analysis (by month)
    const cohortMap = new Map<
      string,
      { total: number; contacted: number; testDrive: number; converted: number }
    >();
    customers.forEach((c) => {
      if (!c.created_at) return;
      const d = new Date(c.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const entry = cohortMap.get(key) || { total: 0, contacted: 0, testDrive: 0, converted: 0 };
      entry.total++;
      if (c.last_contact_date || firstActivityMap.has(c.id)) entry.contacted++;
      if (customerTestDrives.has(c.id)) entry.testDrive++;
      if (c.lead_status === 'client') entry.converted++;
      cohortMap.set(key, entry);
    });

    // Generate the cohort month grid.
    // RAPO-Q9: previous version hardcoded the last 12 calendar months, ignoring
    //   `filters.from/to` — older filtered leads contributed to totals above but
    //   vanished from the rendered cohort table. Now the grid spans the active
    //   filter window when set, else last 12 months.
    // RAPO-Q10: previous version built each month via `new Date(); setMonth(get
    //   Month() - i)` which rolls over when the current day-of-month exceeds the
    //   target month's last day (e.g. May 31 → setMonth(-1) → "Apr 31" → May 1,
    //   skipping April entirely). Using `new Date(year, monthIndex, 1)` lets JS
    //   normalize negative month indices via the year carry, no day rollover.
    const cohortMonths: string[] = [];
    if (effectiveFilters.from && effectiveFilters.to) {
      let cursor = new Date(
        effectiveFilters.from.getFullYear(),
        effectiveFilters.from.getMonth(),
        1
      );
      const limit = new Date(effectiveFilters.to.getFullYear(), effectiveFilters.to.getMonth(), 1);
      while (cursor <= limit) {
        cohortMonths.push(
          `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
        );
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      }
    } else {
      const now = new Date();
      for (let i = 11; i >= 0; i--) {
        const md = new Date(now.getFullYear(), now.getMonth() - i, 1);
        cohortMonths.push(`${md.getFullYear()}-${String(md.getMonth() + 1).padStart(2, '0')}`);
      }
    }
    const cohorts: CohortRow[] = cohortMonths.map((key) => {
      const d = cohortMap.get(key) || { total: 0, contacted: 0, testDrive: 0, converted: 0 };
      return {
        cohort: new Date(`${key}-01`).toLocaleDateString('ro-RO', {
          month: 'short',
          year: '2-digit',
        }),
        total: d.total,
        contacted: d.contacted,
        testDrive: d.testDrive,
        converted: d.converted,
        conversionRate: d.total > 0 ? fmt((d.converted / d.total) * 100) : 0,
      };
    });

    // Source conversion with full funnel + revenue
    const sourceMap = new Map<
      string,
      {
        total: number;
        contacted: number;
        testDrive: number;
        converted: number;
        revenue: number;
        margin: number;
      }
    >();
    // Build customer→source map for revenue attribution
    const customerSourceMap = new Map<string, string>();
    customers.forEach((c) => {
      const source = c.lead_source || 'Necunoscut';
      customerSourceMap.set(c.id, source);
      const entry = sourceMap.get(source) || {
        total: 0,
        contacted: 0,
        testDrive: 0,
        converted: 0,
        revenue: 0,
        margin: 0,
      };
      entry.total++;
      if (c.last_contact_date || firstActivityMap.has(c.id)) entry.contacted++;
      if (customerTestDrives.has(c.id)) entry.testDrive++;
      if (c.lead_status === 'client') entry.converted++;
      sourceMap.set(source, entry);
    });
    // Attribute contract revenue/margin to lead source
    signedContracts.forEach((c) => {
      const source = c.customer_id ? customerSourceMap.get(c.customer_id) : undefined;
      if (!source) return;
      const entry = sourceMap.get(source);
      if (!entry) return;
      // Rulajul și marja pe sursă de lead: prețul e în euro, costul în lei.
      // Fără curs, contractul nu intră deloc — ar aduna euro peste lei.
      const venitRon = toRon(c.sale_price, 'EUR', cursulContractului(c, exchangeRate));
      if (venitRon == null) return;
      entry.revenue += venitRon;
      // Fără cost nu există marjă. `?? 0` o umfla până la tot prețul.
      const costRon = costulVanzarii(c).ron;
      if (costRon != null) entry.margin += venitRon - costRon;
    });

    const sourceConversion = Array.from(sourceMap.entries())
      .map(([source, d]) => ({
        source,
        total: d.total,
        contacted: d.contacted,
        testDrive: d.testDrive,
        converted: d.converted,
        rate: d.total > 0 ? fmt((d.converted / d.total) * 100) : 0,
        totalRevenue: d.revenue,
        totalMargin: d.margin,
        avgRevenuePerLead: d.total > 0 ? fmt(d.revenue / d.total) : 0,
      }))
      .sort((a, b) => b.rate - a.rate);

    return {
      totalLeads,
      contactedCount,
      contactedRate,
      testDriveCount,
      testDriveRate,
      convertedCount,
      convertedRate,
      avgCycleTimeDays,
      avgFirstContactDays,
      cohorts,
      funnelSteps,
      sourceConversion,
    };
  }, [
    allCustomers,
    allContracts,
    activityData,
    testDriveRows,
    effectiveFilters.from,
    effectiveFilters.to,
    effectiveFilters.agentIds,
    exchangeRate,
  ]);

  return {
    ...data,
    isLoading:
      customersQ.isLoading || contractsQ.isLoading || activityQ.isLoading || testDrivesQ.isLoading,
  };
};

// ---------- FINANCIAL REPORT ----------

export interface MonthlyFinancial {
  month: string;
  revenue: number;
  costs: number;
  profit: number;
  count: number;
}

export interface FinancialSummary {
  totalRevenue: number;
  totalCosts: number;
  totalProfit: number;
  profitMarginPct: number;
  avgDealSize: number;
  totalDeals: number;
  monthlyData: MonthlyFinancial[];
  prevPeriodRevenue: number;
  prevPeriodProfit: number;
  revenueChange: number;
  profitChange: number;
}

export const useFinancialReport = (filters: ReportFilters = EMPTY_FILTERS) => {
  const effectiveFilters = useRoleScopedFilters(filters);
  const contractsQ = useSignedContracts();
  const profilesQ = useProfiles();
  const { exchangeRate } = useCurrency();
  const allContracts = contractsQ.data || [];

  const data = useMemo((): FinancialSummary => {
    let contracts = allContracts;
    if (effectiveFilters.from || effectiveFilters.to) {
      contracts = contracts.filter((c) =>
        inDateRange(c.signed_date, effectiveFilters.from, effectiveFilters.to)
      );
    }
    if (effectiveFilters.agentIds.length > 0) {
      contracts = contracts.filter(
        (c) => c.created_by && effectiveFilters.agentIds.includes(c.created_by)
      );
    }
    if (effectiveFilters.brands.length > 0) {
      contracts = contracts.filter(
        (c) => c.car?.make && effectiveFilters.brands.includes(c.car.make)
      );
    }
    // RAPO-Q12: Drop contracts that have no computable cost — `cost_at_signing`
    // missing AND the car FK is dangling (deleted, joined as null). Previously
    // these silently fell through to `?? 0` and inflated profit (revenue with
    // zero cost). Aligns the financial cohort with useSalesReport's marginRows
    // (which already filters `c.car`) so cross-tab totals reconcile.
    contracts = contracts.filter((c) => c.cost_at_signing != null || c.car?.total_cost != null);

    // Prețul de vânzare e în EURO, costul în LEI. Se aduc o singură dată în lei,
    // aici, ca toate însumările de mai jos să lucreze într-o singură unitate —
    // înainte, `totalProfit` era literalmente venit-în-euro minus cost-în-lei.
    //
    // Un contract al cărui preț nu se poate converti (lipsește cursul) iese din
    // cohortă, exact cum ies deja cele fără cost calculabil (RAPO-Q12): mai bine
    // lipsește din raport decât să tragă totalul într-o direcție inventată.
    const inLei = (list: typeof allContracts) =>
      list
        .map((c) => ({
          contract: c,
          revenueRon: toRon(c.sale_price, 'EUR', cursulContractului(c, exchangeRate)),
          // Lista e deja filtrată mai sus la contractele cu cost calculabil
          // (RAPO-Q12), deci `?? 0` de aici e o plasă care nu prinde nimic —
          // dar dacă filtrul s-ar schimba vreodată, ar începe tăcut să mintă.
          costRon: costulVanzarii(c).ron ?? 0,
        }))
        .filter((r): r is typeof r & { revenueRon: number } => r.revenueRon != null);

    const rows = inLei(contracts);

    const totalRevenue = rows.reduce((s, r) => s + r.revenueRon, 0);
    const totalCosts = rows.reduce((s, r) => s + r.costRon, 0);
    const totalProfit = totalRevenue - totalCosts;
    const totalDeals = rows.length;
    const profitMarginPct = totalRevenue > 0 ? fmt((totalProfit / totalRevenue) * 100) : 0;
    const avgDealSize = totalDeals > 0 ? fmt(totalRevenue / totalDeals) : 0;

    // Monthly breakdown (last 12 months)
    const now = new Date();
    const monthlyData: MonthlyFinancial[] = Array.from({ length: 12 }, (_, i) => {
      const month = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
      const monthEnd = new Date(
        now.getFullYear(),
        now.getMonth() - (11 - i) + 1,
        0,
        23,
        59,
        59,
        999
      );
      const monthLabel = month.toLocaleDateString('ro-RO', { month: 'short', year: '2-digit' });
      const monthRows = rows.filter((r) => {
        if (!r.contract.signed_date) return false;
        const d = new Date(r.contract.signed_date);
        return d >= month && d <= monthEnd;
      });
      const revenue = monthRows.reduce((s, r) => s + r.revenueRon, 0);
      const costs = monthRows.reduce((s, r) => s + r.costRon, 0);
      return {
        month: monthLabel,
        revenue,
        costs,
        profit: revenue - costs,
        count: monthRows.length,
      };
    });

    // Period comparison: calculate previous period of same length
    let prevPeriodRevenue = 0;
    let prevPeriodProfit = 0;
    // When date filters are set, current period = totalRevenue/totalProfit (already filtered).
    // When no date filters, we scope current period to this month only.
    let currentPeriodRevenue = totalRevenue;
    let currentPeriodProfit = totalProfit;
    if (effectiveFilters.from && effectiveFilters.to) {
      const periodMs = effectiveFilters.to.getTime() - effectiveFilters.from.getTime();
      const prevFrom = new Date(effectiveFilters.from.getTime() - periodMs);
      const prevTo = new Date(effectiveFilters.from.getTime() - 1);
      const prevContracts = allContracts.filter((c) => {
        if (
          effectiveFilters.agentIds.length > 0 &&
          (!c.created_by || !effectiveFilters.agentIds.includes(c.created_by))
        )
          return false;
        if (
          effectiveFilters.brands.length > 0 &&
          (!c.car?.make || !effectiveFilters.brands.includes(c.car.make))
        )
          return false;
        return inDateRange(c.signed_date, prevFrom, prevTo);
      });
      const prevRows = inLei(prevContracts);
      prevPeriodRevenue = prevRows.reduce((s, r) => s + r.revenueRon, 0);
      prevPeriodProfit = prevPeriodRevenue - prevRows.reduce((s, r) => s + r.costRon, 0);
    } else {
      // Default: compare current month vs previous month
      const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      // Apply agent/brand filters first, then scope by date
      const filteredAll = allContracts.filter((c) => {
        if (
          effectiveFilters.agentIds.length > 0 &&
          (!c.created_by || !effectiveFilters.agentIds.includes(c.created_by))
        )
          return false;
        if (
          effectiveFilters.brands.length > 0 &&
          (!c.car?.make || !effectiveFilters.brands.includes(c.car.make))
        )
          return false;
        return true;
      });
      const thisMonthContracts = filteredAll.filter(
        (c) => c.signed_date && new Date(c.signed_date) >= thisMonth
      );
      const prevMonthContracts = filteredAll.filter((c) => {
        if (!c.signed_date) return false;
        const d = new Date(c.signed_date);
        return d >= prevMonth && d < thisMonth;
      });
      // Current period = this month (not all-time)
      const thisMonthRows = inLei(thisMonthContracts);
      const prevMonthRows = inLei(prevMonthContracts);
      currentPeriodRevenue = thisMonthRows.reduce((s, r) => s + r.revenueRon, 0);
      currentPeriodProfit = currentPeriodRevenue - thisMonthRows.reduce((s, r) => s + r.costRon, 0);
      prevPeriodRevenue = prevMonthRows.reduce((s, r) => s + r.revenueRon, 0);
      prevPeriodProfit = prevPeriodRevenue - prevMonthRows.reduce((s, r) => s + r.costRon, 0);
    }

    const revenueChange =
      prevPeriodRevenue > 0
        ? fmt(((currentPeriodRevenue - prevPeriodRevenue) / prevPeriodRevenue) * 100)
        : 0;
    const profitChange =
      Math.abs(prevPeriodProfit) > 0.01
        ? fmt(((currentPeriodProfit - prevPeriodProfit) / Math.abs(prevPeriodProfit)) * 100)
        : currentPeriodProfit > 0
          ? 100
          : 0;

    // RAPO-Q13: When no date filter is set, the previous return exposed all-time
    // totalRevenue/totalProfit on the KPI cards while revenueChange/profitChange
    // were MTD-vs-prev-month deltas. CompareIndicator pairing then showed deltas
    // against numbers the user wasn't actually looking at. Align them: when no
    // explicit date filter, expose the period (MTD) totals so the delta matches
    // the card. When a date filter IS set, `currentPeriodRevenue` already equals
    // `totalRevenue`, so this is a no-op.
    return {
      totalRevenue: currentPeriodRevenue,
      totalCosts: currentPeriodRevenue - currentPeriodProfit,
      totalProfit: currentPeriodProfit,
      profitMarginPct,
      avgDealSize,
      totalDeals,
      monthlyData,
      prevPeriodRevenue,
      prevPeriodProfit,
      revenueChange,
      profitChange,
    };
  }, [
    allContracts,
    effectiveFilters.from,
    effectiveFilters.to,
    effectiveFilters.agentIds,
    effectiveFilters.brands,
    exchangeRate,
  ]);

  return { ...data, isLoading: contractsQ.isLoading || profilesQ.isLoading };
};

// ---------- ENTREPRENEUR DASHBOARD ----------

export const useEntrepreneurDashboard = () => {
  const carsQ = useAllCars();
  const contractsQ = useSignedContracts();
  const customersQ = useAllCustomers();
  const { exchangeRate } = useCurrency();
  const pipelineQ = usePipelineDeals();

  const cars = carsQ.data || [];
  const contracts = contractsQ.data || [];
  const customers = customersQ.data || [];
  const deals = pipelineQ.data || [];

  // RAPO-D1: a long-open dashboard previously kept stale "current month"
  // boundaries because `new Date()` was captured inside the useMemo body with
  // deps `[cars, contracts, customers, deals]`. Crossing midnight (or worse,
  // a month boundary) without query churn would not refresh the buckets.
  // Use a stateful clock that ticks every 5 minutes and is included in the
  // memo deps — coarse enough to be cheap, fine enough to catch month flips.
  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowTs(Date.now()), 5 * 60_000);
    return () => clearInterval(id);
  }, []);

  const data = useMemo(() => {
    const available = cars.filter((c) => c.status === 'available');
    // Valoarea stocului e suma prețurilor de vânzare (EURO), costul e în LEI.
    // Se aduc amândouă în lei, ca `totalStockValue` și `totalStockCost` să fie
    // comparabile pe același ecran — și ca marja de mai jos să fie o marjă.
    const totalStockValue = available.reduce((s, c) => {
      const ron = toRon(c.list_price, 'EUR', exchangeRate);
      return ron == null ? s : s + ron;
    }, 0);
    const totalStockCost = available.reduce((s, c) => s + (c.total_cost || 0), 0);

    const carsOver90 = available.filter((c) => c.invoice_date && daysAgo(c.invoice_date!) > 90);
    const cashBlocked90 = carsOver90.reduce((s, c) => s + (c.total_cost || 0), 0);

    const marginePeMasina = available
      .map((c) => marjaSauNimic(toRon(c.list_price, 'EUR', exchangeRate), c.total_cost || 0))
      .filter((m): m is number => m != null);
    const avgMargin =
      marginePeMasina.length > 0
        ? fmt(marginePeMasina.reduce((s, m) => s + m, 0) / marginePeMasina.length)
        : 0;

    // Conversion rate
    const totalLeads = customers.length;
    const convertedLeads = customers.filter((c) => c.lead_status === 'client').length;
    const conversionRate = totalLeads > 0 ? fmt((convertedLeads / totalLeads) * 100) : 0;

    // Current month profit + comparison with previous month
    const now = new Date(nowTs);
    const monthStartDate = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevMonthStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const nextMonthStartDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const monthContracts = contracts.filter((c) => {
      if (!c.signed_date) return false;
      const d = new Date(c.signed_date);
      return d >= monthStartDate && d < nextMonthStartDate;
    });
    // `sale_price` e în EURO, `cost_at_signing` în LEI — se convertește întâi.
    const rulajSiProfit = (list: typeof contracts) =>
      list.reduce(
        (acc, c) => {
          const venitRon = toRon(c.sale_price, 'EUR', cursulContractului(c, exchangeRate));
          if (venitRon == null) return acc;
          // Rulajul se știe și fără cost; profitul, nu.
          const costRon = costulVanzarii(c).ron;
          return {
            venit: acc.venit + venitRon,
            profit: acc.profit + (costRon == null ? 0 : venitRon - costRon),
          };
        },
        { venit: 0, profit: 0 }
      );

    const luna = rulajSiProfit(monthContracts);
    const monthProfit = luna.profit;
    const monthRevenue = luna.venit;
    const monthSalesCount = monthContracts.length;

    // Previous month for comparison
    const prevMonthContracts = contracts.filter((c) => {
      if (!c.signed_date) return false;
      const d = new Date(c.signed_date);
      return d >= prevMonthStartDate && d < monthStartDate;
    });
    const lunaTrecuta = rulajSiProfit(prevMonthContracts);
    const prevMonthProfit = lunaTrecuta.profit;
    const prevMonthRevenue = lunaTrecuta.venit;
    const prevMonthSalesCount = prevMonthContracts.length;

    // Active leads (not closed/inactive/refused)
    const activeLeads = customers.filter(
      (c) => c.lead_status && !['client', 'inactiv', 'refuzat'].includes(c.lead_status)
    ).length;

    // Active pipeline deals
    const activeDeals = deals.filter(
      (d) => d.stage && d.stage !== 'castigat' && d.stage !== 'pierdut'
    ).length;
    const pipelineValue = deals
      .filter((d) => d.stage && d.stage !== 'castigat' && d.stage !== 'pierdut')
      .reduce((s, d) => s + (d.expected_price || 0), 0);

    return {
      totalStockValue,
      totalStockCost,
      cashBlocked90,
      avgMargin,
      conversionRate,
      monthProfit,
      monthRevenue,
      monthSalesCount,
      prevMonthProfit,
      prevMonthRevenue,
      prevMonthSalesCount,
      activeLeads,
      activeDeals,
      pipelineValue,
      carsAtRisk: carsOver90.length,
      availableCount: available.length,
      totalCars: cars.length,
    };
  }, [cars, contracts, customers, deals, nowTs, exchangeRate]);

  const isLoading =
    carsQ.isLoading || contractsQ.isLoading || customersQ.isLoading || pipelineQ.isLoading;

  return { ...data, isLoading };
};

// ---------- SERVICE REPORT ----------

// Local type (service_orders table not yet in generated types.ts)
interface ServiceOrderRow {
  id: string;
  dealership_id: string;
  order_number: string;
  car_id: string | null;
  /**
   * Coloană moartă din martie 2026, când rolul de „mecanic" a fost scos din
   * lista de roluri (`20260328100000_remove_mechanic_role.sql`). Un mecanic nu
   * mai e un cont în aplicaţie, deci legătura asta n-are ce arăta: 0 din 17
   * comenzi o au completată. Numele mecanicului se scrie de mână, în
   * `mechanic_text`.
   */
  mechanic_id: string | null;
  mechanic_text: string | null;
  created_by: string | null;
  status: string;
  priority: string | null;
  labor_total: number | null;
  parts_total: number | null;
  total_amount: number | null;
  // Interogarea face `select('*')`, deci coloanele astea veneau deja în date —
  // lipseau doar din tipul scris de mână, așa că raportul le-a ignorat ani
  // întregi și a adunat comenzi în euro peste comenzi în lei.
  currency: string | null;
  exchange_rate: number | null;
  reception_date: string | null;
  estimated_completion: string | null;
  completed_at: string | null;
  created_at: string | null;
  client_request: string | null;
}

const useServiceOrders = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-service-orders', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('service_orders')
        .select('*')
        .eq('dealership_id', dealershipId)
        .limit(LIMIT_CAP);
      if (error) {
        // Table might not exist yet — gracefully return empty
        if (error.code === '42P01' || error.message?.includes('does not exist')) {
          // RAPO-Q5: route through Sentry instead of console so the missing-table
          // fallback is visible in alerting (same captureException pattern as
          // warnIfCapped). The local TS shim only exposes captureException, so
          // wrap the message as a synthetic Error.
          if (typeof window !== 'undefined' && window.Sentry?.captureException) {
            window.Sentry.captureException(new Error('Report: service_orders table not found'), {
              extra: { error: error.message },
            });
          }
          return [];
        }
        throw error;
      }
      warnIfCapped('service_orders', data);
      return (data || []) as ServiceOrderRow[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

export interface ServiceMechanicStats {
  /** Cheie de grupare = chiar numele. Nu mai există un ID de mecanic. */
  mechanicName: string;
  totalOrders: number;
  completedOrders: number;
  totalRevenue: number;
  avgOrderValue: number;
}

export interface ServiceTypeStats {
  type: string;
  count: number;
  revenue: number;
}

export interface MonthlyServiceData {
  month: string;
  orders: number;
  revenue: number;
}

export const useServiceReport = (filters: ReportFilters = EMPTY_FILTERS) => {
  const effectiveFilters = useRoleScopedFilters(filters);
  const ordersQ = useServiceOrders();
  const profilesQ = useProfiles();
  const { exchangeRate } = useCurrency();
  const allOrders = ordersQ.data || [];
  const profiles = profilesQ.data || [];

  const data = useMemo(() => {
    const profileMap = new Map(profiles.map((p) => [p.id, p.full_name || 'Mecanic']));

    /**
     * Service-ul e singurul modul care își ține moneda pe rând
     * (`service_orders.currency` + `exchange_rate`). Regula trăia doar aici, iar
     * celelalte două ecrane care citesc aceleași comenzi (fișa mașinii și
     * cardurile de service) și-au scris fiecare varianta lui — amândouă
     * greșită. Acum e în `@/lib/money/randCuMoneda`, una singură.
     */
    const inLei = (o: ServiceOrderRow, camp: 'total_amount' | 'labor_total' | 'parts_total') =>
      randInLei(o, o[camp], exchangeRate);
    const sumaInLei = (
      list: ServiceOrderRow[],
      camp: 'total_amount' | 'labor_total' | 'parts_total'
    ) => sumaRandurilorInLei(list, (o) => o[camp], exchangeRate);

    let orders = allOrders;
    if (effectiveFilters.from || effectiveFilters.to) {
      orders = orders.filter((o) =>
        inDateRange(
          o.completed_at || o.reception_date || o.created_at,
          effectiveFilters.from,
          effectiveFilters.to
        )
      );
    }
    if (effectiveFilters.agentIds.length > 0) {
      // Se filtrează pe cine a DESCHIS comanda. Ramura de pe `mechanic_id` a
      // fost scoasă: coloana e goală peste tot, deci nu se aprindea niciodată —
      // iar un mecanic oricum nu e un agent, deci n-avea ce căuta în filtrul
      // ăsta nici dacă ar fi fost completată.
      orders = orders.filter(
        (o) => o.created_by != null && effectiveFilters.agentIds.includes(o.created_by)
      );
    }

    const totalOrders = orders.length;
    const completedOrders = orders.filter((o) => o.status === 'completed').length;
    const activeOrders = orders.filter((o) =>
      ['scheduled', 'in_service'].includes(o.status)
    ).length;
    const cancelledOrders = orders.filter((o) => o.status === 'cancelled').length;
    const finalizate = orders.filter((o) => o.status === 'completed');
    const totalRevenue = sumaInLei(finalizate, 'total_amount');
    const totalLaborCost = sumaInLei(finalizate, 'labor_total');
    const totalPartsCost = sumaInLei(finalizate, 'parts_total');
    const avgOrderValue = completedOrders > 0 ? fmt(totalRevenue / completedOrders) : 0;

    // Per mechanic — gruparea se face pe NUMELE afişat, aceeaşi sursă pe care o
    // citeşte şi lista de comenzi (`service-list-utils.ts`).
    //
    // Înainte se grupa pe `mechanic_id`, care e gol pe toate cele 17 comenzi de
    // când rolul de mecanic a fost scos din aplicaţie. Tabelul „Performanţă
    // mecanici" avea deci un singur rând — „Neasignat" — deşi 5 comenzi aveau
    // mecanicul scris. Ca un pontaj care numără doar angajaţii cu legitimaţie,
    // într-o firmă unde legitimaţiile s-au desfiinţat.
    const mechMap = new Map<string, { total: number; completed: number; revenue: number }>();
    orders.forEach((o) => {
      const numeMecanic =
        (o.mechanic_id ? profileMap.get(o.mechanic_id) : null) || o.mechanic_text || 'Neasignat';
      const entry = mechMap.get(numeMecanic) || { total: 0, completed: 0, revenue: 0 };
      entry.total++;
      if (o.status === 'completed') {
        entry.completed++;
        const venitRon = inLei(o, 'total_amount');
        if (venitRon != null) entry.revenue += venitRon;
      }
      mechMap.set(numeMecanic, entry);
    });

    const mechanicStats: ServiceMechanicStats[] = Array.from(mechMap.entries())
      .map(([mechanicName, d]) => ({
        mechanicName,
        totalOrders: d.total,
        completedOrders: d.completed,
        totalRevenue: d.revenue,
        avgOrderValue: d.completed > 0 ? fmt(d.revenue / d.completed) : 0,
      }))
      .sort((a, b) => b.totalRevenue - a.totalRevenue);

    // Per priority breakdown (service_orders has no service_type column)
    const priorityLabels: Record<string, string> = {
      low: 'Scăzută',
      normal: 'Normală',
      high: 'Ridicată',
    };
    const typeMap = new Map<string, { count: number; completed: number; revenue: number }>();
    orders.forEach((o) => {
      const key = o.priority || 'normal';
      const entry = typeMap.get(key) || { count: 0, completed: 0, revenue: 0 };
      entry.count++;
      if (o.status === 'completed') {
        entry.completed++;
        const venitRon = inLei(o, 'total_amount');
        if (venitRon != null) entry.revenue += venitRon;
      }
      typeMap.set(key, entry);
    });

    const serviceTypeStats: ServiceTypeStats[] = Array.from(typeMap.entries())
      .map(([type, d]) => ({
        type: priorityLabels[type] || type,
        count: d.count,
        revenue: d.revenue,
      }))
      .sort((a, b) => b.count - a.count);

    // Status pie
    const statusPie = [
      { name: 'Finalizat', value: completedOrders, fill: '#22c55e' },
      {
        name: 'Programat',
        value: orders.filter((o) => o.status === 'scheduled').length,
        fill: '#3b82f6',
      },
      {
        name: 'În Service',
        value: orders.filter((o) => o.status === 'in_service').length,
        fill: '#f59e0b',
      },
      { name: 'Anulat', value: cancelledOrders, fill: '#ef4444' },
    ].filter((d) => d.value > 0);

    // Monthly data (last 6 months)
    const now = new Date();
    const monthlyServiceData: MonthlyServiceData[] = Array.from({ length: 6 }, (_, i) => {
      const month = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const monthEnd = new Date(
        now.getFullYear(),
        now.getMonth() - (5 - i) + 1,
        0,
        23,
        59,
        59,
        999
      );
      const monthLabel = month.toLocaleDateString('ro-RO', { month: 'short', year: '2-digit' });
      const monthOrders = orders.filter((o) => {
        const d = o.completed_at || o.reception_date || o.created_at;
        if (!d) return false;
        const date = new Date(d);
        return date >= month && date <= monthEnd;
      });
      return {
        month: monthLabel,
        orders: monthOrders.length,
        revenue: sumaInLei(
          monthOrders.filter((o) => o.status === 'completed'),
          'total_amount'
        ),
      };
    });

    return {
      totalOrders,
      completedOrders,
      activeOrders,
      cancelledOrders,
      totalRevenue,
      totalLaborCost,
      totalPartsCost,
      avgOrderValue,
      mechanicStats,
      serviceTypeStats,
      statusPie,
      monthlyServiceData,
    };
  }, [
    allOrders,
    profiles,
    effectiveFilters.from,
    effectiveFilters.to,
    effectiveFilters.agentIds,
    exchangeRate,
  ]);

  return { ...data, isLoading: ordersQ.isLoading || profilesQ.isLoading };
};

// ---------- PIPELINE FORECAST REPORT ----------

export interface StageMetric {
  stage: string;
  label: string;
  dealCount: number;
  totalValue: number;
  weightedValue: number;
  avgDaysInStage: number;
  probability: number;
}

export interface StageConversion {
  fromStage: string;
  fromLabel: string;
  toStage: string;
  toLabel: string;
  count: number;
  totalFromStage: number;
  rate: number;
}

export interface PipelineForecastData {
  stageMetrics: StageMetric[];
  conversions: StageConversion[];
  totalPipelineValue: number;
  totalWeightedValue: number;
  avgCycleTimeDays: number;
  winRate: number;
  dealsWonLast90: number;
  dealsLostLast90: number;
  avgDealSize: number;
  monthlyVelocity: { month: string; won: number; lost: number; revenue: number }[];
}

const useStageTransitions = () => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['report-stage-transitions', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('activity_log')
        .select('entity_id, metadata, created_at')
        .eq('dealership_id', dealershipId)
        .eq('entity_type', 'sales_pipeline')
        .eq('action_type', 'deal_stage_changed')
        .order('created_at', { ascending: true })
        .limit(LIMIT_CAP);
      if (error) throw error;
      warnIfCapped('activity_log (stage transitions)', data);
      return data as {
        entity_id: string | null;
        metadata: Record<string, string> | null;
        created_at: string | null;
      }[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });
};

const stageLabel = (value: string) =>
  PIPELINE_STAGES.find((s) => s.value === value)?.label ?? value;

const stageProbability = (value: string) =>
  PIPELINE_STAGES.find((s) => s.value === value)?.probability ?? 0;

const ACTIVE_STAGES = PIPELINE_STAGES.filter(
  (s) => s.value !== 'castigat' && s.value !== 'pierdut'
).map((s) => s.value);

export const usePipelineForecast = (filters: ReportFilters = EMPTY_FILTERS) => {
  const effectiveFilters = useRoleScopedFilters(filters);
  const dealsQ = usePipelineDeals();
  const transitionsQ = useStageTransitions();
  const carsQ = useAllCars();
  const allDealsRaw = dealsQ.data ?? [];
  const transitionsRaw = transitionsQ.data ?? [];
  const cars = carsQ.data ?? [];

  const data = useMemo((): PipelineForecastData => {
    const now = Date.now();

    // Apply Pipeline-tab filters (agent + brand). Date is intentionally
    // excluded — Pipeline reflects current state, not a historical window.
    const carMakeById = new Map(cars.map((c) => [c.id, c.make]));
    let allDeals = allDealsRaw;
    if (effectiveFilters.agentIds.length > 0) {
      allDeals = allDeals.filter(
        (d) => d.assigned_to && effectiveFilters.agentIds.includes(d.assigned_to)
      );
    }
    if (effectiveFilters.brands.length > 0) {
      allDeals = allDeals.filter((d) => {
        if (!d.car_id) return false;
        const make = carMakeById.get(d.car_id);
        return !!make && effectiveFilters.brands.includes(make);
      });
    }
    // Restrict transition rows to the filtered deal cohort so conversion
    // metrics align with the deals visible above. Transitions without an
    // entity_id can't be attributed and are dropped under any active filter.
    const filteredDealIds = new Set(allDeals.map((d) => d.id));
    const transitions =
      effectiveFilters.agentIds.length === 0 && effectiveFilters.brands.length === 0
        ? transitionsRaw
        : transitionsRaw.filter((t) => t.entity_id && filteredDealIds.has(t.entity_id));

    // --- Stage metrics (active deals only) ---
    const stageMetrics: StageMetric[] = ACTIVE_STAGES.map((stageVal) => {
      const stageDeals = allDeals.filter((d) => d.stage === stageVal);
      const totalValue = stageDeals.reduce((s, d) => s + (d.expected_price || 0), 0);
      const prob = stageProbability(stageVal);
      const weightedValue = totalValue * (prob / 100);

      // Avg days in current stage
      const daysArr = stageDeals
        .filter((d) => d.stage_changed_at)
        .map((d) => (now - new Date(d.stage_changed_at!).getTime()) / 86_400_000);
      const avgDays =
        daysArr.length > 0 ? fmt(daysArr.reduce((a, b) => a + b, 0) / daysArr.length) : 0;

      return {
        stage: stageVal,
        label: stageLabel(stageVal),
        dealCount: stageDeals.length,
        totalValue,
        weightedValue: fmt(weightedValue),
        avgDaysInStage: avgDays,
        probability: prob,
      };
    });

    const totalPipelineValue = stageMetrics.reduce((s, m) => s + m.totalValue, 0);
    const totalWeightedValue = stageMetrics.reduce((s, m) => s + m.weightedValue, 0);

    // --- Stage-to-stage conversion rates ---
    // RAPO-Q14: Entry-based funnel metric — of all deals that EVER ENTERED stage X,
    // what fraction advanced to stage Y? Previously this used stageExitCounts
    // (count of deals that left stage X), which excluded deals still sitting in
    // the stage. Worked example: 10 deals enter Negociere, 2 advance, 8 stuck →
    // old metric reported 2/2 = 100% (only the 2 that exited counted). The new
    // metric reports 2/10 = 20%, which is the standard funnel definition.
    //
    // Entry count per stage = (transitions INTO that stage) + (deals currently
    // sitting in their initial stage with no transition row, since those entered
    // the stage at deal creation but weren't logged as a transition).
    const transitionCounts = new Map<string, number>();
    const stageEntryCounts = new Map<string, number>();

    transitions.forEach((t) => {
      const meta = t.metadata;
      if (!meta?.old_stage || !meta?.new_stage) return;
      const key = `${meta.old_stage}→${meta.new_stage}`;
      transitionCounts.set(key, (transitionCounts.get(key) || 0) + 1);
      stageEntryCounts.set(meta.new_stage, (stageEntryCounts.get(meta.new_stage) || 0) + 1);
    });

    // Seed initial-stage entries for deals never logged in transition history.
    const dealsWithTransitions = new Set(
      transitions.map((t) => t.entity_id).filter((id): id is string => !!id)
    );
    allDeals.forEach((d) => {
      if (!d.stage || dealsWithTransitions.has(d.id)) return;
      stageEntryCounts.set(d.stage, (stageEntryCounts.get(d.stage) || 0) + 1);
    });

    const conversions: StageConversion[] = [];
    for (let i = 0; i < ACTIVE_STAGES.length - 1; i++) {
      const from = ACTIVE_STAGES[i];
      const to = ACTIVE_STAGES[i + 1];
      const key = `${from}→${to}`;
      const count = transitionCounts.get(key) || 0;
      const total = stageEntryCounts.get(from) || 0;
      conversions.push({
        fromStage: from,
        fromLabel: stageLabel(from),
        toStage: to,
        toLabel: stageLabel(to),
        count,
        totalFromStage: total,
        rate: total > 0 ? fmt((count / total) * 100) : 0,
      });
    }
    // Add conversion to won from ANY active stage (not just the last one)
    // This captures deals that skip stages and go directly to 'castigat'
    ACTIVE_STAGES.forEach((stage) => {
      const wonKey = `${stage}→castigat`;
      const wonCount = transitionCounts.get(wonKey) || 0;
      if (wonCount > 0) {
        const total = stageEntryCounts.get(stage) || 0;
        conversions.push({
          fromStage: stage,
          fromLabel: stageLabel(stage),
          toStage: 'castigat',
          toLabel: 'Câștigat',
          count: wonCount,
          totalFromStage: total,
          rate: total > 0 ? fmt((wonCount / total) * 100) : 0,
        });
      }
    });

    // --- Win rate & cycle time (last 12 months) ---
    const yearAgo = new Date();
    yearAgo.setFullYear(yearAgo.getFullYear() - 1);

    const closedDeals = allDeals.filter(
      (d) => (d.stage === 'castigat' || d.stage === 'pierdut') && d.closed_date
    );
    const recentClosed = closedDeals.filter((d) => new Date(d.closed_date!) >= yearAgo);
    const wonDeals = recentClosed.filter((d) => d.stage === 'castigat');
    const _lostDeals = recentClosed.filter((d) => d.stage === 'pierdut');
    const winRate =
      recentClosed.length > 0 ? fmt((wonDeals.length / recentClosed.length) * 100) : 0;

    // Last 90 days for KPI cards
    const d90 = new Date();
    d90.setDate(d90.getDate() - 90);
    const dealsWonLast90 = closedDeals.filter(
      (d) => d.stage === 'castigat' && new Date(d.closed_date!) >= d90
    ).length;
    const dealsLostLast90 = closedDeals.filter(
      (d) => d.stage === 'pierdut' && new Date(d.closed_date!) >= d90
    ).length;

    // Avg cycle time (created_at → closed_date) for won deals
    const cycleTimes = wonDeals
      .filter((d) => d.created_at && d.closed_date)
      .map((d) => daysBetween(d.created_at!, d.closed_date!));
    const avgCycleTimeDays =
      cycleTimes.length > 0 ? fmt(cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length) : 0;

    // Avg deal size (won)
    const avgDealSize =
      wonDeals.length > 0
        ? fmt(wonDeals.reduce((s, d) => s + (d.expected_price || 0), 0) / wonDeals.length)
        : 0;

    // --- Monthly velocity (last 6 months) ---
    const monthlyVelocity = Array.from({ length: 6 }, (_, i) => {
      const mNow = new Date();
      const month = new Date(mNow.getFullYear(), mNow.getMonth() - (5 - i), 1);
      const monthEnd = new Date(
        mNow.getFullYear(),
        mNow.getMonth() - (5 - i) + 1,
        0,
        23,
        59,
        59,
        999
      );
      const monthLabel = month.toLocaleDateString('ro-RO', { month: 'short', year: '2-digit' });

      const monthClosed = closedDeals.filter((d) => {
        const cd = new Date(d.closed_date!);
        return cd >= month && cd <= monthEnd;
      });

      return {
        month: monthLabel,
        won: monthClosed.filter((d) => d.stage === 'castigat').length,
        lost: monthClosed.filter((d) => d.stage === 'pierdut').length,
        revenue: monthClosed
          .filter((d) => d.stage === 'castigat')
          .reduce((s, d) => s + (d.expected_price || 0), 0),
      };
    });

    return {
      stageMetrics,
      conversions,
      totalPipelineValue,
      totalWeightedValue,
      avgCycleTimeDays,
      winRate,
      dealsWonLast90,
      dealsLostLast90,
      avgDealSize,
      monthlyVelocity,
    };
  }, [allDealsRaw, transitionsRaw, cars, effectiveFilters.agentIds, effectiveFilters.brands]);

  return {
    ...data,
    isLoading: dealsQ.isLoading || transitionsQ.isLoading || carsQ.isLoading,
  };
};
