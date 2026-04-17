import { useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays, isValid, parseISO } from 'date-fns';
import { useMemo, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/* ── types ── */

interface CarAlert {
  id: string;
  make: string;
  model: string;
  stock_number: string;
  vin: string | null;
  itp_expiry_date: string | null;
  rca_expiry_date: string | null;
}

export type AlertLevel = 'expired' | 'critical' | 'warning';
export type AlertType = 'ITP' | 'RCA';
export type FilterType = 'all' | 'ITP' | 'RCA';
export type FilterStatus = 'all' | 'expired' | 'critical' | 'warning';

export interface AlertItem {
  car: CarAlert;
  type: AlertType;
  date: string;
  level: AlertLevel;
  daysLeft: number;
}

export interface AlertKPIs {
  total: number;
  expired: number;
  critical: number;
  warning: number;
}

/* ── helpers ── */

export function getAlertLevel(expiryDate: string): { level: AlertLevel; daysLeft: number } | null {
  const parsed = parseISO(expiryDate);
  if (!isValid(parsed)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = differenceInCalendarDays(parsed, today);
  if (days < 0) return { level: 'expired', daysLeft: days };
  if (days <= 7) return { level: 'critical', daysLeft: days };
  if (days <= 30) return { level: 'warning', daysLeft: days };
  return null;
}

/* ── hook ── */

export function useCarAlerts() {
  const { dealershipId } = useAuth();

  const [filterType, setFilterType] = useState<FilterType>('all');
  const [filterStatus, setFilterStatus] = useState<AlertLevel[]>([]);
  const [search, setSearch] = useState('');

  const { data: cars, isLoading } = useQuery({
    queryKey: queryKeys.carAlerts(dealershipId),
    queryFn: async ({ signal }) => {
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
      const cutoff = thirtyDaysFromNow.toISOString().split('T')[0];

      const { data, error } = await supabase
        .from('cars')
        .select('id, make, model, stock_number, vin, itp_expiry_date, rca_expiry_date')
        .eq('dealership_id', dealershipId!)
        .neq('status', 'sold')
        .is('deleted_at', null)
        .or(`itp_expiry_date.lte.${cutoff},rca_expiry_date.lte.${cutoff}`)
        .abortSignal(signal)
        .order('itp_expiry_date', { ascending: true });

      if (error) throw error;
      return (data || []) as CarAlert[];
    },
    enabled: !!dealershipId,
    retry: 2,
  });

  const { alerts, kpis } = useMemo(() => {
    const allAlerts: AlertItem[] = [];

    for (const car of cars || []) {
      if (car.itp_expiry_date) {
        const result = getAlertLevel(car.itp_expiry_date);
        if (result) allAlerts.push({ car, type: 'ITP', date: car.itp_expiry_date, ...result });
      }
      if (car.rca_expiry_date) {
        const result = getAlertLevel(car.rca_expiry_date);
        if (result) allAlerts.push({ car, type: 'RCA', date: car.rca_expiry_date, ...result });
      }
    }

    // Sort by urgency (most urgent first)
    allAlerts.sort((a, b) => a.daysLeft - b.daysLeft);

    // Compute KPIs before filtering
    const kpis: AlertKPIs = {
      total: allAlerts.length,
      expired: allAlerts.filter((a) => a.level === 'expired').length,
      critical: allAlerts.filter((a) => a.level === 'critical').length,
      warning: allAlerts.filter((a) => a.level === 'warning').length,
    };

    // Apply filters
    let filtered = allAlerts;

    if (filterType !== 'all') {
      filtered = filtered.filter((a) => a.type === filterType);
    }

    if (filterStatus.length > 0) {
      filtered = filtered.filter((a) => {
        for (const s of filterStatus) {
          if (s === 'expired' && a.level === 'expired') return true;
          if (s === 'critical' && a.daysLeft >= 0 && a.daysLeft <= 7) return true;
          if (s === 'warning' && a.daysLeft >= 0 && a.daysLeft <= 30) return true;
        }
        return false;
      });
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (a) =>
          `${a.car.make} ${a.car.model}`.toLowerCase().includes(q) ||
          a.car.stock_number?.toLowerCase().includes(q) ||
          a.car.vin?.toLowerCase().includes(q)
      );
    }

    return { alerts: filtered, kpis };
  }, [cars, filterType, filterStatus, search]);

  return {
    alerts,
    kpis,
    isLoading,
    filterType,
    setFilterType,
    filterStatus,
    setFilterStatus,
    search,
    setSearch,
  };
}
