import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useCarDetailsStats } from '@/hooks/useCarDetailsStats';
import type { CarReservationByCar } from '@/hooks/useCarReservations';
import type { ServiceOrder } from '@/hooks/useServiceOrders';

/**
 * „Cost total service" de pe fișa mașinii aduna lei peste euro.
 *
 * # Ce se vedea pe ecran
 *
 * Mașina avea două comenzi de service: una de 1.000 lei și una de 100 €. Fișa
 * scria „Cost total service: 1.100 RON". Adevărul e 1.500 lei — comanda în euro
 * fusese numărată la valoarea ei nominală, ca și cum ar fi fost în lei.
 *
 * Cifra asta stă exact sub cea pe care dealerul o folosește ca să judece „cât am
 * băgat în mașina asta". Subevaluată, arată o mașină mai profitabilă decât e.
 *
 * # De ce
 *
 * `service_orders` e singurul tabel care își ține moneda pe rând — fiecare
 * comandă are `currency` și `exchange_rate` ale ei, îngheţate la emitere.
 * Adunarea nu se uita la niciuna dintre ele.
 */

const comanda = (o: Partial<ServiceOrder>): ServiceOrder =>
  ({ status: 'completed', ...o }) as ServiceOrder;

const intrare = (serviceOrders: ServiceOrder[], exchangeRate: number | null) => ({
  carTasks: [],
  carTestDrives: [],
  serviceOrders,
  carActiveReservations: [] as CarReservationByCar[],
  exchangeRate,
});

describe('useCarDetailsStats — costul de service', () => {
  it('aduce comanda în euro în lei înainte de a o aduna', () => {
    const { result } = renderHook(() =>
      useCarDetailsStats(
        intrare(
          [
            comanda({ total_amount: 1000, currency: 'RON' }),
            comanda({ total_amount: 100, currency: 'EUR', exchange_rate: 5 }),
          ],
          5
        )
      )
    );
    expect(result.current.totalServiceCost).toBe(1500);
  });

  it('folosește cursul comenzii, nu pe cel de azi', () => {
    // O comandă din trecut se raportează la cursul ei, îngheţat la emitere.
    const { result } = renderHook(() =>
      useCarDetailsStats(
        intrare([comanda({ total_amount: 100, currency: 'EUR', exchange_rate: 4 })], 5)
      )
    );
    expect(result.current.totalServiceCost).toBe(400);
  });

  it('sare peste comanda în euro fără curs în loc s-o numere ca lei', () => {
    const { result } = renderHook(() =>
      useCarDetailsStats(
        intrare(
          [
            comanda({ total_amount: 1000, currency: 'RON' }),
            comanda({ total_amount: 100, currency: 'EUR', exchange_rate: null }),
          ],
          null
        )
      )
    );
    expect(result.current.totalServiceCost).toBe(1000);
  });

  it('nu numără comanda anulată', () => {
    const { result } = renderHook(() =>
      useCarDetailsStats(
        intrare(
          [
            comanda({ total_amount: 1000, currency: 'RON' }),
            comanda({ total_amount: 999, currency: 'RON', status: 'cancelled' }),
          ],
          5
        )
      )
    );
    expect(result.current.totalServiceCost).toBe(1000);
  });
});
