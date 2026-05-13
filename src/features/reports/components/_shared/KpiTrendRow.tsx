import { KpiTrendCard, type KpiTrendCardProps } from './KpiTrendCard';

export interface KpiTrendRowProps {
  title?: string;
  cards: KpiTrendCardProps[];
}

/** Row of 2-4 KpiTrendCard tiles with an optional uppercase section label. */
export const KpiTrendRow = ({ title, cards }: KpiTrendRowProps) => (
  <div className="mb-6">
    {title && (
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
        {title}
      </p>
    )}
    <div className="grid gap-4 grid-cols-1 md:grid-cols-3">
      {cards.map((c) => (
        <KpiTrendCard key={c.label} {...c} />
      ))}
    </div>
  </div>
);
