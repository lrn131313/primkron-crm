import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { SablonFacturaAbonament } from '@/components/admin/SablonFacturaAbonament';
import { Button } from '@/components/ui/button';
import { useFacturaAbonament } from '@/hooks/useFacturiAbonamente';

/**
 * Foaia A4 a unei facturi de abonament + butonul de tipărire.
 *
 * Pagina stă DINADINS în afara `AdminLayout`: la imprimare trebuie să iasă
 * doar foaia, nu şi bara laterală a adminului. Bara de sus (înapoi/tipăreşte)
 * dispare singură la imprimare (`print:hidden`).
 *
 * Fiind în afara layout-ului, derularea e treaba paginii — de-aia învelişul
 * are `h-screen overflow-y-auto` (clasa de buguri „paginile din afara
 * layout-ului nu derulau", măsurată pe 7 ecrane).
 */
export default function AdminFacturaAbonamentPrint() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const { data, isLoading, error } = useFacturaAbonament(invoiceId);

  return (
    <div className="h-screen overflow-y-auto bg-muted/40 print:h-auto print:overflow-visible print:bg-white">
      {/* Foaia e deja A4 cu marginile ei; imprimanta nu mai adaugă nimic.
          `print-color-adjust` păstrează portocaliul din antetul tabelului —
          altfel browserul „economiseşte" cerneala şi scoate tabelul alb. */}
      <style>{`
        @page { size: A4; margin: 0; }
        @media print {
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="mx-auto flex w-full max-w-[210mm] items-center justify-between px-1 py-3 print:hidden">
        <Button asChild variant="ghost" size="sm" className="gap-2">
          <Link to="/administrare/facturi-abonamente">
            <ArrowLeft className="h-4 w-4" />
            Înapoi la listă
          </Link>
        </Button>
        <Button size="sm" className="gap-2" disabled={!data} onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Tipăreşte
        </Button>
      </div>

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : error ? (
        <AdminStateBlock variant="error" message="Factura nu s-a putut încărca." />
      ) : data ? (
        <div className="mx-auto mb-8 w-fit shadow-lg print:mb-0 print:shadow-none">
          <SablonFacturaAbonament date={data} />
        </div>
      ) : null}
    </div>
  );
}
