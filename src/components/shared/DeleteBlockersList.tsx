import { ExternalLink } from 'lucide-react';

export type DeleteBlocker = {
  entity_type: 'sale' | 'contract' | 'invoice' | 'test_drive' | 'service_order' | 'payments';
  id: string;
  label: string;
  route: string;
  hint: string | null;
};

interface DeleteBlockersListProps {
  blockers: DeleteBlocker[];
  /** Heading inside the warning box (e.g. "Nu poți șterge clientul:") */
  heading: string;
  /** Hint footer (e.g. "Șterge mai întâi aceste înregistrări.") */
  footer?: string;
}

/** Shared blocker list used by DeleteCarDialog, DeleteCustomerDialog,
 *  DeleteSaleDialog. Renders blockers from `get_*_delete_blockers` as
 *  target=_blank links so the user can navigate to each blocking entity
 *  without losing the dialog context (INV-48). */
export function DeleteBlockersList({ blockers, heading, footer }: DeleteBlockersListProps) {
  return (
    <div className="space-y-1.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-left">
      <p className="text-sm font-semibold text-foreground">{heading}</p>
      <ul className="space-y-1 text-sm">
        {blockers.map((b) => (
          <li key={`${b.entity_type}-${b.id}`} className="flex flex-col gap-0.5">
            <a
              href={b.route}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-foreground hover:text-primary hover:underline underline-offset-2"
            >
              <span>{b.label}</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
            {b.hint ? <span className="text-xs text-muted-foreground pl-0">{b.hint}</span> : null}
          </li>
        ))}
      </ul>
      {footer ? <p className="pt-1 text-xs text-muted-foreground">{footer}</p> : null}
    </div>
  );
}
