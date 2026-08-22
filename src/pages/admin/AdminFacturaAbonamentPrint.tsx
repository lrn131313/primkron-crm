import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { SablonFacturaAbonament } from '@/components/admin/SablonFacturaAbonament';
import { Button } from '@/components/ui/button';
import {
  useFacturaAbonament,
  usePrevizualizareFacturaAbonament,
} from '@/hooks/useFacturiAbonamente';

/**
 * Foaia A4 a unei facturi de abonament + butonul de tipărire. Două moduri:
 *
 * - `…/:invoiceId/tiparire` — factura EMISĂ, așa cum e înghețată în bază;
 * - `…/:subscriptionId/previzualizare` — cum AR arăta factura dacă s-ar emite
 *   acum. Nu se scrie nimic, nu se taie niciun număr; banner + filigran
 *   „PREVIZUALIZARE", ca hârtia tipărită din greșeală să nu poată trece
 *   drept factură reală. Baza garantează că previzualizarea și emiterea dau
 *   aceleași date (aceeași formulă internă, probat câmp cu câmp).
 *
 * Pagina stă DINADINS în afara `AdminLayout`: la imprimare trebuie să iasă
 * doar foaia, nu și bara laterală a adminului. Bara de sus (înapoi/tipărește)
 * dispare singură la imprimare (`print:hidden`).
 *
 * Fiind în afara layout-ului, derularea e treaba paginii — de-aia învelișul
 * are `h-screen overflow-y-auto` (clasa de buguri „paginile din afara
 * layout-ului nu derulau", măsurată pe 7 ecrane).
 */
export default function AdminFacturaAbonamentPrint() {
  const { invoiceId, subscriptionId } = useParams<{
    invoiceId?: string;
    subscriptionId?: string;
  }>();
  const ePrevizualizare = Boolean(subscriptionId);

  // Ambele hook-uri rulează mereu (regula hook-urilor); fiecare e oprit prin
  // `enabled` când nu are id-ul lui, deci doar unul chiar întreabă baza.
  const emisa = useFacturaAbonament(invoiceId);
  const previzualizata = usePrevizualizareFacturaAbonament(subscriptionId);
  const { data, isLoading, error } = ePrevizualizare ? previzualizata : emisa;

  return (
    <div className="h-screen overflow-y-auto bg-muted/40 print:h-auto print:overflow-visible print:bg-white">
      {/* Foaia e deja A4 cu marginile ei; imprimanta nu mai adaugă nimic.
          `print-color-adjust` păstrează portocaliul din antetul tabelului —
          altfel browserul „economisește" cerneala și scoate tabelul alb. */}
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
          Tipărește
        </Button>
      </div>

      {ePrevizualizare && (
        <div className="mx-auto mb-3 w-full max-w-[210mm] rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 print:hidden">
          Previzualizare — nicio factură nu s-a emis și niciun număr nu s-a tăiat. Așa va arăta
          factura clientului la emitere.
        </div>
      )}

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : error ? (
        <AdminStateBlock variant="error" message="Factura nu s-a putut încărca." />
      ) : data ? (
        <div className="relative mx-auto mb-8 w-fit shadow-lg print:mb-0 print:shadow-none">
          <SablonFacturaAbonament date={data} />
          {ePrevizualizare && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <span
                style={{
                  transform: 'rotate(-30deg)',
                  fontSize: '46pt',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  color: 'rgba(217, 83, 30, 0.1)',
                  fontFamily: "'Poppins', sans-serif",
                  whiteSpace: 'nowrap',
                }}
              >
                PREVIZUALIZARE
              </span>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
