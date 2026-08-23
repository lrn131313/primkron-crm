import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { SablonFacturaAbonament } from '@/components/admin/SablonFacturaAbonament';
import { Button } from '@/components/ui/button';
import { useFacturaMeaDeAbonament } from '@/hooks/useFacturileMeleDeAbonament';

/**
 * Foaia A4 a unei facturi de abonament, aşa cum o vede DEALERUL — actul pe care
 * i-l duce contabilului.
 *
 * E aceeaşi foaie pe care o vede staff-ul Primkron
 * (`AdminFacturaAbonamentPrint`), desenată de acelaşi şablon. Ce diferă e
 * fereastra prin care se ia hârtia: `factura_mea_de_abonament` întoarce foaia
 * DOAR dacă pe ea scrie numele firmei tale, iar câmpurile de casă (cine a
 * emis-o, calea XML-ului, mesajele de la ANAF) nu ies deloc din bază.
 *
 * Pagina stă DINADINS în afara layout-ului aplicaţiei: la imprimare trebuie să
 * iasă doar foaia, nu şi bara laterală. Fiind în afara layout-ului, derularea e
 * treaba paginii — de-aia învelişul are `h-screen overflow-y-auto` (clasa de
 * buguri „paginile din afara layout-ului nu derulau").
 */
export default function FacturaAbonamentPrint() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  /* `isPending`, nu `isLoading`: o întrebare pusă pe pauză (fără reţea) are
     `isLoading` fals şi `data` gol, iar pagina ieşea albă sub o bară cu un
     buton stins şi niciun cuvânt. */
  const { data, isPending, error } = useFacturaMeaDeAbonament(invoiceId);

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
          <Link to="/setari/plan">
            <ArrowLeft className="h-4 w-4" />
            Înapoi la Plan
          </Link>
        </Button>
        <Button size="sm" className="gap-2" disabled={!data} onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Tipărește
        </Button>
      </div>

      {isPending ? (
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
