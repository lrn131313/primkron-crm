import { useMemo } from 'react';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import type { CarReservationByCar } from '@/hooks/useCarReservations';
import type { ServiceOrder } from '@/hooks/useServiceOrders';
import { normalizeTaskStatus, type TaskWithRelations } from '@/hooks/useTasks';
import { sumaRandurilorInLei } from '@/lib/money/randCuMoneda';

export interface CarDetailsStats {
  openTasksForCar: number;
  overdueTasksForCar: number;
  completedTasksForCar: number;
  activeTestDrives: number;
  completedTestDrives: number;
  cancelledTestDrives: number;
  /** Percentage 0-100 of completed TDs where the driver expressed interest, or null when no completed TDs */
  testDriveInterestRate: number | null;
  activeServiceOrders: number;
  completedServiceOrders: number;
  /** Costul comenzilor de service, ÎN LEI. O comandă în euro fără curs nu intră. */
  totalServiceCost: number;
  expiringReservationsToday: number;
  depositReservations: CarReservationByCar[];
  totalDepositValue: number;
}

export interface UseCarDetailsStatsInput {
  carTasks: TaskWithRelations[];
  carTestDrives: TestDriveWithRelations[];
  serviceOrders: ServiceOrder[];
  carActiveReservations: CarReservationByCar[];
  /**
   * Cursul de azi, ca rezervă pentru comenzile de service în euro care n-au
   * unul propriu. Hook-ul e pur, deci cursul vine de afară — vezi
   * `CurrencyContext`.
   */
  exchangeRate: number | null;
}

/**
 * Pure computation hook — no queries. Aggregates counts + totals used by
 * the car detail page sidebar badges and KPI rotation.
 *
 * Keep the shape aligned with `useCustomerDetailsStats` — when a consumer
 * needs a new metric, add it here so both tests and CarDetailKPIs see it.
 */
export function useCarDetailsStats(input: UseCarDetailsStatsInput): CarDetailsStats {
  const { carTasks, carTestDrives, serviceOrders, carActiveReservations, exchangeRate } = input;

  return useMemo(() => {
    const openTasksForCar = carTasks.filter(
      (task) => normalizeTaskStatus(task.status) === 'pending'
    ).length;
    const overdueTasksForCar = carTasks.filter((task) => {
      if (normalizeTaskStatus(task.status) !== 'pending' || !task.due_date) return false;
      return new Date(task.due_date) < new Date();
    }).length;
    const completedTasksForCar = carTasks.filter((task) => task.status === 'completed').length;

    const activeTestDrives = carTestDrives.filter(
      (td) => td.status === 'scheduled' || td.status === 'in_progress'
    ).length;
    const completedTestDrives = carTestDrives.filter((td) => td.status === 'completed').length;
    const interestedCompletedTestDrives = carTestDrives.filter(
      (td) => td.status === 'completed' && td.test_drive_interested === true
    ).length;
    const cancelledTestDrives = carTestDrives.filter(
      (td) => td.status === 'cancelled' || td.status === 'no_show'
    ).length;
    const testDriveInterestRate =
      completedTestDrives > 0 ? (interestedCompletedTestDrives / completedTestDrives) * 100 : null;

    const activeServiceOrders = serviceOrders.filter(
      (so) => so.status !== 'completed' && so.status !== 'cancelled'
    ).length;
    const completedServiceOrders = serviceOrders.filter((so) => so.status === 'completed').length;
    // Fiecare comandă își poartă moneda (`service_orders.currency` +
    // `exchange_rate`). Adunarea directă număra 100 € ca 100 lei.
    const totalServiceCost = sumaRandurilorInLei(
      serviceOrders.filter((so) => so.status !== 'cancelled'),
      (so) => Number(so.total_amount || 0),
      exchangeRate
    );

    const expiringReservationsToday = carActiveReservations.filter((reservation) => {
      if (reservation.reservation_type !== 'temporary' || !reservation.expires_at) return false;
      const diff = new Date(reservation.expires_at).getTime() - Date.now();
      return diff > 0 && diff < 86400000;
    }).length;
    const depositReservations = carActiveReservations.filter(
      (reservation) => reservation.reservation_type === 'deposit'
    );
    const totalDepositValue = depositReservations.reduce(
      (sum, reservation) => sum + Number(reservation.deposit_amount || 0),
      0
    );

    return {
      openTasksForCar,
      overdueTasksForCar,
      completedTasksForCar,
      activeTestDrives,
      completedTestDrives,
      cancelledTestDrives,
      testDriveInterestRate,
      activeServiceOrders,
      completedServiceOrders,
      totalServiceCost,
      expiringReservationsToday,
      depositReservations,
      totalDepositValue,
    };
  }, [carTasks, carTestDrives, serviceOrders, carActiveReservations, exchangeRate]);
}
