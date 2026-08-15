import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  type CustomerDetailsStatsSale,
  useCustomerDetailsStats,
} from '@/hooks/useCustomerDetailsStats';

// =============================================================================
// 🟥 Banul dintr-o afacere PIERDUTĂ nu e restanţă.
//
// Măsurat pe 15 aug 2026, pe date reale: fişa clientei **Larisa Pavel** arăta
// „183.526 RON Restant" — 35.000 € × 5,2436. Singura ei afacere e `pierdut`.
// Adică pe pagina clientului scria că datorează bani pentru o vânzare care nu
// se va întâmpla niciodată. La fel „Velocity Motors SRL": 35.200 €, tot dintr-o
// afacere pierdută.
//
// Cauza: filtrul care trebuia să scoată afacerile moarte era
// `s.status !== 'cancelled'` — iar `cancelled` **nu există** în vocabularul
// vânzărilor. Lacătul bazei (`sales_status_check`) acceptă exact nouă cuvinte:
// prospect · calificat · oferta · negociere · castigat · contract_semnat ·
// pregatire_livrare · livrat · pierdut.
//
// Un filtru pe o valoare inexistentă nu dă eroare. Nu scoate nimic, şi tace.
// Aceeaşi masă mai avea şi `'delivered'` scris lângă `'livrat'` — încă un
// cuvânt din altă limbă, rămas de la o versiune veche.
//
// 🟥 Capcana de evitat la reparaţie: „închisă" NU înseamnă „fără bani".
// O vânzare `livrat` e închisă ca etapă, dar e exact aia care poate avea rest
// de plată — 43.000 € în bază, la data măsurării. Se scot doar cele PIERDUTE.
// =============================================================================

const gol = {
  customer: null,
  tasks: [],
  contracts: [],
  customerInvoices: [],
  allTestDrives: [],
  exchangeRate: null,
};

const vanzare = (
  status: string,
  remaining_amount: number,
  total_paid: number
): CustomerDetailsStatsSale => ({ status, remaining_amount, total_paid });

const cifre = (customerSales: CustomerDetailsStatsSale[]) =>
  renderHook(() => useCustomerDetailsStats({ ...gol, customerSales })).result.current;

describe('banul din afacerile pierdute', () => {
  /* 🟥 Cazul REAL: Larisa Pavel, 35.000 € pe o afacere pierdută. */
  it('o afacere pierdută NU adaugă nimic la restanţă', () => {
    const s = cifre([vanzare('pierdut', 35_000, 0)]);
    expect(s.totalUnpaid).toBe(0);
  });

  it('nici la încasat', () => {
    const s = cifre([vanzare('pierdut', 35_200, 8_800)]);
    expect(s.totalIncasat).toBe(0);
  });

  /* 🟥 Contra-proba care păzeşte reparaţia să nu meargă prea departe:
     o vânzare LIVRATĂ cu rest de plată e o restanţă adevărată. Dacă cineva
     ar scoate toate stările „închise", ar ascunde banii ăştia. */
  it('o vânzare livrată cu rest de plată RĂMÂNE restanţă', () => {
    const s = cifre([vanzare('livrat', 43_000, 321_500)]);
    expect(s.totalUnpaid).toBe(43_000);
    expect(s.totalIncasat).toBe(321_500);
  });

  it('afacerile în lucru se numără normal', () => {
    const s = cifre([vanzare('negociere', 10_000, 2_000)]);
    expect(s.totalUnpaid).toBe(10_000);
    expect(s.totalIncasat).toBe(2_000);
  });

  it('amestecate: se scad doar cele pierdute', () => {
    const s = cifre([
      vanzare('pierdut', 35_000, 8_800),
      vanzare('livrat', 43_000, 100_000),
      vanzare('negociere', 7_000, 1_000),
    ]);
    expect(s.totalUnpaid).toBe(50_000);
    expect(s.totalIncasat).toBe(101_000);
  });
});

// =============================================================================
// Deal-uri active şi rata de conversie — aceleaşi cuvinte moarte, alt loc.
// =============================================================================
describe('ce deal-uri sunt active', () => {
  it('livrat şi pierdut nu mai sunt active', () => {
    const s = cifre([
      vanzare('livrat', 0, 0),
      vanzare('pierdut', 0, 0),
      vanzare('negociere', 0, 0),
      vanzare('contract_semnat', 0, 0),
    ]);
    expect(s.activeDeals.map((d) => d.status)).toEqual(['negociere', 'contract_semnat']);
  });

  it('câştigate sunt cele livrate', () => {
    const s = cifre([vanzare('livrat', 0, 0), vanzare('pierdut', 0, 0)]);
    expect(s.wonDeals.map((d) => d.status)).toEqual(['livrat']);
    expect(s.kpiConversionRate).toBe(50);
  });

  /* Control negativ: fără vânzări, rata nu se inventează. */
  it('fără vânzări, rata de conversie nu există', () => {
    expect(cifre([]).kpiConversionRate).toBeUndefined();
  });
});
