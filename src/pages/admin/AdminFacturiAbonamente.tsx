import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertTriangle, CalendarRange, Eye, Loader2, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { DialogPerioadaFactura } from '@/components/admin/DialogPerioadaFactura';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  ETICHETA_PROBLEMEI,
  type RandFacturaAbonament,
  seReparaSpunandPerioada,
  useFacturiAbonamente,
  useGenereazaFacturaAbonament,
} from '@/hooks/useFacturiAbonamente';

/**
 * Facturile pe care PRIMKRON le emite abonaţilor — lista de lucru.
 *
 * Un rând per abonament activ, cu factura lunii curente dacă există. Fluxul e
 * DELIBERAT manual acum (owner, 11 aug 2026): „vreau să verificăm că totul
 * s-ar emite corect manual, înainte să automatizăm."
 *
 * „Generează" E emiterea: taie numărul din seria PK şi nu se mai poate şterge.
 * De-aia regulile stau în bază, nu aici — garda de antet (fără capital social
 * şi IBAN nu se emite), dublura lunară, rolul. Ecranul doar arată şi apasă.
 *
 * Paşii 2 şi 3 — „Trimite clientului" (mail cu PDF + XML) şi „Trimite la ANAF"
 * — vin după ce şablonul de factură e aprobat. Până atunci starea se vede, ca
 * lista să fie completă chiar dacă butoanele nu-s toate.
 */
export default function AdminFacturiAbonamente() {
  const { data: randuri = [], isLoading, error } = useFacturiAbonamente();
  const genereaza = useGenereazaFacturaAbonament();
  /* Rândul pentru care se cere perioada. `null` = fereastra e închisă. */
  const [deIntrebat, setDeIntrebat] = useState<RandFacturaAbonament | null>(null);

  const lei = (v: number) =>
    v.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /* Două populaţii într-o listă: ce e de emis (abonament viu, fără factură
     luna asta) şi actele deja emise, inclusiv cele rămase fără abonament după
     ce firma clientului a plecat. Propoziţia de sus le numără separat — „X din
     Y emise" ar fi minţit din clipa în care arhiva a intrat în aceeaşi listă. */
  const deEmis = randuri.filter(
    (r) => r.subscription_id && !r.invoice_number && !r.problema
  ).length;
  const emise = randuri.filter((r) => r.invoice_number).length;
  /* Numărați separat: „de emis" e ce se poate apăsa ACUM. Cei blocați n-ar
     avea ce căuta acolo — ar fi o listă de lucru care minte despre lucru. */
  const blocate = randuri.filter(
    (r) => r.subscription_id && !r.invoice_number && r.problema
  ).length;

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="Facturi abonamente"
        description={`Câte o factură pe lună pentru fiecare abonament activ. De emis: ${deEmis}. Facturi emise: ${emise}.${
          blocate > 0 ? ` Blocate: ${blocate} — vezi motivul pe fiecare rând.` : ''
        }`}
      />

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : error ? (
        <AdminStateBlock variant="error" message="Lista nu s-a putut încărca." />
      ) : randuri.length === 0 ? (
        <AdminStateBlock variant="empty" message="Niciun abonament activ de facturat." />
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dealer</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Perioada</TableHead>
                <TableHead className="text-right">Bază</TableHead>
                {/* Fără procent în cap: cota trăiește pe RÂND. Un act din
                    iulie 2025 poartă 19%, iar o sumă prorată poate ieși cu
                    altă cotă decât cea de azi. */}
                <TableHead className="text-right">TVA</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Factura lunii</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {randuri.map((r) => (
                <TableRow key={r.invoice_id ?? r.subscription_id}>
                  <TableCell className="font-medium">{r.dealer}</TableCell>
                  <TableCell>
                    {r.plan ? (
                      <Badge variant="outline">{r.plan}</Badge>
                    ) : (
                      /* Abonamentul s-a încheiat: planul nu e scris pe factură
                         ca rubrică, deci nu-l ghicim. Ce s-a facturat scrie pe
                         actul de la un click distanţă. */
                      <span className="text-muted-foreground text-sm">Abonament încheiat</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {r.perioada_start && r.perioada_end
                      ? `${format(new Date(r.perioada_start), 'd MMM', { locale: ro })} – ${format(
                          new Date(r.perioada_end),
                          'd MMM yyyy',
                          { locale: ro }
                        )}`
                      : '—'}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{lei(r.baza_ron)}</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {lei(r.tva_ron)}
                    {r.cota_tva ? <span className="ml-1 text-xs">({r.cota_tva}%)</span> : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-medium">
                    {lei(r.total_ron)}
                  </TableCell>
                  <TableCell>
                    {r.invoice_number && r.invoice_id ? (
                      <span className="inline-flex items-center gap-2">
                        {/* Numărul e uşa spre foaia A4 — şablonul aprobat, gata de tipărit. */}
                        <Link to={`/administrare/facturi-abonamente/${r.invoice_id}/tiparire`}>
                          <Badge className="cursor-pointer hover:bg-primary/85">
                            {r.invoice_number}
                          </Badge>
                        </Link>
                        {/* 🟥 Starea plăţii, citită din act. Fără ea staff-ul
                            vedea doar că factura EXISTĂ — nu şi cine e restant,
                            adică singurul lucru după care poate suna pe cineva
                            înainte să i se închidă uşa. */}
                        {r.platita ? (
                          <Badge
                            variant="outline"
                            className="text-emerald-700 border-emerald-300 dark:text-emerald-400 dark:border-emerald-800"
                          >
                            Achitată
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="whitespace-nowrap">
                            {r.scadenta
                              ? `Scadentă ${format(new Date(r.scadenta), 'd MMM', { locale: ro })}`
                              : 'Neachitată'}
                          </Badge>
                        )}
                      </span>
                    ) : !r.subscription_id ? (
                      /* Fără factură ŞI fără abonament n-ai ce genera. Nu se
                         desenează un buton care ar chema RPC-ul cu `null`:
                         `strictNullChecks` e stins în proiect, deci tipul n-ar
                         fi oprit nimic — verificarea trebuie scrisă de mână. */
                      <span className="text-muted-foreground text-sm">—</span>
                    ) : r.problema ? (
                      /* 🟥 Baza spune de ce n-are ce emite. Butonul ar fi
                         apăsat degeaba, iar omul ar fi citit o eroare abia
                         DUPĂ. Așa vede motivul înainte să atingă ceva. */
                      <span className="inline-flex items-center gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex items-center gap-1.5 text-sm text-amber-700 dark:text-amber-500">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              {r.problema_fel
                                ? ETICHETA_PROBLEMEI[r.problema_fel]
                                : 'Nu se poate emite'}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-sm">{r.problema}</TooltipContent>
                        </Tooltip>
                        {/* 🟥 Baza nu ştie ce s-a prestat, dar OMUL ştie. Fără
                            butonul ăsta, refuzul ar fi fost un zid: corect, şi
                            complet nefolositor.

                            🟥 Dar DOAR când perioada e chiar ce lipsește. Până
                            pe 25 aug 2026 butonul apărea la orice problemă —
                            deci și la un rând căruia îi lipsea calea plății,
                            unde apăsarea lui n-ar fi reparat nimic. Un buton
                            care nu poate ajuta e mai rău decât niciunul: îl
                            apeși, nu se schimbă nimic, și nu afli de ce. */}
                        {seReparaSpunandPerioada(r.problema_fel) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 gap-2"
                            onClick={() => setDeIntrebat(r)}
                          >
                            <CalendarRange className="h-3.5 w-3.5" />
                            Spune perioada
                          </Button>
                        )}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        {/* Vezi hârtia ÎNAINTE de emitere — nu se taie niciun număr. */}
                        <Button asChild size="sm" variant="ghost" className="h-8 gap-2">
                          <Link
                            to={`/administrare/facturi-abonamente/${r.subscription_id}/previzualizare`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Previzualizare
                          </Link>
                        </Button>
                        {/* 🟥 Şi rândurile curate trec prin fereastră, nu
                            direct la emitere. Două motive:

                            · preţul negociat la uşă (un Gold dat cu 350) n-ar
                              avea unde fi scris — s-ar putea pune doar pe
                              rândurile deja blocate, ceea ce n-are sens;
                            · numărul tăiat nu se mai ia înapoi, deci perioada
                              şi suma merită văzute o dată înainte.

                            Fereastra porneşte de la perioada pe care baza o
                            ŞTIE deja, aşa că a confirma fără să schimbi nimic
                            emite exact ce s-ar fi emis şi înainte. */}
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-2"
                          disabled={genereaza.isPending}
                          onClick={() => setDeIntrebat(r)}
                        >
                          {genereaza.isPending &&
                          genereaza.variables?.subscriptionId === r.subscription_id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ReceiptText className="h-3.5 w-3.5" />
                          )}
                          Generează factura
                        </Button>
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <DialogPerioadaFactura
        subscriptionId={deIntrebat?.subscription_id ?? null}
        dealer={deIntrebat?.dealer ?? ''}
        motiv={deIntrebat?.problema ?? null}
        pretulPlanului={deIntrebat?.baza_ron ?? null}
        perioadaDinBaza={
          deIntrebat ? { start: deIntrebat.perioada_start, end: deIntrebat.perioada_end } : null
        }
        seEmite={genereaza.isPending}
        onInchide={() => setDeIntrebat(null)}
        onConfirma={(perioada, suma) => {
          if (!deIntrebat?.subscription_id) return;
          genereaza.mutate(
            { subscriptionId: deIntrebat.subscription_id, perioada, suma },
            { onSuccess: () => setDeIntrebat(null) }
          );
        }}
      />
    </div>
  );
}
