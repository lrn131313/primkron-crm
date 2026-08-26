import { endOfMonth, format, startOfMonth, subDays, subMonths } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertTriangle, Eye } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PerioadaCeruta, SumaCeruta } from '@/hooks/useFacturiAbonamente';
import { COTA_TVA_STANDARD } from '@/lib/fiscal/cotaTva';
import { type SumaScrisa, socotesteSuma } from '@/lib/invoices/sumaDeFacturat';

/**
 * „Pentru ce perioadă?" — întrebarea pusă când baza nu știe răspunsul.
 *
 * ## De ce există
 *
 * Rândul de abonament ține perioada în `current_period_start`/`_end`, o pereche
 * care se mișcă DOAR când Stripe reînnoiește. Pe un abonament care n-a fost
 * încă reînnoit niciodată, începutul e ziua în care s-a născut rândul, iar
 * sfârșitul e undeva la anul — un interval de 12 luni, la care linia facturii
 * ar cere prețul uneia. Baza refuză, și bine face.
 *
 * Refuzul singur n-ajută însă pe nimeni: fără ecranul ăsta, butonul „Generează"
 * ar fi rămas mort pentru toate rândurile. Așa, cine ȘTIE ce s-a prestat o
 * spune, iar baza verifică mai departe tot ce verifica și înainte — durata,
 * suprapunerea cu alte facturi, numărul tăiat o singură dată.
 *
 * ## Zile, nu clipe
 *
 * Se cer prima și ULTIMA zi prestată, exact cum se scriu pe hârtie
 * („01.09.2026 – 30.09.2026"). Ziua următoare o adaugă baza, fiindcă înăuntru
 * intervalul e deschis la dreapta — altfel 1 octombrie ar apărea și pe factura
 * lui septembrie, și pe a lui octombrie.
 *
 * ## Și suma, când nu e cea din raft
 *
 * 🟥 Prețul trăiește doar pe PLAN, același pentru toți. Dar dealerii se aduc
 * bătând la ușă, iar acolo se negociază: un Gold dat cu 350 în loc de 414 ar fi
 * primit o factură pe 414 — altă sumă decât cea din bancă.
 *
 * Câmpul e OPȚIONAL. Gol înseamnă prețul plin al planului, adică exact ce se
 * întâmpla și înainte; nu se cere nimic în plus de la cine n-are ce negocia.
 */

interface Props {
  subscriptionId: string | null;
  dealer: string;
  motiv: string | null;
  /** Prețul din raft al planului — arătat ca reper, când câmpul e gol. */
  pretulPlanului: number | null;
  /**
   * Perioada pe care o ȘTIE deja baza, dacă o știe.
   *
   * 🟥 Capetele vin așa cum le ține baza: sfârșitul e clipa în care începe
   * perioada următoare (1 octombrie), nu ultima zi prestată (30 septembrie).
   * Aici se scade ziua la loc, fiindcă fereastra cere ce se scrie pe hârtie.
   * Fără scădere, un rând deschis și confirmat fără nicio schimbare ar fi
   * facturat o zi în plus — tăcut.
   */
  perioadaDinBaza: { start: string | null; end: string | null } | null;
  seEmite: boolean;
  onInchide: () => void;
  onConfirma: (perioada: PerioadaCeruta, suma: SumaCeruta | null) => void;
}

const ZI = 'yyyy-MM-dd';

/** Sumele în lei se scriu cu virgulă și două zecimale. */
const lei = (x: number): string =>
  x.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const NIMIC_SCRIS: SumaScrisa = { pret: '', cuTvaInclus: false, tvaManual: null };

/** Luna TRECUTĂ — abonamentul se facturează după ce a fost prestat. */
function lunaImplicita(): PerioadaCeruta {
  const luna = subMonths(new Date(), 1);
  return {
    deLa: format(startOfMonth(luna), ZI),
    panaLa: format(endOfMonth(luna), ZI),
  };
}

/**
 * De unde se pleacă: de la ce știe baza, dacă știe, altfel de la luna trecută.
 *
 * Când rândul are deja o perioadă bună, fereastra trebuie s-o arate NESCHIMBATĂ
 * — altfel deschiderea ei ar rescrie tăcut ce se facturează.
 */
function perioadaDePornire(start: string | null, end: string | null): PerioadaCeruta {
  if (!start || !end) return lunaImplicita();
  const deLa = format(new Date(start), ZI);
  const panaLa = format(subDays(new Date(end), 1), ZI);
  return panaLa < deLa ? lunaImplicita() : { deLa, panaLa };
}

export function DialogPerioadaFactura({
  subscriptionId,
  dealer,
  motiv,
  pretulPlanului,
  perioadaDinBaza,
  seEmite,
  onInchide,
  onConfirma,
}: Props) {
  /* 🟥 Cele două capete se scot ca ȘIRURI înainte de efect. Dacă efectul ar
     depinde de obiectul întreg, s-ar reporni la fiecare redesenare — obiectele
     se compară pe identitate, nu pe conținut — și ar șterge ziua tocmai
     tastată de om. Șirurile se compară pe valoare, deci se repornește doar
     când chiar se schimbă rândul. */
  const startDinBaza = perioadaDinBaza?.start ?? null;
  const panaDinBaza = perioadaDinBaza?.end ?? null;

  const [perioada, setPerioada] = useState<PerioadaCeruta>(lunaImplicita);
  const [scris, setScris] = useState<SumaScrisa>(NIMIC_SCRIS);

  /* La fiecare deschidere se pleacă din nou de la luna trecută și de la suma
     goală: altfel al doilea dealer ar moșteni în tăcere zilele ȘI prețul
     negociat pentru primul — adică ar primi o factură pe banii altuia. */
  useEffect(() => {
    if (subscriptionId) {
      setPerioada(perioadaDePornire(startDinBaza, panaDinBaza));
      setScris(NIMIC_SCRIS);
    }
  }, [subscriptionId, startDinBaza, panaDinBaza]);

  const suma = socotesteSuma(scris);
  const sumaBuna = suma === null || suma.problema === null;
  const inversate = perioada.panaLa < perioada.deLa;
  const gata = Boolean(perioada.deLa && perioada.panaLa) && !inversate && sumaBuna;

  /** Ce se trimite mai departe. `null` = prețul din raft. */
  const deTrimis: SumaCeruta | null =
    suma && suma.problema === null ? { baza: suma.baza, tva: suma.tva } : null;

  const linkPrevizualizare =
    `/administrare/facturi-abonamente/${subscriptionId}/previzualizare` +
    `?de=${perioada.deLa}&pana=${perioada.panaLa}` +
    (deTrimis ? `&baza=${deTrimis.baza}&tva=${deTrimis.tva}` : '');

  return (
    <Dialog open={Boolean(subscriptionId)} onOpenChange={(deschis) => !deschis && onInchide()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ce scrie pe factură</DialogTitle>
          <DialogDescription>
            Factura pentru <span className="font-medium text-foreground">{dealer}</span>. Prima și
            ultima zi prestată — exact cum vor apărea pe hârtie — și, dacă ai negociat alt preț, cât
            ai încasat.
          </DialogDescription>
        </DialogHeader>

        {motiv ? (
          <div className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{motiv}</p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="perioada-de-la">Prima zi</Label>
            <Input
              id="perioada-de-la"
              type="date"
              value={perioada.deLa}
              onChange={(e) => setPerioada((p) => ({ ...p, deLa: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="perioada-pana-la">Ultima zi</Label>
            <Input
              id="perioada-pana-la"
              type="date"
              value={perioada.panaLa}
              onChange={(e) => setPerioada((p) => ({ ...p, panaLa: e.target.value }))}
            />
          </div>
        </div>

        <div className="space-y-2 rounded-md border p-3">
          <div className="flex items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="suma-pret">Cât ai încasat (lei)</Label>
              <Input
                id="suma-pret"
                inputMode="decimal"
                placeholder={
                  pretulPlanului === null
                    ? 'prețul planului'
                    : `${lei(pretulPlanului)} — prețul planului`
                }
                value={scris.pret}
                onChange={(e) => setScris((s) => ({ ...s, pret: e.target.value }))}
              />
            </div>
            {/* `htmlFor` pe id, nu eticheta înfășurată în jurul bifei: Radix
                desenează un `button role="checkbox"`, nu un `input` nativ, așa
                că înfășurarea nu leagă nimic — nici pentru cititorul de ecran,
                nici pentru clic. */}
            <div className="flex items-center gap-2 pb-2.5">
              <Checkbox
                id="suma-cu-tva"
                checked={scris.cuTvaInclus}
                onCheckedChange={(v) => setScris((s) => ({ ...s, cuTvaInclus: v === true }))}
              />
              <Label htmlFor="suma-cu-tva" className="text-sm font-normal">
                cu TVA inclus
              </Label>
            </div>
          </div>

          {suma === null ? (
            <p className="text-xs text-muted-foreground">
              Lasă gol dacă a plătit prețul întreg al planului. Scrie o sumă doar dacă ai negociat
              altceva.
            </p>
          ) : (
            <>
              <div className="flex items-end gap-3">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="suma-tva" className="text-xs font-normal text-muted-foreground">
                    TVA (lei)
                  </Label>
                  <Input
                    id="suma-tva"
                    inputMode="decimal"
                    placeholder={suma.problema ? '' : lei(suma.tva)}
                    value={scris.tvaManual ?? ''}
                    onChange={(e) => setScris((s) => ({ ...s, tvaManual: e.target.value }))}
                  />
                </div>
                <p className="pb-2.5 text-xs text-muted-foreground">
                  {scris.tvaManual === null || scris.tvaManual.trim() === ''
                    ? `socotit automat, ${COTA_TVA_STANDARD}%`
                    : 'scris de tine'}
                </p>
              </div>

              {suma.problema ? (
                <p className="text-sm text-destructive">{suma.problema}</p>
              ) : (
                <p className="text-sm">
                  <span className="text-muted-foreground">Pe factură: </span>
                  {lei(suma.baza)} lei + {lei(suma.tva)} lei TVA ({suma.cota}%) ={' '}
                  <span className="font-medium">{lei(suma.total)} lei</span>
                </p>
              )}
            </>
          )}
        </div>

        {inversate ? (
          <p className="text-sm text-destructive">
            Ultima zi e înaintea primei. Baza ar refuza oricum — mai bine o vezi acum.
          </p>
        ) : gata ? (
          <p className="text-sm text-muted-foreground">
            Pe factură va scrie „perioada de prestare{' '}
            {format(new Date(perioada.deLa), 'd MMMM yyyy', { locale: ro })} –{' '}
            {format(new Date(perioada.panaLa), 'd MMMM yyyy', { locale: ro })}".
          </p>
        ) : null}

        <DialogFooter className="gap-2 sm:justify-between">
          {/* Hârtia ÎNAINTE de numărul care nu se mai poate lua înapoi. */}
          <Button asChild variant="ghost" size="sm" className="gap-2" disabled={!gata}>
            <Link to={linkPrevizualizare}>
              <Eye className="h-3.5 w-3.5" />
              Vezi hârtia
            </Link>
          </Button>
          <Button
            size="sm"
            disabled={!gata || seEmite}
            onClick={() => onConfirma(perioada, deTrimis)}
            className="gap-2"
          >
            {seEmite ? 'Se emite…' : 'Emite factura'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
