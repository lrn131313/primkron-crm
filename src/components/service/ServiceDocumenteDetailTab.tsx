import { FileText } from 'lucide-react';

export function ServiceDocumenteDetailTab() {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center gap-2 mb-4">
        <FileText className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">Documente</h3>
      </div>
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <FileText className="h-12 w-12 text-muted-foreground/40 mb-3" />
        <p className="text-sm text-muted-foreground">
          Secțiunea Documente va fi disponibilă în curând.
        </p>
      </div>
    </div>
  );
}
