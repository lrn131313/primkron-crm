import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Bell, Link2, Loader2, Send, Users } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAdminDealerships } from '@/hooks/useAdminData';
import { useAnunturileTrimise, useCatiPrimescAnuntul, useTrimiteAnunt } from '@/hooks/useAnunturi';
import { RUTE_DE_OFERIT } from '@/lib/anunturi/rutePermise';
import { translateDbError } from '@/lib/translateDbError';

/** „Toți dealerii" — valoare de listă, fiindcă `Select` nu primeşte `null`. */
const TOTI = 'toti';
/** „Fără link" — la fel. */
const FARA_LINK = 'fara';

/**
 * De unde trimite PRIMKRON un anunţ în clopoţelul dealerilor.
 *
 * ## Ce era înainte
 *
 * Pe 16 august 2026 ownerul a scos toate notificările automate: *„Acel clopot
 * de notificari din header va fi doar pt update-uri la CRM pe care eu ca owner
 * saass le voi trimite."* Masa, poliţia de acces, timpul real şi marcarea ca
 * citit au rămas şi merg. Funcţia din bază care scrie anunţul s-a şi ea scris
 * atunci.
 *
 * Şi acolo s-a oprit. Nu exista niciun ecran din care să apeşi. Măsurat azi:
 * `notifications` are ZERO rânduri, iar funcţia n-a fost chemată de nimeni,
 * niciodată. Un clopoţel fără sfoară.
 *
 * ## Ce face ecranul ăsta
 *
 * Scrii titlul şi mesajul, alegi (dacă vrei) o pagină spre care duce anunţul,
 * alegi cui — tuturor sau unei singure firme — şi vezi ÎNAINTE la câţi oameni
 * ajunge. Numărul nu se socoteşte aici: îl dă baza, din aceeaşi listă pe care
 * o foloseşte şi trimiterea.
 *
 * ⚠️ Numărul contează. Există firme ACTIVE cu zero oameni activi (măsurat:
 * Platinum Test SRL). Fără el, ai apăsa şi ai afla după.
 *
 * ⚠️ Un anunţ trimis nu se poate lua înapoi. Nu e ca un mail nedeschis — la
 * dealeri apare pe loc, prin timp real.
 */
export default function AdminAnunturi() {
  const [titlu, setTitlu] = useState('');
  const [mesaj, setMesaj] = useState('');
  const [ruta, setRuta] = useState<string>(FARA_LINK);
  const [tinta, setTinta] = useState<string>(TOTI);
  const [confirma, setConfirma] = useState(false);

  const dealershipId = tinta === TOTI ? null : tinta;
  const link = ruta === FARA_LINK ? null : `/${ruta}`;

  const { data: dealeri = [], isLoading: dealeriSeIncarca } = useAdminDealerships();
  const intrebareaDestinatari = useCatiPrimescAnuntul(dealershipId);
  const {
    data: istoric = [],
    isLoading: istoricSeIncarca,
    error: istoricRupt,
  } = useAnunturileTrimise();
  const trimite = useTrimiteAnunt();

  /* 🟥 „N-am primit răspuns" nu se citeşte „e liber". Dacă baza n-a spus la
     câţi ajunge, butonul nu are voie să se aprindă — vezi clasa notată în
     `useFereastraDeStergere`. */
  const catiPrimesc = intrebareaDestinatari.data;
  const seNumara = intrebareaDestinatari.isLoading;
  const faraRaspuns = catiPrimesc === undefined && !seNumara;

  const titluCurat = titlu.trim();
  const mesajCurat = mesaj.trim();
  const scris = titluCurat.length > 0 && mesajCurat.length > 0;
  const poateTrimite = scris && !faraRaspuns && !seNumara && (catiPrimesc ?? 0) > 0;

  const numeleTintei =
    tinta === TOTI ? 'toți dealerii' : (dealeri.find((d) => d.id === tinta)?.company_name ?? tinta);

  const oameni = (n: number) =>
    n === 1 ? 'o persoană' : n < 20 ? `${n} persoane` : `${n} de persoane`;

  const trimiteAcum = async () => {
    try {
      const cati = await trimite.mutateAsync({
        titlu: titluCurat,
        mesaj: mesajCurat,
        link,
        dealershipId,
      });
      toast.success(`Anunț trimis către ${oameni(cati)}.`);
      setTitlu('');
      setMesaj('');
      setRuta(FARA_LINK);
      setConfirma(false);
    } catch (e) {
      toast.error(translateDbError(e));
    }
  };

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="Anunțuri"
        description="Mesajele PRIMKRON care apar în clopoțelul dealerilor. Singurul canal rămas — notificările automate au fost scoase pe 16 august."
      />

      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Bell className="h-4 w-4" />
            Ce scrie anunțul
          </h3>

          <div className="flex flex-col gap-2">
            <Label htmlFor="anunt-titlu">Titlu</Label>
            <Input
              id="anunt-titlu"
              value={titlu}
              onChange={(e) => setTitlu(e.target.value)}
              placeholder="Ex: Facturile de abonament se emit acum automat"
              maxLength={120}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="anunt-mesaj">Mesaj</Label>
            <Textarea
              id="anunt-mesaj"
              value={mesaj}
              onChange={(e) => setMesaj(e.target.value)}
              placeholder="Ce s-a schimbat și ce trebuie să facă dealerul."
              rows={4}
              maxLength={600}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="anunt-link" className="flex items-center gap-2">
              <Link2 className="h-3.5 w-3.5" />
              Duce spre (opțional)
            </Label>
            <Select value={ruta} onValueChange={setRuta}>
              <SelectTrigger id="anunt-link">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={FARA_LINK}>Fără link</SelectItem>
                {RUTE_DE_OFERIT.map((r) => (
                  <SelectItem key={r.ruta} value={r.ruta}>
                    {r.nume}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {/* Lista vine din aceeaşi definiţie ca paza de la clic. Scrisă a
                doua oară, ai putea alege o rută pe care paza o taie — dealerul
                ar apăsa şi nu s-ar întâmpla nimic. */}
            <p className="text-xs text-muted-foreground">
              Doar pagini din aplicație. Un link din afară e ignorat la clic.
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Users className="h-4 w-4" />
            Cui ajunge
          </h3>

          <div className="flex flex-col gap-2">
            <Label htmlFor="anunt-tinta">Destinatari</Label>
            <Select value={tinta} onValueChange={setTinta} disabled={dealeriSeIncarca}>
              <SelectTrigger id="anunt-tinta">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TOTI}>Toți dealerii</SelectItem>
                {dealeri.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.company_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {seNumara ? (
            <p className="text-sm text-muted-foreground">Număr destinatarii…</p>
          ) : faraRaspuns ? (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
              <p className="text-sm font-medium">Nu am putut întreba baza la câți ajunge.</p>
              <p className="text-xs text-muted-foreground">
                Până aflu, nu pot lăsa anunțul să plece — nu se poate lua înapoi.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 h-7"
                onClick={() => intrebareaDestinatari.refetch()}
              >
                Încearcă din nou
              </Button>
            </div>
          ) : catiPrimesc === 0 ? (
            /* Firmă activă cu zero oameni activi — măsurat pe Platinum Test
               SRL. Fără rândul ăsta, ai apăsa şi ai vedea „trimis la 0". */
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
              <p className="text-sm font-medium">Anunțul n-ar ajunge la nimeni.</p>
              <p className="text-xs text-muted-foreground">
                {tinta === TOTI
                  ? 'Nicio firmă activă nu are conturi active.'
                  : `${numeleTintei} nu are niciun cont activ — sau firma e dezactivată.`}
              </p>
            </div>
          ) : (
            <p className="text-sm">
              Ajunge la <strong className="tabular-nums">{oameni(catiPrimesc ?? 0)}</strong>
              {tinta === TOTI ? ' din toate firmele active.' : ` de la ${numeleTintei}.`}
            </p>
          )}

          {/* Ce vede dealerul, exact aşa cum arată în clopoţel. */}
          {scris && (
            <div className="rounded-md border bg-muted/30 p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1.5">
                Așa îl vede dealerul
              </p>
              <div className="flex items-start gap-2">
                <Bell className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{titluCurat}</p>
                  <p className="text-xs text-muted-foreground whitespace-pre-line">{mesajCurat}</p>
                  <p className="text-[11px] text-muted-foreground/60">acum câteva secunde</p>
                </div>
              </div>
            </div>
          )}
        </section>

        <div className="flex items-center justify-end gap-3">
          <p className="text-xs text-muted-foreground">Un anunț trimis nu se poate lua înapoi.</p>
          <Button
            type="button"
            disabled={!poateTrimite || trimite.isPending}
            onClick={() => setConfirma(true)}
          >
            {trimite.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Trimite anunțul
          </Button>
        </div>

        <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold">Trimise până acum</h3>

          {istoricSeIncarca ? (
            <AdminStateBlock variant="loading" />
          ) : istoricRupt ? (
            <AdminStateBlock variant="error" message="Lista nu s-a putut încărca." />
          ) : istoric.length === 0 ? (
            <AdminStateBlock
              variant="empty"
              message="Niciun anunț trimis încă. Clopoțelul dealerilor e gol."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Titlu</TableHead>
                    <TableHead>Mesaj</TableHead>
                    <TableHead>Duce spre</TableHead>
                    <TableHead>Trimis</TableHead>
                    <TableHead className="text-right">Mai există la</TableHead>
                    <TableHead className="text-right">Citit de</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {istoric.map((a) => (
                    <TableRow key={`${a.trimisLa}-${a.titlu}`}>
                      <TableCell className="font-medium">{a.titlu}</TableCell>
                      <TableCell className="max-w-md text-muted-foreground">{a.mesaj}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {a.link ?? <span className="text-muted-foreground/60">—</span>}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {format(new Date(a.trimisLa), 'd MMM yyyy, HH:mm', { locale: ro })}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{a.copiiRamase}</TableCell>
                      <TableCell className="text-right tabular-nums">{a.citite}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {/* Cinstit: dealerul are voie să-şi şteargă anunţul din clopoţel,
                  iar atunci rândul lui dispare de tot. De asta scrie „mai
                  există la", nu „a ajuns la". */}
              <p className="mt-3 text-xs text-muted-foreground">
                „Mai există la" scade dacă un dealer își șterge anunțul din clopoțel — nu e numărul
                celor la care a ajuns.
              </p>
            </div>
          )}
        </section>
      </div>

      <AlertDialog open={confirma} onOpenChange={setConfirma}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Trimiți anunțul?</AlertDialogTitle>
            <AlertDialogDescription>
              Ajunge pe loc la {oameni(catiPrimesc ?? 0)}
              {tinta === TOTI ? ' din toate firmele active' : ` de la ${numeleTintei}`}. Nu se poate
              lua înapoi și nu se poate corecta.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="text-sm font-semibold">{titluCurat}</p>
            <p className="text-xs text-muted-foreground whitespace-pre-line">{mesajCurat}</p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={trimite.isPending}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              disabled={!poateTrimite || trimite.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (poateTrimite && !trimite.isPending) void trimiteAcum();
              }}
            >
              {trimite.isPending ? 'Se trimite…' : 'Trimite'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
