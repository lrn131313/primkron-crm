import { format, formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { KeyRound, Loader2, Mail, Phone } from 'lucide-react';
import { useState } from 'react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { codDePlan, PLANURI_DE_ACORDAT, useAcordaPlan } from '@/hooks/useAcordaPlan';
import { type LeadFaraPlata, useLeaduriFaraPlata } from '@/hooks/useLeaduriFaraPlata';
import {
  CAILE_DIN_PANOU,
  type CaleDinPanou,
  MOTIV_ACORDAT,
} from '@/lib/subscription/probaDataDeNoi';

/**
 * „Înregistrați fără plată" — lead-urile de marketing.
 *
 * Cineva își face cont pe primkron.ro, scrie CUI-ul și denumirea firmei
 * (obligatorii la înregistrare), apoi se oprește în pagina de plată. Până
 * acum, omul ăsta dispărea: în CRM nu se naște nimic până la o plată reușită,
 * deci nu apărea în niciun ecran.
 *
 * Datele lui există totuși, pe contul de autentificare. Ecranul le scoate la
 * lumină, ca să se poată da un telefon sau un mail. Owner, 11 aug 2026:
 * „măcar să avem o intrare și să o folosim în viitor pentru marketing."
 *
 * Un singur buton: „Dă-i acces". Owner, 13 aug 2026: „sau îi dăm noi acces din
 * dashboard." Naște firma cu CUI-ul și denumirea LUI și pornește abonamentul —
 * vezi `useAcordaPlan`. Nu trimite mailuri și nu șterge conturi.
 */
export default function AdminLeaduriFaraPlata() {
  const { data: leaduri = [], isLoading, error } = useLeaduriFaraPlata();
  const acordaPlan = useAcordaPlan();

  const [acces, setAcces] = useState<LeadFaraPlata | null>(null);
  const [codPlan, setCodPlan] = useState('basic');
  const [zile, setZile] = useState(30);
  /* Se pornește de la „probă gratuită": dacă omul nu spune nimic, presupunerea
     cinstită e că n-a plătit. Invers ar însemna să-i cerem bani din tăcere. */
  const [calea, setCalea] = useState<CaleDinPanou>(MOTIV_ACORDAT);

  const deschideAcces = (lead: LeadFaraPlata) => {
    setCodPlan(codDePlan(lead.plan_ales));
    setZile(30);
    setCalea(MOTIV_ACORDAT);
    setAcces(lead);
  };

  const neconfirmate = leaduri.filter((l) => !l.email_confirmat).length;
  const fostiDealeri = leaduri.filter((l) => l.fel === 'fost dealer').length;

  /** Numele întreg, sau un gol cinstit dacă n-a scris nimic. */
  const numeIntreg = (prenume: string | null, nume: string | null) =>
    [prenume, nume].filter(Boolean).join(' ') || null;

  /* Acordul cu numărul, în românește: 1 cont · 2–19 conturi · 20 de conturi. */
  const conturi = (n: number) => (n === 1 ? '1 cont' : n < 20 ? `${n} conturi` : `${n} de conturi`);

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="Lead-uri"
        description={
          leaduri.length === 0
            ? 'Conturi de logare care nu au firmă.'
            : `${conturi(leaduri.length)} fără firmă` +
              (fostiDealeri > 0
                ? ` · ${fostiDealeri === 1 ? 'unul a fost' : `${fostiDealeri} au fost`} dealer`
                : '') +
              (neconfirmate > 0
                ? ` · ${neconfirmate === 1 ? 'unul n-a' : `${neconfirmate} n-au`} confirmat nici emailul`
                : '')
        }
      />

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : error ? (
        <AdminStateBlock variant="error" message="Lista nu s-a putut încărca." />
      ) : leaduri.length === 0 ? (
        /* Textul spune EXACT ce s-a numărat. Vechiul „Toți cei înregistrați au
           un dealership" nu se putea deduce din interogare — aceea nici nu
           atingea masa firmelor. */
        <AdminStateBlock
          variant="empty"
          message="Niciun cont de logare fără firmă. Nici înscriși care s-au oprit înainte de plată, nici foști dealeri cărora li s-au șters datele."
        />
      ) : (
        <div className="rounded-lg border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Firma</TableHead>
                <TableHead>CUI</TableHead>
                <TableHead>Fel</TableHead>
                <TableHead>Persoana</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Plan ales</TableHead>
                <TableHead>Înregistrat</TableHead>
                <TableHead>Ultima vizită</TableHead>
                <TableHead className="text-right">Acțiuni</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leaduri.map((lead) => (
                <TableRow key={lead.user_id}>
                  <TableCell className="font-medium">
                    {lead.firma ?? <span className="text-muted-foreground">date lipsă</span>}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {lead.cui ?? <span className="text-muted-foreground">date lipsă</span>}
                  </TableCell>
                  <TableCell>
                    {lead.fel === 'fost dealer' ? (
                      <div className="flex flex-col gap-0.5">
                        <Badge variant="outline">a fost dealer</Badge>
                        {lead.dealer_pana_la && (
                          <span className="text-xs text-muted-foreground">
                            date șterse{' '}
                            {formatDistanceToNow(new Date(lead.dealer_pana_la), {
                              addSuffix: true,
                              locale: ro,
                            })}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">nu a plătit</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {numeIntreg(lead.prenume, lead.nume) ?? (
                      <span className="text-muted-foreground">date lipsă</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1 text-sm">
                      <a
                        href={`mailto:${lead.email}`}
                        className="inline-flex items-center gap-1.5 hover:underline"
                      >
                        <Mail className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        {lead.email}
                      </a>
                      {lead.telefon && (
                        <a
                          href={`tel:${lead.telefon}`}
                          className="inline-flex items-center gap-1.5 text-muted-foreground hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          {lead.telefon}
                        </a>
                      )}
                      {/* Cine n-a confirmat emailul n-a văzut niciodată pagina de
                          plată — e un lead mai slab, și merită spus pe față. */}
                      {!lead.email_confirmat && (
                        <span className="text-xs text-amber-600 dark:text-amber-500">
                          email neconfirmat
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {lead.plan_ales ? (
                      <Badge variant="outline" className="capitalize">
                        {lead.plan_ales}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">date lipsă</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {format(new Date(lead.inregistrat_la), 'd MMM yyyy', { locale: ro })}
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {lead.ultima_vizita
                      ? formatDistanceToNow(new Date(lead.ultima_vizita), {
                          addSuffix: true,
                          locale: ro,
                        })
                      : 'niciodată'}
                  </TableCell>
                  <TableCell className="text-right">
                    {/* Fără CUI sau fără denumire, baza refuză oricum (PK001 /
                        PK003). Butonul se stinge ÎNAINTE, ca omul să vadă din
                        listă de ce nu se poate — nu după ce apasă. */}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!lead.cui || !lead.firma}
                      title={
                        !lead.cui || !lead.firma
                          ? 'Lipsesc CUI-ul sau denumirea firmei — fără ele firma nu se poate crea.'
                          : undefined
                      }
                      onClick={() => deschideAcces(lead)}
                    >
                      <KeyRound className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                      Dă-i acces
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={acces !== null} onOpenChange={(deschis) => !deschis && setAcces(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Dă-i acces</DialogTitle>
            <DialogDescription>
              Se creează firma <b>{acces?.firma}</b> (CUI {acces?.cui}) și se pornește abonamentul.
              La următoarea logare, {acces?.prenume ?? 'omul'} intră direct în configurare.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-sm">Plan</Label>
              <Select value={codPlan} onValueChange={setCodPlan}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLANURI_DE_ACORDAT.map((p) => (
                    <SelectItem key={p.cod} value={p.cod}>
                      {p.nume}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {acces?.plan_ales && (
                <p className="text-xs text-muted-foreground">
                  Pe site alesese <b className="capitalize">{acces.plan_ales}</b>.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-sm">Cum plătește</Label>
              <Select value={calea} onValueChange={(v) => setCalea(v as CaleDinPanou)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAILE_DIN_PANOU.map((c) => (
                    <SelectItem key={c.cod} value={c.cod}>
                      {c.nume}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {CAILE_DIN_PANOU.find((c) => c.cod === calea)?.lamurire}
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-sm">Câte zile</Label>
              <Input
                type="number"
                min={1}
                max={3650}
                value={zile}
                onChange={(e) => setZile(Math.max(1, Number(e.target.value) || 1))}
              />
              <p className="text-xs text-muted-foreground">
                Accesul ține până pe{' '}
                {format(new Date(Date.now() + zile * 86_400_000), 'd MMMM yyyy', { locale: ro })}.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAcces(null)}>
              Renunță
            </Button>
            <Button
              disabled={acordaPlan.isPending}
              onClick={async () => {
                if (!acces) return;
                await acordaPlan
                  .mutateAsync({
                    userId: acces.user_id,
                    codPlan,
                    zile,
                    calea,
                    numeLead: acces.firma ?? acces.email,
                  })
                  .catch(() => {
                    /* Mesajul e deja pe ecran, din `useAcordaPlan`. Dialogul
                       rămâne deschis: un refuz PK002 se rezolvă altfel, iar
                       închiderea ar ascunde contextul. */
                  });
                if (!acordaPlan.isError) setAcces(null);
              }}
            >
              {acordaPlan.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Creează firma și dă-i acces
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
