import { format, formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Mail, Phone } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useLeaduriFaraPlata } from '@/hooks/useLeaduriFaraPlata';

/**
 * „Înregistraţi fără plată" — lead-urile de marketing.
 *
 * Cineva îşi face cont pe primkron.ro, scrie CUI-ul şi denumirea firmei
 * (obligatorii la înregistrare), apoi se opreşte în pagina de plată. Până
 * acum, omul ăsta dispărea: în CRM nu se naşte nimic până la o plată reuşită,
 * deci nu apărea în niciun ecran.
 *
 * Datele lui există totuşi, pe contul de autentificare. Ecranul le scoate la
 * lumină, ca să se poată da un telefon sau un mail. Owner, 11 aug 2026:
 * „măcar să avem o intrare şi să o folosim în viitor pentru marketing."
 *
 * Ecran de CITIT, nimic de apăsat: nu trimite mailuri şi nu şterge conturi.
 */
export default function AdminLeaduriFaraPlata() {
  const { data: leaduri = [], isLoading, error } = useLeaduriFaraPlata();

  const neconfirmate = leaduri.filter((l) => !l.email_confirmat).length;

  /** Numele întreg, sau un gol cinstit dacă n-a scris nimic. */
  const numeIntreg = (prenume: string | null, nume: string | null) =>
    [prenume, nume].filter(Boolean).join(' ') || null;

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="Înregistraţi fără plată"
        description={
          leaduri.length === 0
            ? 'Conturile care s-au oprit înainte de plată.'
            : (leaduri.length === 1
                ? '1 cont s-a oprit înainte de plată'
                : `${leaduri.length} conturi s-au oprit înainte de plată`) +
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
        <AdminStateBlock
          variant="empty"
          message="Nimeni nu s-a oprit înainte de plată. Toţi cei înregistraţi au un dealership."
        />
      ) : (
        <div className="rounded-lg border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Firma</TableHead>
                <TableHead>CUI</TableHead>
                <TableHead>Persoana</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Plan ales</TableHead>
                <TableHead>Înregistrat</TableHead>
                <TableHead>Ultima vizită</TableHead>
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
                          plată — e un lead mai slab, şi merită spus pe faţă. */}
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
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
