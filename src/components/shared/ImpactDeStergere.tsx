import { randuriDeImpact } from '@/lib/stergere/impactDeStergere';

interface ImpactDeStergereProps {
  /** Ce a întors `get_*_delete_impact`. Se arată TOT ce e în el. */
  impact: unknown;
  /** Când există și blocaje, textul se schimbă în „În plus, …". */
  blocat?: boolean;
}

/**
 * Cele două liste de dinaintea ștergerii: ce moare și ce rămâne fără legătură.
 *
 * Ecranul nu mai alege ce arată — vezi `src/lib/stergere/impactDeStergere.ts`
 * pentru de ce (pe scurt: fereastra mașinii arăta 1 din 17 lucruri atinse).
 */
export function ImpactDeStergere({ impact, blocat = false }: ImpactDeStergereProps) {
  const { seSterg, pierdLegatura } = randuriDeImpact(impact);
  if (seSterg.length === 0 && pierdLegatura.length === 0) return null;

  return (
    <div className="space-y-3">
      {seSterg.length > 0 ? (
        <div className="space-y-1.5 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-left">
          <p className="text-sm font-medium text-foreground">
            {blocat ? 'În plus, se vor șterge automat:' : 'Vor fi șterse:'}
          </p>
          <ul className="space-y-0.5 text-sm">
            {seSterg.map((it) => (
              <li key={it.cheie} className="flex items-baseline gap-2">
                <span className="font-medium tabular-nums">{it.numar}</span>
                <span>{it.eticheta}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {pierdLegatura.length > 0 ? (
        <div className="space-y-1.5 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-left">
          <p className="text-sm font-medium text-foreground">Rămân în CRM, dar fără legătură:</p>
          <ul className="space-y-0.5 text-sm">
            {pierdLegatura.map((it) => (
              <li key={it.cheie} className="flex items-baseline gap-2">
                <span className="font-medium tabular-nums">{it.numar}</span>
                <span>{it.eticheta}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
