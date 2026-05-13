import { KpiSnapshotCard, type KpiSnapshotCardProps } from './KpiSnapshotCard';

export interface KpiStripProps {
  title?: string;
  cards: KpiSnapshotCardProps[];
}

/**
 * Strip of 2-5 KpiSnapshotCard tiles with an optional small uppercase
 * section label. Grid responds 2/3/5 cols by breakpoint, matching the
 * CustomersKpiCards layout exactly.
 */
export const KpiStrip = ({ title, cards }: KpiStripProps) => (
  <div className="mb-6">
    {title && (
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
        {title}
      </p>
    )}
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
      {cards.map((c) => (
        <KpiSnapshotCard key={c.label} {...c} />
      ))}
    </div>
  </div>
);
