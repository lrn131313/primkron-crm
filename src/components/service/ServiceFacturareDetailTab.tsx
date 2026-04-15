import { Receipt } from 'lucide-react';

export function ServiceFacturareDetailTab() {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Receipt className="h-4 w-4 text-primary" />
          Facturare
        </h3>
      </div>
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Receipt className="h-12 w-12 text-muted-foreground/40 mb-3" />
        <p className="text-sm text-muted-foreground">
          Secțiunea Facturare va fi disponibilă în curând.
        </p>
      </div>
    </div>
  );
}
