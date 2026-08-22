import { CircleHelp, Eye, EyeOff, Loader2, Lock, Trash2 } from 'lucide-react';
import { IntrebareaFaraRaspuns } from '@/components/shared/IntrebareaFaraRaspuns';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  type FelieGdpr,
  type HotarareGdpr,
  ORDINEA_HOTARARILOR,
  useCerereaGdpr,
} from '@/hooks/useCerereaGdpr';
import { cn } from '@/lib/utils';

interface Props {
  /** Când nu e null, fereastra e deschisă și se întreabă baza pentru clientul ăsta. */
  customerId: string | null;
  /** Numele clientului, scris în titlu. */
  customerLabel?: string;
  onClose: () => void;
}

/** Cum arată fiecare grupă: iconiță, culoare și ce scrie când e goală. */
const GRUPE: Record<
  HotarareGdpr,
  { titlu: string; Icon: typeof Trash2; culoare: string; goala: string }
> = {
  'se șterge': {
    titlu: 'Pleacă de tot',
    Icon: Trash2,
    culoare: 'text-red-600 dark:text-red-400',
    goala: 'Clientul nu are nimic din ce s-ar putea șterge.',
  },
  'se anonimizează': {
    titlu: 'Rămâne, dar fără numele lui',
    Icon: EyeOff,
    culoare: 'text-amber-600 dark:text-amber-400',
    goala: 'Nimic de anonimizat.',
  },
  rămâne: {
    titlu: 'Rămâne întreg — așa cere legea',
    Icon: Lock,
    culoare: 'text-slate-600 dark:text-slate-300',
    goala: 'Clientul nu are niciun act care să-l țină în CRM.',
  },
  'de citit cu ochii': {
    titlu: 'De hotărât cu ochii',
    Icon: Eye,
    culoare: 'text-blue-600 dark:text-blue-400',
    goala: 'Nimic de citit cu ochii.',
  },
};

/**
 * Ce s-ar întâmpla dacă un client cere să-i fie șterse datele.
 *
 * ## Ce vede dealerul
 *
 * O listă pe patru grupe — ce pleacă, ce rămâne fără nume, ce rămâne întreg și
 * ce trebuie citit cu ochii — cu numărul de rânduri și temeiul legal lângă
 * fiecare. **Nu șterge nimic**, e o hârtie de citit.
 *
 * ## De ce nu e butonul „Șterge"
 *
 * Butonul „Șterge" de pe fișă înseamnă „nu-l mai vreau în CRM" și e oprit de
 * actele din spate. Cererea unui om (Regulament UE 679/2016, art. 17) e
 * altceva: alin. (3) spune „în măsura în care", nu „tot sau nimic". Facturile
 * lui rămân — nu fiindcă așa vrem noi, ci fiindcă Legea contabilității
 * 82/1991 art. 25 cere să fie păstrate.
 *
 * Comparație: cineva îți cere dosarul înapoi. Nu arunci tot plicul — scoți
 * fotografiile, ștergi numele de pe notițe și lași chitanțele, că alea nu sunt
 * numai ale lui.
 *
 * ## De ce contează
 *
 * Dealerul are o lună să răspundă în scris omului care a cerut. Fără lista
 * asta, răspunsul se scrie din memorie — și ori promite prea mult (ceea ce
 * apoi nu poate face), ori refuză tot (ceea ce e amendabil).
 */
export function CerereGdprDialog({ customerId, customerLabel, onClose }: Props) {
  const intrebare = useCerereaGdpr(customerId ?? undefined, !!customerId);

  const felii = intrebare.data;
  const seIncarca = intrebare.isLoading;
  // 🟥 Absența unui răspuns NU e un răspuns gol. Vezi `IntrebareaFaraRaspuns`.
  const faraRaspuns = felii === undefined && !seIncarca;

  const cate = (h: HotarareGdpr) =>
    (felii ?? []).filter((f) => f.hotarare === h).reduce((s, f) => s + f.cate, 0);

  // 🟥 Dacă baza începe să scrie o hotărâre pe care ecranul n-o cunoaște,
  // rândul ei ar dispărea din toate cele patru grupe — și lista ar minți
  // liniștit. Așa iese la vedere, cu numele scris așa cum vine din bază.
  const neincadrate = (felii ?? []).filter(
    (f) => f.cate > 0 && !(ORDINEA_HOTARARILOR as readonly string[]).includes(f.hotarare)
  );

  return (
    <Dialog
      open={!!customerId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Cerere de ștergere a datelor{customerLabel ? ` — ${customerLabel}` : ''}
          </DialogTitle>
          <DialogDescription>
            Lista de mai jos <strong>nu șterge nimic</strong>. Arată doar ce ar pleca, ce ar rămâne
            fără nume și ce trebuie păstrat prin lege, dacă acest client cere ștergerea datelor
            (Regulamentul UE 679/2016, art. 17).
          </DialogDescription>
        </DialogHeader>

        {seIncarca ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Se numără ce are clientul în CRM…
          </p>
        ) : faraRaspuns ? (
          <IntrebareaFaraRaspuns despre="acest client" onReincearca={() => intrebare.refetch()} />
        ) : (
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">
              Pleacă: <strong className="text-foreground">{cate('se șterge')}</strong> · Fără nume:{' '}
              <strong className="text-foreground">{cate('se anonimizează')}</strong> · Rămân:{' '}
              <strong className="text-foreground">{cate('rămâne')}</strong>
            </p>

            {ORDINEA_HOTARARILOR.map((hotarare) => {
              const grupa = GRUPE[hotarare];
              const randuri = (felii ?? []).filter((f) => f.hotarare === hotarare && f.cate > 0);
              return (
                <section key={hotarare} className="space-y-2">
                  <h3
                    className={cn('flex items-center gap-2 text-sm font-semibold', grupa.culoare)}
                  >
                    <grupa.Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {grupa.titlu}
                  </h3>
                  {randuri.length === 0 ? (
                    <p className="pl-6 text-xs text-muted-foreground">{grupa.goala}</p>
                  ) : (
                    <ul className="space-y-2 pl-6">
                      {randuri.map((f: FelieGdpr) => (
                        <li key={`${f.felie}-${f.masa}`} className="space-y-0.5">
                          <div className="flex items-center gap-2 text-sm">
                            <Badge variant="secondary" className="tabular-nums">
                              {f.cate}
                            </Badge>
                            <span className="font-medium">{f.felie}</span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {f.masa}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">{f.temei}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}

            {neincadrate.length > 0 && (
              <section className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <CircleHelp className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Ecranul nu știe unde să pună asta
                </h3>
                <ul className="space-y-2 pl-6">
                  {neincadrate.map((f) => (
                    <li key={`${f.felie}-${f.masa}`} className="space-y-0.5">
                      <div className="flex items-center gap-2 text-sm">
                        <Badge variant="secondary" className="tabular-nums">
                          {f.cate}
                        </Badge>
                        <span className="font-medium">{f.felie}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {f.masa} · {f.hotarare}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">{f.temei}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <p className="border-t pt-3 text-xs text-muted-foreground">
              Ștergerea propriu-zisă nu se face de aici — se face pe bucăți, cu mâna, după ce
              hotărăști ce intră în fiecare grupă. Termenul de răspuns către persoană este de o lună
              de la cerere (art. 12 alin. 3).
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
