import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Rulajul din rapoarte e calculat în LEI, deci trebuie și declarat în lei.
 *
 * # Ce se vedea pe ecran
 *
 * În fila „Financiar" scria, unul sub altul:
 *
 *     Venit Total    1.500.000 RON
 *     Cost Total       250.000 RON
 *     Profit Net       50.000 RON
 *
 * Trei cifre care nu se leagă: 1.500.000 − 250.000 nu dă 50.000. Venitul era
 * afișat de aproape cinci ori peste adevăr, iar dealerul vedea o firmă care
 * încasează un milion și jumătate și scoate profit de cincizeci de mii.
 *
 * # De ce
 *
 * `formatPrice` (`src/lib/currency.ts`) primește OBLIGATORIU moneda în care e
 * STOCATĂ valoarea, ca să știe dacă mai are de convertit ceva. Hook-urile de
 * rapoarte aduc prețul de vânzare din euro în lei ÎNAINTE de orice adunare —
 * altfel ar aduna euro peste lei. Deci `totalRevenue` iese în LEI.
 *
 * Ecranul îl declara însă `'EUR'`. Formatatorul credea pe cuvânt și îl mai
 * înmulțea o dată cu cursul: o valoare deja în lei, înmulțită cu ~5.
 *
 * Dovada că e greșeală, nu intenție, era în același fișier: exportul CSV din
 * `FinancialTab` declara EXACT aceeași valoare (`r.revenue`) ca `'RON'`. Fișierul
 * exportat și ecranul dădeau cifre diferite cu un curs întreg, pentru aceeași
 * lună.
 *
 * # De ce testul citește fișierele ca text
 *
 * `fmt(x, 'EUR')` și `fmt(x, 'RON')` au același tip. Pentru `tsc` sunt identice
 * — unitatea trăiește într-un șir de caractere, unde niciun compilator nu se
 * uită. Singurul lucru care poate ține unitatea afișată lipită de unitatea
 * calculată e o poartă care le compară.
 *
 * Aceeași clasă cu `sucursalaBancii.test.ts`: două lucruri scrise de mână, în
 * fișiere fără nicio legătură între ele, care trebuie să rămână de acord.
 */

const RADACINA = path.resolve(__dirname, '../../../../../..');
const citeste = (relativ: string) => readFileSync(path.join(RADACINA, relativ), 'utf-8');

const TABS = 'src/features/reports/components/tabs';

/**
 * Fiecare intrare: câmpul care poartă o valoare ADUSĂ ÎN LEI de hook, și
 * fișierul care îl tipărește. Linia din hook e trecută ca dovadă.
 */
const VALORI_IN_LEI: ReadonlyArray<{
  fisier: string;
  camp: string;
  /** Unde se face conversia în lei, în `src/hooks/useReportData.ts`. */
  dovada: string;
}> = [
  // useFinancialReport: `revenueRon = toRon(sale_price, 'EUR', curs)`, apoi Σ.
  { fisier: `${TABS}/financial/FinancialTab.tsx`, camp: 'totalRevenue', dovada: 'inLei()' },
  { fisier: `${TABS}/financial/FinancialTab.tsx`, camp: 'avgDealSize', dovada: 'totalRevenue/n' },
  {
    fisier: `${TABS}/financial/FinancialTab.tsx`,
    camp: 'lastMonth.revenue',
    dovada: 'monthlyData',
  },
  { fisier: `${TABS}/financial/FinancialTab.tsx`, camp: 'row.revenue', dovada: 'monthlyData' },
  { fisier: `${TABS}/financial/FinancialTab.tsx`, camp: 'totals.revenue', dovada: 'monthlyData' },
  // useSalesReport: `entry.revenue += salePriceRon`.
  {
    fisier: `${TABS}/agents/AgentKPIGrid.tsx`,
    camp: 'agent.totalRevenue',
    dovada: 'entry.revenue',
  },
  {
    fisier: `${TABS}/agents/LeaderboardTable.tsx`,
    camp: 'row.totalRevenue',
    dovada: 'entry.revenue',
  },
  // useLeadFunnel: `entry.revenue += venitRon`.
  { fisier: `${TABS}/leads/LeadFunnelSection.tsx`, camp: 's.totalRevenue', dovada: 'venitRon' },
  {
    fisier: `${TABS}/leads/LeadFunnelSection.tsx`,
    camp: 's.avgRevenuePerLead',
    dovada: 'venitRon',
  },
  // useEntrepreneurDashboard: `toRon(list_price)` și `rulajSiProfit().venit`.
  {
    fisier: `${TABS}/dashboard/DashboardTab.tsx`,
    camp: 'totalStockValue',
    dovada: 'toRon(list_price)',
  },
  { fisier: `${TABS}/dashboard/DashboardTab.tsx`, camp: 'monthRevenue', dovada: 'rulajSiProfit' },
];

/**
 * Ce chiar e în EURO și trebuie să rămână așa: pipeline-ul însumează
 * `sales_pipeline.expected_price`, care nu trece prin nicio conversie.
 */
const VALORI_IN_EURO: ReadonlyArray<{ fisier: string; camp: string }> = [
  { fisier: `${TABS}/agents/AgentKPIGrid.tsx`, camp: 'agent.weightedPipeline' },
  { fisier: `${TABS}/agents/LeaderboardTable.tsx`, camp: 'row.weightedPipeline' },
  { fisier: `${TABS}/dashboard/DashboardTab.tsx`, camp: 'pipelineValue' },
];

/** Toate apelurile `fmt(<camp>, '<monedă>')` pentru un câmp dat. */
const monedeDeclarate = (sursa: string, camp: string): string[] => {
  const tipar = new RegExp(
    `fmt\\(\\s*${camp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*,\\s*'(RON|EUR)'`,
    'g'
  );
  return [...sursa.matchAll(tipar)].map((m) => m[1]);
};

describe('rulajul din rapoarte e declarat în moneda în care e calculat', () => {
  it.each(VALORI_IN_LEI)('$camp din $fisier e declarat RON (calculat în lei prin $dovada)', ({
    fisier,
    camp,
  }) => {
    const monede = monedeDeclarate(citeste(fisier), camp);
    expect(monede.length, `nu s-a găsit niciun fmt(${camp}, …) în ${fisier}`).toBeGreaterThan(0);
    expect(monede, `${camp} e calculat în LEI, dar se declară altfel`).toEqual(
      monede.map(() => 'RON')
    );
  });

  it.each(VALORI_IN_EURO)('$camp din $fisier rămâne EUR — nu trece prin nicio conversie', ({
    fisier,
    camp,
  }) => {
    const monede = monedeDeclarate(citeste(fisier), camp);
    expect(monede.length, `nu s-a găsit niciun fmt(${camp}, …) în ${fisier}`).toBeGreaterThan(0);
    expect(monede).toEqual(monede.map(() => 'EUR'));
  });

  it('„Venit MTD" de pe ecranul agentului ascultă comutatorul, nu un € fix', () => {
    const sursa = citeste(`${TABS}/home/PacingSection.tsx`);
    // `me.totalRevenue` vine din aceeași agregare ca leaderboard-ul, deci e în
    // LEI. Un `Intl.NumberFormat` local cu `currency: 'EUR'` îi punea simbolul €
    // pe o valoare în lei ȘI ignora comutatorul RON/EUR din antet.
    expect(sursa, 'PacingSection își face propriul formatator de euro').not.toMatch(
      /currency:\s*'EUR'/
    );
    expect(sursa, 'PacingSection trebuie să folosească useCurrencyFormat').toContain(
      'useCurrencyFormat'
    );
  });
});
