import { useMemo } from 'react';
import { KpiTrendRow } from '@/features/reports/components/_shared/KpiTrendRow';
import { useLeadFunnel } from '@/hooks/useReportData';

const monthRange = () => {
  const now = new Date();
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now };
};

export const PersonalFunnelSection = () => {
  const { from, to } = useMemo(monthRange, []);
  const mineQ = useLeadFunnel({ from, to, agentIds: [], brands: [] });

  const cards = [
    {
      label: 'Lead → Test Drive',
      value: `${mineQ.testDriveRate}%`,
      deltaPct: null,
      sparkline: [],
    },
    {
      label: 'Lead → Vânzare',
      value: `${mineQ.convertedRate}%`,
      deltaPct: null,
      sparkline: [],
    },
    {
      label: 'Ciclu mediu (zile)',
      value: mineQ.avgCycleTimeDays,
      deltaPct: null,
      sparkline: [],
    },
  ];

  return (
    <section className="mb-8">
      <h2 className="text-sm font-semibold mb-3">Funnel-ul meu</h2>
      <KpiTrendRow cards={cards} />
    </section>
  );
};
