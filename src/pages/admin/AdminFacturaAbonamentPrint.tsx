import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { SablonFacturaAbonament } from '@/components/admin/SablonFacturaAbonament';
import { Button } from '@/components/ui/button';
import {
  esteProblema,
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

  /* Perioada cerută din listă, purtată prin adresă. Aşa hârtia din
     previzualizare e chiar cea care se va emite: dacă ar fi rămas doar în
     fereastra de dinainte, aici s-ar fi desenat altceva — sau, mai rău, tot
     refuzul, iar omul n-ar fi înţeles de ce. */
  const [parametri] = useSearchParams();
  const deLa = parametri.get('de');
  const panaLa = parametri.get('pana');
  const perioadaCeruta = deLa && panaLa ? { deLa, panaLa } : null;

  /* 🟥 Și SUMA vine pe adresă, din aceeași fereastră. Fără ea, „Vezi hârtia"
     ar fi desenat prețul din raft al planului, iar omul ar fi tăiat numărul
     uitându-se la altă sumă decât cea pe care o confirmă apoi.
     Se cer amândouă: baza refuză o jumătate, iar aici o jumătate ar însemna o
     foaie care nu se potrivește cu ce se emite. */
  const bazaScrisa = Number(parametri.get('baza'));
  const tvaScris = Number(parametri.get('tva'));
  const sumaCeruta =
    parametri.has('baza') &&
    parametri.has('tva') &&
    Number.isFinite(bazaScrisa) &&
    Number.isFinite(tvaScris)
      ? { baza: bazaScrisa, tva: tvaScris }
      : null;

  // Ambele hook-uri rulează mereu (regula hook-urilor); fiecare e oprit prin
  // `enabled` când nu are id-ul lui, deci doar unul chiar întreabă baza.
  const emisa = useFacturaAbonament(invoiceId);
  const previzualizata = usePrevizualizareFacturaAbonament(
    subscriptionId,
    perioadaCeruta,
    sumaCeruta
  );
  const { data, isLoading, error } = ePrevizualizare ? previzualizata : emisa;

  /* 🟥 Previzualizarea poate întoarce, în locul foii, motivul pentru care
     factura nu se poate emite — aceleași cuvinte pe care le-ar da butonul.
     Fără ramura asta, șablonul ar fi primit un obiect fără `factura` și ar fi
     desenat o hârtie goală, adică o minciună liniștită. */
  const problema = ePrevizualizare && data && esteProblema(data) ? data : null;
  const foaia = data && !esteProblema(data) ? data : null;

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
        <Button size="sm" className="gap-2" disabled={!foaia} onClick={() => window.print()}>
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
      ) : problema ? (
        <div className="mx-auto w-full max-w-[210mm] rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-medium">Factura asta nu se poate emite încă.</p>
          <p className="mt-1">{problema.problema}</p>
          {problema.hint ? <p className="mt-2 text-amber-800">{problema.hint}</p> : null}
        </div>
      ) : foaia ? (
        <div className="relative mx-auto mb-8 w-fit shadow-lg print:mb-0 print:shadow-none">
          <SablonFacturaAbonament date={foaia} />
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
