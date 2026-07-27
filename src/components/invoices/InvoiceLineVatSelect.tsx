import { Loader2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUpdateInvoiceLineVatRate } from '@/hooks/useInvoices';
import { COTE_TVA } from '@/lib/fiscal/cotaTva';

interface InvoiceLineVatSelectProps {
  invoiceId: string;
  lineId: string;
  cota: number;
  /** Ciornele se pot corecta; ce a plecat la ANAF, nu. */
  editabil: boolean;
  /** Motivul pentru care nu se poate edita — se arată în tooltip. */
  motivBlocare?: string;
}

/**
 * Cota de TVA a unei linii, editabilă direct acolo unde e afișată.
 *
 * Schimbarea PĂSTREAZĂ totalul cu TVA al liniei și mută doar împărțirea între
 * bază și taxă — factura continuă să corespundă prețului negociat cu clientul.
 * Totalurile din antet se recalculează în aceeași operațiune, fiindcă ANAF
 * verifică egalitatea lor cu suma liniilor (BR-CO-10, BR-CO-15).
 */
export function InvoiceLineVatSelect({
  invoiceId,
  lineId,
  cota,
  editabil,
  motivBlocare,
}: InvoiceLineVatSelectProps) {
  const schimbaCota = useUpdateInvoiceLineVatRate();
  const inCurs = schimbaCota.isPending && schimbaCota.variables?.lineId === lineId;

  if (!editabil) {
    const text = <span className="tabular-nums">{cota}%</span>;
    if (!motivBlocare) return text;
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="tabular-nums cursor-help border-b border-dotted border-muted-foreground/50">
            {cota}%
          </span>
        </TooltipTrigger>
        <TooltipContent>{motivBlocare}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div className="flex items-center justify-end gap-1.5">
      {inCurs && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      <Select
        value={String(cota)}
        disabled={inCurs}
        onValueChange={(v) => schimbaCota.mutate({ invoiceId, lineId, cotaNoua: Number(v) })}
      >
        {/* Eticheta din listă e descriptivă („21% — cotă standard"); în tabel
            încape doar procentul, așa că valoarea afișată e dată explicit. */}
        <SelectTrigger className="h-8 w-[86px] ml-auto tabular-nums" aria-label="Cotă TVA">
          <SelectValue>{cota}%</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {COTE_TVA.map((c) => (
            <SelectItem key={c.valoare} value={String(c.valoare)}>
              {c.eticheta}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
