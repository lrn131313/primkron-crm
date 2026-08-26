import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 🟥 Ce se vedea
 *
 * La 90 de zile după plecare, firma clientului se şterge. Abonamentul ei pleacă
 * în cascadă, iar factura pe care i-am emis-o — care e a PRIMKRON, nu a lui —
 * îşi pierde legătura (`invoices.subscription_id` devine NULL).
 *
 * Şi atunci dispare de pe ecran. Nu din bază: de pe ECRAN.
 *
 * Măsurat 22 aug 2026, în tranzacţie anulată, cu o factură de probă cu număr
 * „PROBA-…" şi fără serie (deci fără să se ardă vreun număr fiscal):
 *
 *   ÎNAINTE : în lista din admin = 1 · se poate deschide = da
 *   DUPĂ    : factura încă în bază = 1 rând · în listă = 0 · se deschide = NU
 *
 * Comparaţie: ai chitanţele îndosariate după numele clientului. Clientul pleacă,
 * tai fişa lui din dosar — şi chitanţele, care sunt ale TALE, cad pe jos.
 *
 * ⚠️ Zero facturi de abonament în bază azi nu înseamnă că e în regulă: înseamnă
 * că modulul n-a fost lansat. Se repară ÎNAINTE să existe bani de pierdut.
 */

const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');
const migrari = readdirSync(MIGRARI)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const citeste = (f: string) => readFileSync(path.join(MIGRARI, f), 'utf8');

/** Ultima migrare care REscrie funcţia — celelalte sunt istorie. */
function migrareaVie(simbol: string): string {
  const gasite = migrari.filter((f) =>
    new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i').test(citeste(f))
  );
  if (gasite.length === 0) throw new Error(`\`${simbol}\` nu apare în nicio migrare`);
  return citeste(gasite[gasite.length - 1]);
}

/** Corpul unei singure funcţii din migrare, ca să nu citim vecinii ei. */
function corpul(simbol: string): string {
  const text = migrareaVie(simbol);
  const start = text.search(new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i'));
  const rest = text.slice(start);
  const capat = rest.indexOf('$function$;');
  return rest.slice(0, capat === -1 ? undefined : capat);
}

/** Comentariile se taie întâi: paza să se sperie de hoţ, nu de descrierea lui. */
const faraComentarii = (sql: string) =>
  sql
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');

/* 🟥 `stornarea_facturilor_neplatite` a fost pe lista asta până pe 23 aug 2026.
   Funcţia NU MAI EXISTĂ: stornarea automată a facturilor neîncasate s-a oprit,
   fiindcă neîncasarea de la o firmă nu e temei de ajustare a TVA (art. 287 Cod
   fiscal — falimentul cere hotărâre judecătorească, regula celor 12 luni e doar
   pentru persoane fizice). Vezi migrarea
   `20260823140000_factura_neplatita_ramane_creanta`.

   Proba de mai jos citeşte MIGRĂRILE, nu baza — deci ar fi trecut mai departe,
   verificând mulţumită o funcţie moartă. Se scoate de pe listă anume, nu din
   neatenţie. Ce i-a luat locul (`expira_abonamentele_fara_acces`) nu se uită la
   nicio factură, deci n-are ce legătură ruptă să caute. */
const FUNCTII = ['admin_facturile_abonamentelor', 'admin_factura_abonament'];

describe('🟥 niciun act nu se mai caută după legătura care se rupe', () => {
  it.each(FUNCTII)('%s nu mai cere `subscription_id is not null`', (simbol) => {
    /* Controlul negativ: pune la loc filtrul şi proba cade. Legătura e exact
       lucrul care dispare când firma clientului pleacă la 90 de zile. */
    expect(faraComentarii(corpul(simbol))).not.toMatch(/subscription_id\s+is\s+not\s+null/i);
  });

  it.each(FUNCTII)('%s se orientează după EMITENT, care nu se rupe', (simbol) => {
    /* Firma platformă nu emite altceva decât abonamente, deci „e a PRIMKRON"
       spune acelaşi lucru — dar rezistă la plecarea clientului. */
    expect(faraComentarii(corpul(simbol))).toMatch(/is_platform|dealership_id\s*=\s*v_platforma/i);
  });
});

describe('lista din administrare are amândouă izvoarele', () => {
  const lista = faraComentarii(corpul('admin_facturile_abonamentelor'));

  it('🟥 arhiva se citeşte din FACTURI, nu din abonamente', () => {
    expect(lista).toMatch(/arhiva as \(/i);
    expect(lista).toMatch(/from public\.invoices f/i);
    expect(lista).toMatch(/union all/i);
  });

  it('rândurile de lucru rămân legate de abonamentele vii', () => {
    expect(lista).toMatch(/de_emis as \(/i);
    expect(lista).toMatch(/from public\.subscriptions s/i);
    expect(lista).toMatch(/s\.status in \('active', 'suspended'\)/i);
  });

  it('🟥 un act nu apare de două ori', () => {
    /* Fără excluderea asta, factura lunii curente ar veni şi din `de_emis`, şi
       din `arhiva` — două rânduri pentru aceeaşi hârtie, adică bani număraţi
       de două ori la o citire grăbită. */
    expect(lista).toMatch(/not exists \(select 1 from de_emis e where e\.inv_id = f\.id\)/i);
  });

  it('numele clientului se ia de pe ACT, nu din fişa care poate dispărea', () => {
    expect(lista).toMatch(/f\.customer_name/);
  });

  it('🟥 nici planul, nici perioada nu se ghicesc pe rândurile de arhivă', () => {
    /* PLANUL nu e rubrică pe factură, deci rămâne gol: „nu ştim" se scrie ca
       gol, nu ca o valoare inventată — ecranul scrie „Abonament încheiat" şi
       trimite la act.

       PERIOADA, în schimb, a devenit rubrică pe 23 aug 2026
       (`invoices.service_period_start/end`). De atunci se CITEŞTE de pe act,
       ceea ce e opusul ghicitului. Pe actele mai vechi coloanele sunt goale şi
       rândul rămâne gol — nu reconstituit. */
    expect(lista).toMatch(/null::text,\s*$/m);
    expect(lista).toMatch(/f\.service_period_start::date/);
    expect(lista).toMatch(/f\.service_period_end::date/);
  });

  it('🟥 rândul de arhivă NU împrumută perioada de la abonament', () => {
    /* Ăsta e ghicitul de care ne temeam: `current_period_*` e perechea în care
       o jumătate stătea pe loc. Pe un act deja emis, adevărul e cel îngheţat pe
       hârtie, nu ce mai arată azi rândul de abonament. */
    const arhiva = lista.slice(lista.indexOf('arhiva as ('));
    expect(arhiva).not.toMatch(/current_period_start|current_period_end/i);
  });
});

describe('🟥 ecranul ştie că abonamentul poate lipsi', () => {
  const ECRAN = path.resolve(__dirname, '../../..', 'pages/admin/AdminFacturiAbonamente.tsx');
  const sursa = readFileSync(ECRAN, 'utf8');

  it('rândul are cheie şi fără abonament', () => {
    /* `key={r.subscription_id}` ar fi fost `null` pe toate rândurile de
       arhivă — React le-ar fi amestecat între ele la fiecare re-desenare. */
    expect(sursa).toMatch(/key=\{r\.invoice_id \?\? r\.subscription_id\}/);
  });

  it('butonul „Generează" nu se desenează fără abonament', () => {
    /* `strictNullChecks` e stins în proiect, deci tipul NU opreşte un
       `mutate(null)` — verificarea trebuie scrisă de mână. */
    expect(sursa).toMatch(/!r\.subscription_id \?/);
  });
});
