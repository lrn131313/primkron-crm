import { ExternalLink } from 'lucide-react';

/** Cuvântul pe care baza îl scrie pentru fiecare fel de piedică, plus cum se
 *  spune pe româneşte când se adună mai multe.
 *
 *  🟥 O SINGURĂ listă. Tipul se DERIVĂ din ea (`keyof typeof`), ca să nu poată
 *  exista un cuvânt în tip fără rând în hartă. Aşa s-a stricat pe 22 aug 2026:
 *  baza a început să trimită `car` (maşina vândută clientului), harta n-avea
 *  rândul, iar la DOUĂ maşini ecranul crăpa — `AGGREGATE_META['car']` era
 *  `undefined`, iar `.plural` pe `undefined` aruncă. Cu o singură maşină nu se
 *  vedea, fiindcă ramura „una singură" nu atinge harta.
 *
 *  Cine ştie ce cuvinte scrie baza: proba din `__tests__`, care citeşte
 *  MIGRĂRILE, nu o copie a lor. */
const AGGREGATE_META = {
  sale: { singular: 'vânzare', plural: 'vânzări', module: 'Vânzări', moduleRoute: '/vanzari' },
  contract: {
    singular: 'document',
    plural: 'documente',
    module: 'Documente',
    moduleRoute: '/documente',
  },
  invoice: { singular: 'factură', plural: 'facturi', module: 'Facturi', moduleRoute: '/facturi' },
  test_drive: {
    singular: 'test drive',
    plural: 'test drive-uri',
    module: 'Test Drive',
    moduleRoute: '/test-drive',
  },
  service_order: {
    singular: 'comandă service',
    plural: 'comenzi service',
    module: 'Service',
    moduleRoute: '/service',
  },
  reservation: {
    singular: 'rezervare activă',
    plural: 'rezervări active',
    module: 'Mașini',
    moduleRoute: '/masini',
  },
  /* 🟥 Fără „activă". Până pe 22 aug 2026 doar sarcinile deschise ţineau rândul
     pe loc, deci cuvântul era adevărat. Ownerul a schimbat regula — „nimic nu
     dispare, chiar dacă e finalizată sau anulată" — iar baza nu mai filtrează
     pe `status`. Ecranul scria „2 sarcini active" pentru două sarcini
     `completed`. Cele închise se recunosc după „· închisă", scris de bază pe
     rândul fiecăreia. (Rezervarea, mai sus, RĂMÂNE „activă": acolo baza chiar
     filtrează, cu `released_at IS NULL`.) */
  task: {
    singular: 'sarcină',
    plural: 'sarcini',
    module: 'Task-uri',
    moduleRoute: '/sarcini',
  },
  customer_document: {
    singular: 'document personal',
    plural: 'documente personale',
    module: 'Clienți',
    moduleRoute: '/clienti',
  },
  car_document: {
    singular: 'document tehnic',
    plural: 'documente tehnice',
    module: 'Mașini',
    moduleRoute: '/masini',
  },
  payments: { singular: 'plată', plural: 'plăți', module: 'Vânzări', moduleRoute: '/vanzari' },
  car: {
    singular: 'mașină vândută',
    plural: 'mașini vândute',
    module: 'Mașini',
    moduleRoute: '/masini',
  },
} as const satisfies Record<
  string,
  { singular: string; plural: string; module: string; moduleRoute: string }
>;

/** Cuvintele pe care ecranul le ştie — valoare, ca să se poată citi din probe. */
export const CUVINTE_DE_PIEDICA = Object.keys(AGGREGATE_META) as DeleteBlockerEntityType[];

/** Cum se numeşte, pe româneşte, rândul pe care omul încearcă să-l şteargă.
 *
 *  🟥 Îndemnul de sub rândul adunat era o propoziţie scrisă de mână, cu
 *  substantivul lipit în ea: `caută clientul „${parentLabel}"`. Componenta e
 *  folosită de ŞASE ferestre, dar ştia numele părintelui, nu FELUL lui — aşa că
 *  fişa maşinii scria „caută clientul «Ford Mustang Mach-E (2024)»". Maşina era
 *  numită client. (Măsurat în browser pe 22 aug 2026.)
 *
 *  Două forme, fiindcă româna cere două: „caută **mașina**" şi „pe pagina
 *  **mașinii**". */
const FEL_DE_PARINTE = {
  client: { peNume: 'clientul', paginaLui: 'pagina clientului' },
  masina: { peNume: 'mașina', paginaLui: 'pagina mașinii' },
  vanzare: { peNume: 'vânzarea', paginaLui: 'pagina vânzării' },
  factura: { peNume: 'factura', paginaLui: 'pagina facturii' },
  comanda_service: { peNume: 'comanda de service', paginaLui: 'pagina comenzii' },
  lead: { peNume: 'lead-ul', paginaLui: 'pagina lead-ului' },
} as const satisfies Record<string, { peNume: string; paginaLui: string }>;

export type FelDeParinte = keyof typeof FEL_DE_PARINTE;

export type DeleteBlockerEntityType = keyof typeof AGGREGATE_META;

export type DeleteBlocker = {
  entity_type: DeleteBlockerEntityType;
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
  /** Optional human-readable name of the parent entity (customer/car/sale) —
   *  used in aggregated hints ("Caută [parentName] în modulul Test Drive"). */
  parentLabel?: string;
  /** Ce fel de rând se şterge. 🟥 OBLIGATORIU: dacă mâine apare a şaptea
   *  fereastră, `tsc` o opreşte până spune ce fel de părinte are — altfel ar
   *  moşteni tăcut cuvântul primei ferestre scrise, cum a păţit maşina, care
   *  era numită „clientul". */
  felParinte: FelDeParinte;
}

/** Shared blocker list. Renders blockers from `get_*_delete_blockers` as
 *  target=_blank links so the user can navigate without losing the dialog
 *  context (INV-48).
 *
 *  When a single entity_type has multiple entries, aggregates them into one
 *  row ("9 test drive-uri") with a link to the module index — keeps the
 *  dialog readable even with many dependencies. */
export function DeleteBlockersList({
  blockers,
  heading,
  footer,
  parentLabel,
  felParinte,
}: DeleteBlockersListProps) {
  const parinte = FEL_DE_PARINTE[felParinte];
  // Group by entity_type so we can aggregate multi-entry sections.
  const grouped = new Map<DeleteBlockerEntityType, DeleteBlocker[]>();
  for (const b of blockers) {
    const arr = grouped.get(b.entity_type);
    if (arr) arr.push(b);
    else grouped.set(b.entity_type, [b]);
  }

  // Render rows: aggregate when >= 2; individual when 1.
  // If aggregated entries all share one route (e.g. customer_documents all
  // point to /clienti/:id#documente), link to that shared route; otherwise
  // fall back to the module index.
  type Row =
    | { kind: 'one'; blocker: DeleteBlocker }
    | {
        kind: 'aggregate';
        entityType: DeleteBlockerEntityType;
        count: number;
        sharedRoute: string | null;
      };
  const rows: Row[] = [];
  for (const [entityType, arr] of grouped) {
    if (arr.length === 1) {
      rows.push({ kind: 'one', blocker: arr[0] });
    } else {
      const uniqueRoutes = new Set(arr.map((b) => b.route));
      rows.push({
        kind: 'aggregate',
        entityType,
        count: arr.length,
        sharedRoute: uniqueRoutes.size === 1 ? arr[0].route : null,
      });
    }
  }

  return (
    <div className="space-y-1.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-left">
      <p className="text-sm font-semibold text-foreground">{heading}</p>
      <ul className="space-y-1 text-sm">
        {rows.map((row) => {
          if (row.kind === 'one') {
            const b = row.blocker;
            return (
              <li key={`${b.entity_type}-${b.id}`} className="flex items-start gap-2">
                <span
                  className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-foreground"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-0.5">
                  <a
                    href={b.route}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-foreground hover:text-primary hover:underline underline-offset-2"
                  >
                    <span>{b.label}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                  {b.hint ? <span className="text-xs text-muted-foreground">{b.hint}</span> : null}
                </div>
              </li>
            );
          }
          const meta = AGGREGATE_META[row.entityType];
          const aggregateLabel = `${row.count} ${row.count === 1 ? meta.singular : meta.plural}`;
          const aggregateRoute = row.sharedRoute ?? meta.moduleRoute;
          const hintText = row.sharedRoute
            ? `vezi-le pe ${parinte.paginaLui}`
            : parentLabel
              ? `caută ${parinte.peNume} „${parentLabel}" în modulul ${meta.module}`
              : `vezi-le în modulul ${meta.module}`;
          return (
            <li key={`agg-${row.entityType}`} className="flex items-start gap-2">
              <span
                className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-foreground"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-0.5">
                <a
                  href={aggregateRoute}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-foreground hover:text-primary hover:underline underline-offset-2"
                >
                  <span>{aggregateLabel}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
                <span className="text-xs text-muted-foreground">{hintText}</span>
              </div>
            </li>
          );
        })}
      </ul>
      {footer ? <p className="pt-1 text-xs text-muted-foreground">{footer}</p> : null}
    </div>
  );
}
