"""Ferestrele „ce se pierde dacă ştergi" spun tot adevărul?

    python3 scripts/verifica-ce-pierzi-la-stergere.py

Cod 0 = fiecare masă-copil e pomenită în fereastra de dinaintea ştergerii.
Cod 1 = există măcar una despre care omul nu află nimic.

## De ce există

Când dai „Şterge" pe o maşină, pe un client, pe o vânzare, apare o fereastră
care spune ce se duce odată cu ea: „3 poze, 2 note, 1 rezervare". Numărătoarea
aia e scrisă DE MÂNĂ, masă cu masă, în funcţiile `get_*_delete_impact`.

Iar o listă scrisă de mână rămâne în urmă. Măsurat pe 16 aug 2026: masa
`inchideri_alerte_documente`, făcută în aceeaşi zi, se ştergea odată cu maşina
şi nu apărea în nicio numărătoare. Fereastra spunea „se şterg 3 lucruri" când
se ştergeau 4.

Comparaţie: e ca lista de bagaje de pe uşa dubei. Dacă pui o cutie nouă în
duba şi nu treci nimic pe listă, la descărcare nimeni nu observă că lipseşte.
Scriptul ăsta nu citeşte lista de pe uşă — deschide duba şi numără.

## Cum numără

Catalogul Postgres ştie exact ce masă atârnă de care, prin cheile străine, şi
ce se întâmplă la ştergere:

  * CASCADE  — rândurile MOR odată cu părintele. Omul trebuie să afle.
  * SET NULL — rândurile RĂMÂN, dar rup legătura. Omul trebuie să afle.
  * RESTRICT / NO ACTION — baza refuză ştergerea. Aici tace fereastra de
    impact, fiindcă treaba e a listei de blocaje, nu a numărătorii.

Deci: pentru fiecare pereche (părinte, funcţie de impact), fiecare copil
CASCADE sau SET NULL trebuie să apară pe numele lui în textul funcţiei.

## Partea a doua: le şi CHEAMĂ

Prima parte citeşte textul funcţiilor. Textul poate fi frumos şi funcţia tot
ruptă: pe 16 aug 2026, `get_car_delete_blockers` cerea coloana
`service_orders.deleted_at`, care nu există. Postgres răspundea `42703` la
fiecare chemare, deci lista de blocaje nu apărea NICIODATĂ, iar
`delete_car_cascade` — care cheamă chiar el funcţia asta — pica şi el. Nicio
maşină nu se putea şterge, iar din ecran părea doar că „nu merge".

Aşa că partea a doua chemă fiecare funcţie pe date adevărate, împrumutând
identitatea unui om real, şi dă totul înapoi. O eroare aici înseamnă un drum
rupt, nu o listă incompletă.

## Ce NU prinde

Că numărătoarea e CORECTĂ — doar că masa e pomenită şi funcţia merge. O
funcţie care numără `car_images` cu un filtru greşit trece de paza asta.
Pentru asta sunt probele din `scripts/proba-*.sql`.
"""

import json
import pathlib
import subprocess
import sys

PROIECT = pathlib.Path(__file__).resolve().parent.parent
REF = 'rlimecnytanppzmgbtlp'

# Ce fereastră răspunde pentru ce părinte. O pereche nouă se adaugă aici —
# dar copiii ei se află singuri, din catalog.
FERESTRE = {
    'cars': 'get_car_delete_impact',
    'customers': 'get_customer_delete_impact',
    'sales': 'get_sale_delete_impact',
    'invoices': 'get_invoice_delete_impact',
    'service_orders': 'get_service_order_delete_impact',
    # Lead-ul a fost singurul FĂRĂ fereastră de impact până pe 22 aug 2026:
    # scria o propoziţie fixă, „Lead-ul dispare din pipeline". `deal_notes` e pe
    # CASCADE şi pleca tăcut — 9 notiţe pe 7 lead-uri din 21, măsurat.
    'sales_pipeline': 'get_lead_delete_impact',
}

# Cine spune DE CE nu se poate şterge. Copiii pe RESTRICT / NO ACTION opresc
# ştergerea în bază; dacă lista de blocaje nu-i pomeneşte, omul apasă butonul şi
# primeşte o eroare brută de cheie străină, fără să afle ce s-o facă.
LISTE_DE_BLOCAJE = {
    'cars': 'get_car_delete_blockers',
    'customers': 'get_customer_delete_blockers',
    'sales': 'get_sale_delete_blockers',
    'invoices': 'get_invoice_delete_blockers',
    'service_orders': 'get_service_order_delete_blockers',
    # Lead-ul are UN copil pe cheie tare: vânzarea ieşită din el. Cheia era
    # `SET NULL`, deci nu apare la verificarea pe RESTRICT — rostul rândului
    # ăstuia e paznicul: `trg_paznicul_stergerii` de pe `sales_pipeline`
    # trebuie să CHEME funcţia asta, nu doar ecranul (22 aug 2026).
    'sales_pipeline': 'get_lead_delete_blockers',
}

# Reguli care nu depind de COPII, ci de STAREA rândului însuşi. N-au listă de
# blocaje (n-ar avea ce pune în ea — nu-l ţine nimeni din afară), au o funcţie
# care spune de ce rândul rămâne. Paza se verifică la fel: un declanşator
# BEFORE DELETE care CHEAMĂ acea funcţie, ca uşa din faţă şi uşa din spate să nu
# poată spune vreodată lucruri diferite.
REGULI_DE_STARE = {
    'contracts': 'de_ce_ramane_documentul',
}

# Copii pe care fereastra n-are de ce să-i pomenească, cu motivul scris.
# Fără motiv nu se adaugă nimic aici — altfel lista devine tot o listă de mână.
IERTATE = {
    ('customers', 'sales'):
        'doar `referred_by_customer_id` — coloana unui concept scos din produs '
        '(recomandările, şterse 14 aug 2026), 0 rânduri. De curăţat separat; '
        'nu punem în faţa dealerului vocabularul unei funcţii moarte. '
        'Legătura vie, `sales.customer_id`, e RESTRICT: blochează, nu pierde.',
}

# Copii care opresc ştergerea şi NU apar în lista de blocaje, cu motivul.
IERTATE_LA_BLOCAJE = {
    ('customers', 'contract_party_snapshots'):
        'ÎNCHISĂ pe 16 aug 2026. Poza părţilor ţine clientul pe NO ACTION, dar '
        'nu poate rămâne niciodată singură: dispare cu contractul şters de-a '
        'binelea (CASCADE) ŞI cu cel aruncat la coş (declanşatorul '
        '`trg_poza_pleaca_cu_contractul`). Deci ori de câte ori există o poză, '
        'există şi contractul ei nearuncat — iar contractul E în lista de '
        'blocaje, cu link. Hotărârea ownerului: „orice ştergere nu poate fi '
        'recuperată", deci poza pleacă, nu rămâne agăţată.',
}

# Cine RĂSPUNDE de fişiere, pentru fiecare fel de lucru. Altceva decât
# `FERESTRE` (care doar NUMĂRĂ înainte) şi decât `LISTE_DE_BLOCAJE` (care spun
# de ce nu se poate). Funcţiile astea trebuie să ştie de fiecare cale de fişier
# care ar dispărea, fiindcă baza NU poate şterge din depozit — vezi
# `caile_de_scos`.
#
# De obicei e chiar funcţia care şterge. La SARCINI nu se poate: dreptul de
# ştergere nu e „firma ta", ci „ce-ai făcut TU, sau eşti patronul". O funcţie
# `SECURITY DEFINER` care ar şterge ar ocoli regula asta, iar ca s-o păstreze ar
# trebui rescrisă politica înăuntru — două locuri care spun aceeaşi regulă şi
# care într-o zi se contrazic. Aşa că ştergerea rămâne sub RLS, în ecran, şi
# aici e trecută funcţia care doar CITEŞTE fişierele (`fisierele_sarcinilor`).
# Ce se verifică e acelaşi lucru: cine răspunde de un drum ştie de fişierele lui.
FUNCTII_DE_STERGERE = {
    'cars': 'delete_car_cascade',
    'customers': 'delete_customer_cascade',
    'sales': 'delete_sale_cascade',
    'contracts': 'delete_contract_with_cascade',
    'invoices': 'delete_invoice_cascade',
    'service_orders': 'delete_service_order_cascade',
    'test_drives': 'delete_test_drive_cascade',
    'tasks': 'fisierele_sarcinilor',
}

# Coloane de fişier pe care funcţia n-are de ce să le culeagă, cu motivul scris.
IERTATE_LA_FISIERE = {
    ('contracts', 'contracts', 'docx_url'):
        'coloană MOARTĂ: 0 rânduri completate din 441 şi ZERO apelanţi în tot '
        'depozitul de cod (măsurat 17 aug 2026). A rămas dintr-o migrare din '
        'februarie care pregătea export DOCX; funcţia n-a fost scrisă niciodată. '
        'De scos separat — ştergerea unei coloane e ireversibilă pe planul fără '
        'copii de siguranţă, deci nu se face în treacăt.',
    ('customers', 'customer_documents', 'file_url'):
        'NU e alt fişier: e adresa web a ACELUIAŞI obiect pe care îl ţine '
        '`storage_path`, care se culege. Verificat rând cu rând: file_url = '
        '".../object/public/customer-files/" || storage_path.',
    ('cars', 'car_documents', 'file_url'):
        'la fel ca la clienţi — adresa web a obiectului din `storage_path`.',
    ('service_orders', 'service_documents', 'file_url'):
        'la fel — adresa web a obiectului din `storage_path`.',
    ('invoices', 'invoices', 'stripe_hosted_invoice_url'):
        'NU e fişierul nostru: e adresa paginii de plată de pe stripe.com '
        '(`hosted_invoice_url`), pusă din semnalul Stripe. N-avem ce şterge '
        'dintr-o găleată — obiectul nu e la noi. Măsurat 21 aug 2026: singurul '
        'loc care o scrie e `factura_de_abonament_din_semnal_stripe`, din '
        '`p_hosted_url`.',
    ('invoices', 'invoices', 'supplier_logo_url'):
        'e ACELAŞI obiect ca `dealership_settings.logo_url` — sigla firmei, '
        'îngheţată pe factură ca adresă, nu copiată ca fişier nou. Toate cele '
        'PATRU funcţii care o scriu o iau de acolo (`_emite_factura_abonament`, '
        '`auto_generate_deal_drafts`, `admin_previzualizeaza_factura_abonament`, '
        '`stornarea_facturilor_neplatite`), verificat 21 aug 2026. Dacă '
        '`delete_invoice_cascade` ar culege-o, ştergerea UNEI facturi ar lăsa '
        'firma fără siglă pe toate celelalte hârtii. Sigla pleacă odată cu '
        'firma, prin `cleanup-dealership-storage`.',
}

# Găleţi în care se scrie DOAR de pe server, deci n-au nevoie de o regulă de
# ştergere pentru conturi obişnuite. Fără motiv scris nu se adaugă nimic aici.
GALETI_DOAR_DE_PE_SERVER = {
    'arhive-dealeri':
        'arhiva unei firme închise; o scrie funcţia de margine şi o şterge '
        'lanţul de 90 de zile, amândouă cu cheia de serviciu.',
    'email-attachments':
        'ataşamentele mailurilor primite, scrise de vestitorul Resend. '
        'Dealerul le citeşte, nu le administrează.',
    'primkron-assets':
        'materialele NOASTRE de marketing, nu ale vreunui dealer.',
}

# Fişiere aşezate în afara rafturilor pe firmă, dar despre care ŞTIM ce sunt.
# Cheia e `galeata/calea`. Fără măsurătoare scrisă nu se adaugă nimic aici — un
# fişier necunoscut care „pare de probă" poate fi actul cuiva.
FISIERE_RATACITE_STIUTE = {
    'customer-files/test/test.txt':
        'urmă de probă manuală: 9 octeţi, `text/plain`, fără proprietar, '
        '28 mar 2026. Nu e act de client. Lăsat pe loc — ştergerea din depozit '
        'e ireversibilă şi Supabase e pe planul gratuit, fără copii de siguranţă.',
}

REGULI = {'c': 'CASCADE', 'n': 'SET NULL', 'r': 'RESTRICT', 'a': 'NO ACTION'}

# Singura masă care are voie să scrie în `deleted_at`. Nu e coşul dealerului, e
# evidenţa NOASTRĂ despre o firmă închisă: o pune
# `reconcile_dealership_active_status` la 90 de zile fără abonament, iar
# ştergerea adevărată a datelor e alt lanţ (`sterge_datele_firmei`, cron 04:00).
COSURI_PERMISE = ('dealerships',)


def cate(n: int, unul: str, mai_multe: str) -> str:
    """„1 masă", „11 mese", „78 de mese" — româna are TREI forme, nu două.

    De la 20 în sus se intercalează „de". Fără regula asta raportul spune
    „1 mese", ceea ce îl face să pară scris de-o maşină şi îl scade în ochii
    celui care-l citeşte la 3 dimineaţa.
    """
    if n == 1:
        return f'{n} {unul}'
    if n % 100 >= 20 or n % 100 == 0:
        return f'{n} de {mai_multe}'
    return f'{n} {mai_multe}'


def env() -> dict:
    d = {}
    for linie in (PROIECT / '.env.local').read_text(encoding='utf-8').splitlines():
        if '=' in linie and not linie.strip().startswith('#'):
            k, _, v = linie.partition('=')
            d[k.strip()] = v.strip().strip('"').strip("'")
    return d


def sql(interogare: str):
    """Merge prin API-ul de management; `curl` fiindcă Cloudflare refuză urllib."""
    jeton = env()['SUPABASE_ACCESS_TOKEN']
    r = subprocess.run(
        ['curl', '-s', '-X', 'POST',
         f'https://api.supabase.com/v1/projects/{REF}/database/query',
         '-H', f'Authorization: Bearer {jeton}',
         '-H', 'Content-Type: application/json',
         '--data-binary', '@-'],
        input=json.dumps({'query': interogare}), text=True, capture_output=True,
    )
    if r.returncode != 0:
        raise SystemExit(f'curl a picat: {r.stderr[:300]}')
    try:
        return json.loads(r.stdout)
    except json.JSONDecodeError:
        raise SystemExit(f'răspuns neaşteptat: {r.stdout[:300]}')


def copiii(parinti, reguli=('c', 'n')):
    lista = ', '.join(f"'public.{p}'::regclass" for p in parinti)
    feluri = ', '.join(f"'{r}'" for r in reguli)
    return sql(f"""
        select distinct
          con.confrelid::regclass::text as parinte,
          con.conrelid::regclass::text  as copil,
          con.confdeltype               as regula,
          (select string_agg(a.attname, ',' order by k.ord)
             from unnest(con.conkey) with ordinality k(att, ord)
             join pg_attribute a
               on a.attrelid = con.conrelid and a.attnum = k.att) as coloana
        from pg_constraint con
        where con.contype = 'f'
          and con.confrelid in ({lista})
          and con.confdeltype in ({feluri})
        order by 1, 2
    """)


def fisiere_neculese():
    """Ce FIŞIERE rămân în depozit după ce rândul pleacă din bază.

    Baza nu poate şterge din depozit: paznicul Supabase
    (`storage.protect_delete`) refuză orice ştergere pornită din SQL. Deci
    funcţia de ştergere trebuie să ADUNE căile cât rândurile mai există şi să le
    întoarcă ecranului, care are voie. Dacă n-o face, fişierul rămâne pe disc
    pentru totdeauna — cu CNP-ul, buletinul sau contractul omului în el, şi fără
    niciun rând în bază care să mai ştie de el.

    ## Se caută în DOUĂ feluri, fiindcă unul singur minte

    **1. Arborele cheilor străine**, recursiv. Nu doar copiii direcţi: la
    vânzare, `tasks → task_attachments` e la al DOILEA nivel, iar o interogare
    pe un singur nivel îl pierde.

    **2. Sursa funcţiei**, după `DELETE FROM public.<masă>`. 🟥 Asta e partea
    fără de care auditul sună convingător şi e greşit. Cazul măsurat, de două
    ori pe `tasks.related_sale_id`: catalogul spunea că sarcinile SUPRAVIEŢUIESC
    vânzării, iar o linie scrisă de mână în `delete_sale_cascade` le omora
    oricum. (Pe 22 aug 2026 cheia a devenit `RESTRICT` şi linia a fost scoasă —
    vezi migrările `20260822025242` şi `20260822025443` — dar clasa rămâne:
    orice `DELETE` scris în cod e invizibil pentru catalog.)

    Mesele găsite pe drumul al doilea intră în arbore ca rădăcini noi, cu tot cu
    cascada lor.

    Pentru fiecare masă din arbore se iau coloanele de text care ţin căi
    (`%path%`, `%url%`) şi se cere ca sursa funcţiei să pomenească **şi masa, şi
    coloana**. Nu e o dovadă că le culege bine — e o dovadă că ştie de ele.

    🟥 Amândouă, nu doar coloana. Prima versiune cerea doar numele coloanei şi
    era verde degeaba: `storage_path` se cheamă la fel în şase mese, aşa că
    `delete_customer_cascade`, care culege `customer_documents.storage_path`,
    trecea şi pentru `task_attachments.storage_path` — pe care nu-l culegea.
    Un cuvânt prea des ca să însemne ceva.
    """
    perechi = ', '.join(f"('{m}', '{f}')" for m, f in FUNCTII_DE_STERGERE.items())
    randuri = sql(f"""
        with recursive
        radacini(masa, functia) as (values {perechi}),
        -- mesele omorâte de un DELETE scris de mână în sursa funcţiei
        sterse_de_mana as (
          select * from (
            select r.masa as radacina, r.functia,
                   (regexp_matches(pg_get_functiondef(p.oid),
                                   'DELETE\\s+FROM\\s+public\\.(\\w+)', 'gi'))[1] as masa
              from radacini r
              join pg_proc p on p.proname = r.functia
              join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
          ) x
          -- Fiecare funcţie îşi şterge şi propria masă; aia nu e o cale în plus,
          -- e chiar rădăcina. Fără filtrul ăsta, orice gaură se raportează de
          -- două ori, ceea ce face raportul să pară mai rău decât e.
          where x.masa <> x.radacina
        ),
        seminte(radacina, functia, masa, drum) as (
          select masa, functia, masa, masa from radacini
          union all
          select radacina, functia, masa, radacina || ' →(cod) ' || masa
            from sterse_de_mana
        ),
        arbore(radacina, functia, masa, adancime, drum) as (
          select radacina, functia, masa, 0, drum from seminte
          union all
          select a.radacina, a.functia,
                 replace(con.conrelid::regclass::text, 'public.', ''),
                 a.adancime + 1,
                 a.drum || ' → ' || replace(con.conrelid::regclass::text, 'public.', '')
            from arbore a
            join pg_constraint con
              on con.contype = 'f' and con.confdeltype = 'c'
             and con.confrelid = ('public.' || a.masa)::regclass
           where a.adancime < 4
             and position(replace(con.conrelid::regclass::text, 'public.', '') in a.drum) = 0
        )
        select distinct a.radacina, a.functia, a.masa, a.drum, c.column_name as coloana,
               coalesce((select pg_get_functiondef(p.oid) ~ ('\\m' || a.masa || '\\M')
                              and pg_get_functiondef(p.oid) ~ ('\\m' || c.column_name || '\\M')
                           from pg_proc p
                           join pg_namespace n on n.oid = p.pronamespace
                          where n.nspname = 'public' and p.proname = a.functia
                          limit 1), false) as o_stie
          from arbore a
          join information_schema.columns c
            on c.table_schema = 'public' and c.table_name = a.masa
           and c.column_name ~ 'path|url' and c.data_type = 'text'
         order by 1, 4, 5
    """)
    if not isinstance(randuri, list):
        raise SystemExit(f'nu am putut citi arborele de fişiere: {str(randuri)[:300]}')

    return [
        (r['radacina'], r['functia'], r['drum'], r['coloana'])
        for r in randuri
        if not r['o_stie']
        and (r['radacina'], r['masa'], r['coloana']) not in IERTATE_LA_FISIERE
    ]


def galeti_incuiate_pe_dinafara():
    """Găleţi în care se poate PUNE, dar din care nu se poate SCOATE.

    O găleată fără nicio regulă de ştergere e o cameră în care intri cu cutii şi
    nu mai ieşi cu niciuna. Şi nu se vede: Supabase răspunde `200 success` când
    politica îl opreşte — nu ridică eroare, doar întoarce lista goală a celor
    şterse. Un coş de gunoi cu fund fals.

    🟥 Măsurat 17 aug 2026, de două ori în aceeaşi oră:

      * `task-attachments` cerea `auth.uid() = owner` — doar cine urcase
        fişierul îl putea scoate. Patronul care ştergea sarcina unui agent nu
        putea. Reparaţia făcută cu o oră înainte părea că merge; nu mergea.
      * `team-attachments` n-avea NICIO regulă. Codul care curăţa un ataşament
        rămas după un mesaj nereuşit chema depozitul degeaba — şi avea deasupra
        şi un `catch {}` gol, deci două tăceri suprapuse.
      * `efactura-xml` la fel, zero reguli, prinsă înainte să apuce să doară:
        găleata era încă goală.

    Verificarea e simplă dinadins: EXISTĂ vreo regulă de ştergere pe găleată?
    Nu judecă dacă e destul de largă — aia se probează apăsând butonul.
    """
    randuri = sql("""
        select b.id as galeata,
               count(*) filter (where p.polcmd in ('d','*')) as reguli,
               (select count(*) from storage.objects o where o.bucket_id = b.id) as fisiere
          from storage.buckets b
          left join pg_policy p
            on p.polrelid = 'storage.objects'::regclass
           and pg_get_expr(p.polqual, p.polrelid) like '%' || b.id || '%'
         group by b.id
        having count(*) filter (where p.polcmd in ('d','*')) = 0
         order by 3 desc, 1
    """)
    if not isinstance(randuri, list):
        raise SystemExit(f'nu am putut citi politicile depozitului: {str(randuri)[:300]}')

    return [(r['galeata'], r['fisiere']) for r in randuri
            if r['galeata'] not in GALETI_DOAR_DE_PE_SERVER]


def fisiere_in_afara_firmei():
    """Fişiere pe care mătura firmei nu le-ar găsi niciodată.

    Când o firmă se şterge, `ce_fisiere_are_firma()` adună tot ce are calea
    începând cu **numărul firmei**, din orice găleată. Curat, fără liste scrise
    de mână — dar stă pe o presupunere: că fiecare fişier e aşezat aşa.

    Presupunerea aia nu e impusă nicăieri. Un drum de încărcare nou care ar pune
    fişierul altundeva ar trece toate probele — şi s-ar vedea abia la ştergerea
    firmei, adică exact atunci când nu mai poţi repara nimic. Un dosar pus pe alt
    raft decât cel cu numele clientului: se găseşte cât timp îl cauţi anume, dar
    la mutare rămâne în urmă.

    Sunt DOUĂ feluri de rătăciţi, amândoi verificaţi aici:
      * fără numărul unei firme în faţă → mătura nu-i vede
      * cu numărul unei firme care NU MAI EXISTĂ → au supravieţuit deja unei
        ştergeri, deci sunt date rămase pe veci

    Măsurat 17 aug 2026: 96 de fişiere, unul singur rătăcit —
    `customer-files/test/test.txt`, 9 octeţi, `text/plain`, fără proprietar, din
    28 martie. Urmă de probă manuală, nu date de client.
    """
    randuri = sql("""
        with obiecte as (
          select o.bucket_id, o.name, split_part(o.name, '/', 1) as raft
            from storage.objects o
           where o.bucket_id not in ('primkron-assets', 'arhive-dealeri')
        )
        select bucket_id, name,
               case when raft !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                    then 'fara numarul unei firme in fata'
                    else 'firma nu mai exista' end as de_ce
          from obiecte
         where raft !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            or not exists (select 1 from public.dealerships d where d.id::text = raft)
         order by bucket_id, name
    """)
    if not isinstance(randuri, list):
        raise SystemExit(f'nu am putut citi depozitul: {str(randuri)[:300]}')

    return [(r['bucket_id'], r['name'], r['de_ce']) for r in randuri
            if f"{r['bucket_id']}/{r['name']}" not in FISIERE_RATACITE_STIUTE]


def sursele(functii):
    lista = ', '.join(f"'{f}'" for f in functii)
    return sql(f"""
        select p.proname, pg_get_functiondef(p.oid) as src
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname in ({lista})
    """)


# Ce se cheamă cu adevărat, şi de unde se ia un rând de probă pentru fiecare.
DRUMURI = [
    ('cars', 'get_car_delete_impact', 'p_car_id'),
    ('cars', 'get_car_delete_blockers', 'p_car_id'),
    ('customers', 'get_customer_delete_impact', 'p_customer_id'),
    ('customers', 'get_customer_delete_blockers', 'p_customer_id'),
    ('sales', 'get_sale_delete_impact', 'p_sale_id'),
    ('sales', 'get_sale_delete_blockers', 'p_sale_id'),
    ('invoices', 'get_invoice_delete_impact', 'p_invoice_id'),
    ('invoices', 'get_invoice_delete_blockers', 'p_invoice_id'),
    ('service_orders', 'get_service_order_delete_impact', 'p_id'),
    ('sales_pipeline', 'get_lead_delete_impact', 'p_deal_id'),
]


def chemate() -> list[tuple[str, str]]:
    """Cheamă fiecare funcţie pe un rând adevărat. Întoarce (funcţie, eroare)."""
    bucati = []
    for masa, fn, param in DRUMURI:
        bucati.append(f"""
    select id into v_rand from public.{masa}
    where dealership_id = v_firma
    order by created_at limit 1;
    if v_rand is null then
      v_raport := v_raport || format(E'\\n  SARITA %s: masa {masa} e goala', '{fn}');
    else
      begin
        perform public.{fn}({param} => v_rand);
      exception when others then
        get stacked diagnostics v_mesaj = message_text;
        v_raport := v_raport || format(E'\\n  {fn}|%s|%s', sqlstate, v_mesaj);
      end;
    end if;
""")

    interogare = """
do $$
declare
  v_om uuid; v_firma uuid; v_rand uuid; v_mesaj text; v_raport text := '';
begin
  select p.id, p.dealership_id into v_om, v_firma
  from public.profiles p
  join public.cars c on c.dealership_id = p.dealership_id
  where p.dealership_id is not null
  group by p.id, p.dealership_id
  order by count(c.id) desc
  limit 1;

  if v_om is null then
    raise exception 'PROBA: n-am gasit niciun om cu firma si masini.';
  end if;

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_om, 'role', 'authenticated')::text, true);
""" + ''.join(bucati) + """
  raise exception E'REZULTAT%s', v_raport;
end $$;
"""
    r = sql(interogare)
    text = json.dumps(r)
    picate = []
    for linie in text.split('\\n'):
        if '|' in linie:
            bucata = linie.strip().split('|')
            if len(bucata) >= 3:
                picate.append((bucata[0], f'{bucata[1]} — {bucata[2].rstrip(chr(92))}'))
    return picate


def paznicii() -> list[tuple[str, str, str]]:
    """Fiecare masă cu listă de blocaje are un declanşator care O CHEAMĂ?

    🟥 Măsurat 17 aug 2026: nu. `delete_car_cascade` refuza o maşină cu 3
    blocaje, dar un `delete from public.cars` pornit din browser trecea prin
    RLS ca prin brânză. Toate regulile trăiau doar în RPC-uri, adică erau o
    sugestie pentru cine intra pe uşa din faţă.

    Rudă cu „paznic angajat, fără tură": o funcţie de verificare pe care n-o
    cheamă niciun declanşator arată exact ca una care merge.

    Numele funcţiei aşteptate se caută în DOUĂ locuri, fiindcă cele două feluri
    de paznic o poartă altfel: paznicul generic o primeşte ca argument (deci
    apare în definiţia declanşatorului), iar paznicul de stare o cheamă din
    corpul lui (deci apare în sursa funcţiei de declanşator).

    Întoarce lista lipsurilor: (masă, funcţia aşteptată, ce s-a găsit).
    """
    randuri = sql("""
      select c.relname as masa,
             t.tgname  as declansator,
             pg_get_triggerdef(t.oid) as def,
             p.prosrc  as sursa
        from pg_trigger t
        join pg_class c on c.oid = t.tgrelid
        join pg_proc  p on p.oid = t.tgfoid
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and not t.tgisinternal
         and (t.tgtype & 8) = 8      -- DELETE
         and (t.tgtype & 2) = 2      -- BEFORE
    """)
    pe_masa: dict[str, list[dict]] = {}
    for r in randuri:
        pe_masa.setdefault(r['masa'], []).append(r)

    lipsuri = []
    for masa, fn in {**LISTE_DE_BLOCAJE, **REGULI_DE_STARE}.items():
        gasite = pe_masa.get(masa, [])
        if any(fn in t['def'] or fn in (t['sursa'] or '') for t in gasite):
            continue
        gasit = ', '.join(
            t['def'].split(' EXECUTE FUNCTION ')[-1] for t in gasite
        ) or 'niciun declanşator BEFORE DELETE'
        lipsuri.append((masa, fn, gasit))
    return lipsuri


def cosuri_neincuiate() -> list[dict]:
    """Vreo masă are rubrică de coş fără lacăt — sau ceva deja aruncat în el?

    🟥 Măsurat 17 aug 2026: 8 rânduri stăteau ascunse în bază de luni de zile,
    invizibile în aplicaţie şi imposibil de scos. Owner: „când ştergi o intrare,
    se şterge complet din baza de date şi backend. Nu are rost să se şteargă din
    UI şi să rămână în bază, pentru că nu oferim posibilitate de restaurare."

    Coşul s-a golit şi s-a încuiat (`trg_cosul_e_incuiat`). Paza asta prinde
    două feluri de recidivă:
      1. o masă NOUĂ cu `deleted_at`, fără lacăt — coşul se redeschide pe furiş;
      2. un rând ajuns totuşi în coş — deci lacătul a fost ocolit sau scos.

    Comparaţie: nu verifică doar că uşa e încuiată, ci se şi uită înăuntru.
    """
    return sql(f"""
      with mese as (
        select c.oid, c.relname as masa
          from pg_attribute a
          join pg_class c on c.oid = a.attrelid
          join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r'
           and a.attname = 'deleted_at' and a.attnum > 0 and not a.attisdropped
           and c.relname not in ({', '.join(f"'{m}'" for m in COSURI_PERMISE)})
      ),
      cu_lacat as (
        select m.masa,
               exists (select 1 from pg_trigger t
                        where t.tgrelid = m.oid and not t.tgisinternal
                          and t.tgname = 'trg_cosul_e_incuiat') as incuiat
          from mese m
      )
      select l.masa, l.incuiat,
             (xpath('/row/c/text()',
               query_to_xml(format('select count(*) as c from public.%I where deleted_at is not null', l.masa),
                            false, true, '')))[1]::text::bigint as in_cos
        from cu_lacat l
       where not l.incuiat
          or (xpath('/row/c/text()',
               query_to_xml(format('select count(*) as c from public.%I where deleted_at is not null', l.masa),
                            false, true, '')))[1]::text::bigint > 0
       order by 1
    """)


# ---------------------------------------------------------------------------
# A cincea verificare: cheile care fac ORFANI
# ---------------------------------------------------------------------------
#
# Regula ownerului (spec `2026-08-17-ce-blocheaza-stergerea-design.md`):
#
#   „Orfani nu există. Nimic nu rămâne pe ecran arătând spre ceva care nu mai e."
#
# `ON DELETE SET NULL` între două lucruri de business face exact opusul: ştergi
# maşina, iar contractul rămâne pe ecran cu rubrica „maşină" goală. Nimeni nu
# primeşte nicio eroare. Nimeni nu află.
#
# Comparaţie: rupi o pagină din dosar şi laşi în urmă o trimitere „vezi pagina
# 12". Pagina 12 nu mai există, dar trimiterea arată la fel de încrezătoare.
#
# TREI feluri de `SET NULL` sunt corecte, şi se recunosc DIN CATALOG, nu dintr-o
# listă scrisă de mână:
#   1. părintele e o PERSOANĂ (`profiles`, `auth.users`) — angajatul pleacă,
#      notiţa lui rămâne, doar autorul devine necunoscut;
#   2. copilul e JURNALUL (`activity_log`) — el supravieţuieşte tot, asta îi e
#      treaba;
#   3. legătură spre EA ÎNSĂŞI — răspunsul la un mesaj şters, subtask-ul unui
#      task şters.
#
# Restul intră în `SET_NULL_STIUTE`. Cine are motiv scris e în regulă. Cine are
# `None` e MĂSURAT şi AŞTEAPTĂ hotărârea ownerului — se tipăreşte la fiecare
# rulare, ca să nu se uite, dar nu strică codul de ieşire (altfel paznicul ar
# ţipa în fiecare zi acelaşi lucru şi l-ar învăţa pe om să nu-l mai citească).
#
# 🟥 Orice cheie care NU e în listă e o SCURGERE NOUĂ şi opreşte scriptul. Ăsta
# e clichetul: nu repară trecutul, dar îl împiedică să crească.
#
# ## Ce NU vede paza asta (măsurat 22 aug 2026)
#
# Catalogul ştie doar de legături scrise ca CHEIE STRĂINĂ. Trei coloane arată
# spre alte mese fără cheie, fiindcă sunt „polimorfe" — perechea (`entity_type`,
# `entity_id`) poate arăta azi spre o maşină, mâine spre un client, deci nu se
# poate lega de o singură masă:
#
#   activity_log.entity_id          — JURNALUL. Supravieţuieşte tot, asta îi e
#                                     treaba; nu e orfan, e istorie.
#   tasks.linked_entity_id          — 0 rânduri completate azi.
#   notifications.related_entity_id — 0 rânduri completate azi.
#
# Plus `arhive_dealeri` şi `stergeri_firme`, care sunt evidenţa NOASTRĂ despre o
# firmă ştearsă: trebuie să supravieţuiască firmei, altfel n-ar mai avea rost.
#
# Cele două cu 0 rânduri sunt gaura reală: în ziua în care cineva începe să le
# scrie, paza asta n-o să afle. Atunci se adaugă o a şasea verificare care
# numără orfanii POLIMORFI direct pe date. Azi ar fi un paznic fără tură.

SET_NULL_STIUTE = {
    ('customers', 'sales', 'referred_by_customer_id'):
        'coloana unui concept scos din produs (recomandările, 14 aug 2026), '
        '0 rânduri. Legătura vie, `sales.customer_id`, e RESTRICT.',
    ('team_messages', 'team_channel_members', 'last_read_message_id'):
        'semn de carte, nu legătură de business: „unde am rămas cu cititul". '
        'Mesajul şters TREBUIE să lase semnul gol — altfel n-ai unde-l pune.',

    # ↓ Măsurate 21 aug 2026. Aşteaptă hotărârea ownerului: fiecare devine ori
    #   BLOCAJ (cineva din afară ţine o copie), ori PLECARE (moare cu părintele).
    ('cars', 'sales_pipeline', 'car_id'):
        'HOTĂRÂT 22 aug 2026: rămâne SET NULL, dar lead-ul nu mai pierde nimic.\n'
        '`trg_leadul_isi_noteaza_masina` copiază marca, modelul şi anul pe\n'
        'lead la fiecare scriere; când maşina pleacă, notiţa rămâne şi ecranul\n'
        'scrie „Volvo XC40 (2024) · maşină ştearsă". Ownerul, 22 aug: „e bine\n'
        'să apară maşina chiar dacă a fost vândută, ca să ştim ce şi-ar dori\n'
        'clientul aproximativ." Un BLOCAJ ar fi fost mai rău: maşina vândută\n'
        'rămâne oricum în bază, iar lead-ul viu ar fi împiedicat curăţenia\n'
        'stocului fără să câştige nimic.',
    ('cars', 'tasks', 'related_car_id'):
        'PLEACĂ cu maşina (22 aug 2026, migrarea 20260822010720). Specul aprobat\n'
        'o spune scurt: „task → notiţă internă". Nu e act, nu e hârtia nimănui\n'
        'din afară — e un bileţel pe care ni-l lăsăm nouă. Maşina plecată,\n'
        'bileţelul n-are obiect: „Sună clientul despre" — despre ce?\n'
        'Măsurat: 33 de sarcini pe maşini (14 deschise, 19 închise).\n'
        '⚠️ În ACEEAŞI migrare, `delete_car_cascade` adună căile ataşamentelor\n'
        '(`task_attachments.storage_path`) ÎNAINTE de ştergere şi numără\n'
        'sarcinile în jurnal — altfel poza rămânea în depozit fără niciun rând\n'
        'care s-o ştie. Probat: înainte, calea NU apărea în lista de scos.',
    ('cars', 'test_drives', 'car_id'): None,
    ('contracts', 'sales', 'contract_id'):
        'RĂMÂNE (22 aug 2026). Documentul IEŞIT din firmă nu se poate şterge\n'
        'oricum — `_documentul_iesit_nu_se_arunca` îl opreşte. Ce se şterge e\n'
        'doar ciorna făcută automat, iar „vânzarea nu mai are hârtia aia" e\n'
        'atunci ADEVĂRUL, nu o rubrică pierdută. 1 rând.',
    ('customers', 'inchideri_alerte_documente', 'destinatar_id'):
        'PLEACĂ cu clientul (22 aug 2026, migrarea 20260822005515). Rândul e\n'
        'bifa „i-am rezolvat alerta LUI" — nu act, nu hârtie. Omul plecat, fapta\n'
        'notată nu mai există.\n'
        '🟥 Şi SET NULL chiar rupea: `destinatar_id` intră în cheia unică\n'
        '`uq_inchidere_pe_fapt` (cu NULLS NOT DISTINCT), deci golirea rubricii\n'
        'făcea rândul identic cu o închidere „fără client" → 23505. Cod pe care\n'
        '`sterge_datele_firmei` NU-l prinde, deci ar fi oprit ştergerea întregii\n'
        'firme la 90 de zile. Probat în tranzacţie anulată, înainte şi după.',
    ('customers', 'received_invoices', 'customer_id'):
        'RĂMÂNE (22 aug 2026). Factura primită stă 5 ani, cum cere legea\n'
        '(82/1991 art. 25, modificat de 36/2023) — `factura_primita_nu_se_sterge`\n'
        'o apără. Săgeata către fişa de client se goleşte, şi ASTA e chiar ce\n'
        'cere dreptul de a fi uitat: actul rămâne, omul nu mai e legat de el.\n'
        'Cele două nu se bat cap în cap. 0 rânduri.',
    ('dealership_document_templates', 'dealership_template_uploads',
     'target_template_id'):
        'RĂMÂNE (22 aug 2026). Masa ţine un FIŞIER (`storage_path`). Pe 22 aug\n'
        'am pus-o o oră pe CASCADE „ca să se alinieze"; nu se alinia cu nimic —\n'
        'nicio funcţie de ştergere nu se atinge de ea, deci era purtare NOUĂ,\n'
        'iar rândul plecat ar fi lăsat hârtia pe disc pe veci. Pusă la loc pe\n'
        'SET NULL prin migrarea 20260822004926. 0 rânduri.',
    ('dealership_document_templates', 'dealership_template_uploads',
     'resulting_template_id'):
        'RĂMÂNE (22 aug 2026). Notiţă internă a echipei noastre: „din hârtia\n'
        'asta a ieşit şablonul ăla". N-o vede niciun ecran al dealerului.\n'
        '0 rânduri.',
    ('sales', 'communication_logs', 'sale_id'): None,
    ('sales', 'contracts', 'sale_id'):
        'RĂMÂNE (22 aug 2026). Contractul e HÂRTIE, nu o rubrică a vânzării: are\n'
        'număr propriu, client, maşină, şi patru fişiere pe el (`pdf_url`,\n'
        '`docx_url`, `signed_pdf_path`, `original_pdf_path`). Are şi drumul lui\n'
        'de ştergere, cu paznicul lui (`_documentul_iesit_nu_se_arunca`).\n'
        '🟥 CASCADE ar fi greşit de trei ori: (1) `delete_sale_cascade` nu\n'
        'pomeneşte deloc `contracts`, deci n-ar alinia nimic, ar inventa purtare\n'
        'nouă; (2) hârtiile ar rămâne în depozit fără niciun rând care să le mai\n'
        'ştie; (3) paznicul se aprinde cu `23514`, cod pe care nici ştergerea\n'
        'vânzării nu-l aşteaptă — omul ar fi văzut o eroare despre un document,\n'
        'când el a cerut ştergerea unei vânzări.\n'
        'Vânzarea plecată înseamnă chiar că hârtia nu mai ţine de nicio vânzare —\n'
        'ADEVĂRUL, nu o rubrică pierdută. Simetric cu `sales.contract_id`.\n'
        'Ce trebuie să oprească ştergerea unei vânzări e BLOCAJUL „contract\n'
        'semnat" din `get_sale_delete_blockers`, nu cheia străină. 3 rânduri.',
    ('sales', 'customer_documents', 'deal_id'):
        'RĂMÂNE (22 aug 2026). Hârtia e a CLIENTULUI — aşa se şi cheamă masa.\n'
        '`deal_id` e doar eticheta „ţine de vânzarea asta". Vânzarea se şterge,\n'
        'hârtia rămâne la dosarul omului. Şi masa ţine FIŞIERE (`file_url`,\n'
        '`storage_path`), iar `delete_sale_cascade` n-o pomeneşte deloc (0\n'
        'potriviri în sursă): pusă pe CASCADE, ar fi lăsat fişierul în depozit\n'
        'fără niciun rând care să-l mai ştie. Măsurat şi întors pe 22 aug\n'
        '(migrarea 20260822004926).',
    ('sales_pipeline', 'sales', 'pipeline_deal_id'):
        'HOTĂRÂT 22 aug 2026: lead-ul din care a ieşit o vânzare NU se mai\n'
        'şterge — `get_lead_delete_blockers` + `trg_paznicul_stergerii` pe\n'
        '`sales_pipeline`. Cheia rămâne SET NULL fiindcă drumul care O\n'
        'foloseşte e ştergerea întregii firme, unde vânzarea pleacă oricum\n'
        '(`sales` se şterge înaintea lui `sales_pipeline`). Măsurat: 6 din 21\n'
        'de lead-uri aveau vânzare; înainte, ştergerea lor lăsa vânzarea fără\n'
        'origine, tăcut.',
    ('subscriptions', 'invoices', 'subscription_id'):
        'RĂMÂNE (22 aug 2026). Factura e a PRIMKRON şi are pe ea numele, CUI-ul,\n'
        'adresa, planul şi perioada — se explică singură. Rândul de abonament e\n'
        'doar întrerupătorul „are acces până pe X", nu act contabil.\n'
        '⚠️ Reparaţia a venit cu hotărârea: până pe 22 aug factura SUPRAVIEŢUIA\n'
        'dar nu se mai putea DESCHIDE, fiindcă lista din panou pornea de la\n'
        'abonament. Acum porneşte şi de la facturi (migrarea 20260822001359).',
    ('tasks', 'communication_logs', 'task_id'):
        'RĂMÂNE (22 aug 2026). Convorbirea a avut loc indiferent dacă notiţa\n'
        'care a provocat-o mai există. Jurnalul de comunicare e urma faptei, nu\n'
        'a sarcinii. 0 rânduri.',
}

# Părinţii care sunt OAMENI, nu obiecte de business. Se citesc pe nume fiindcă
# „e o persoană" nu se poate deduce din catalog — dar sunt doi, nu douăzeci.
PARINTI_PERSOANE = ('profiles', 'auth.users')

# Copiii care sunt JURNALE: supravieţuiesc tot, asta le e treaba.
COPII_JURNALE = ('activity_log',)


def chei_care_fac_orfani() -> tuple[list, list]:
    """Cheile `SET NULL` între două lucruri de business.

    Întoarce (scurgeri NOI, cele ştiute şi neholărâte). Cele cu motiv scris nu
    se întorc deloc — sunt în regulă.
    """
    persoane = ', '.join(f"'{p}'" for p in PARINTI_PERSOANE)
    jurnale = ', '.join(f"'{c}'" for c in COPII_JURNALE)
    randuri = sql(f"""
        select
          con.confrelid::regclass::text as parinte,
          con.conrelid::regclass::text  as copil,
          (select string_agg(a.attname, ',' order by k.ord)
             from unnest(con.conkey) with ordinality k(att, ord)
             join pg_attribute a
               on a.attrelid = con.conrelid and a.attnum = k.att) as coloana
        from pg_constraint con
        join pg_class pc     on pc.oid = con.conrelid
        join pg_namespace pn on pn.oid = pc.relnamespace
        where con.contype = 'f'
          and con.confdeltype = 'n'
          and pn.nspname = 'public'
          and con.conrelid <> con.confrelid
          and con.confrelid::regclass::text not in ({persoane})
          and con.conrelid::regclass::text  not in ({jurnale})
        order by 1, 2, 3
    """)
    noi, de_hotarat = [], []
    for r in randuri:
        cheie = (r['parinte'], r['copil'], r['coloana'])
        if cheie not in SET_NULL_STIUTE:
            noi.append(cheie)
        elif SET_NULL_STIUTE[cheie] is None:
            de_hotarat.append(cheie)
    return noi, de_hotarat


def main() -> int:
    rand_copii = copiii(FERESTRE)
    rand_surse = sursele(FERESTRE.values())
    src = {r['proname']: r['src'] for r in rand_surse}

    lipsa = []
    for r in FERESTRE:
        if FERESTRE[r] not in src:
            lipsa.append((r, FERESTRE[r], '—', 'funcţia nu există în bază'))

    gauri = []
    numarate = 0
    for r in rand_copii:
        parinte, copil, regula = r['parinte'], r['copil'], r['regula']
        if copil == parinte:
            continue  # legătură spre ea însăşi (ex. parent_id)
        if (parinte, copil) in IERTATE:
            continue
        fn = FERESTRE.get(parinte)
        if fn not in src:
            continue
        numarate += 1
        if copil not in src[fn]:
            gauri.append((parinte, fn, copil, REGULI[regula]))

    # A doua completitudine: cine OPREŞTE ştergerea trebuie să apară în listă.
    surse_blocaje = {r['proname']: r['src'] for r in sursele(LISTE_DE_BLOCAJE.values())}
    gauri_blocaje = []
    for r in copiii(LISTE_DE_BLOCAJE, reguli=('r', 'a')):
        parinte, copil, regula = r['parinte'], r['copil'], r['regula']
        if copil == parinte:
            continue
        if (parinte, copil) in IERTATE_LA_BLOCAJE:
            continue
        fn = LISTE_DE_BLOCAJE.get(parinte)
        if fn not in surse_blocaje:
            continue
        # 🟥 Numele MESEI nu e de-ajuns. `get_customer_delete_blockers` pomeneşte
        # `cars` de patru ori — dar numai ca `LEFT JOIN` decorativ, ca să scoată
        # marca şi modelul lângă vânzare. Blocajul adevărat, `cars.sold_to`
        # („maşina asta e a lui"), nu era numărat nicăieri, iar paza tăcea de
        # luni de zile fiindcă vedea cuvântul „cars" şi se liniştea.
        #
        # Comparaţie: cauţi în raport cuvântul „frână" şi te opreşti mulţumit —
        # dar scria „lumina de frână", nu „frâna".
        #
        # Numele COLOANEI e semnul care nu se poate confunda: o funcţie care
        # chiar numără blocajul trebuie să scrie coloana pe care se leagă.
        # Măsurat 22 aug 2026 pe toate cele 9 perechi: prinde exact defectul
        # real, cu ZERO alarme false.
        coloane = (r.get('coloana') or '').split(',')
        pomenita = copil in surse_blocaje[fn]
        numarata = any(c and c in surse_blocaje[fn] for c in coloane)
        if not pomenita or not numarata:
            gauri_blocaje.append((parinte, fn, f"{copil}.{r.get('coloana')}",
                                  REGULI[regula]))

    rupte = chemate()
    fara_paznic = paznicii()
    cosuri = cosuri_neincuiate()
    orfane = fisiere_neculese()
    incuiate = galeti_incuiate_pe_dinafara()
    ratacite = fisiere_in_afara_firmei()
    orfani_noi, orfani_stiuti = chei_care_fac_orfani()

    print(f'Copii verificaţi: {numarate} · ferestre: {len(FERESTRE)} · '
          f'drumuri chemate: {len(DRUMURI)} · '
          f'paznici: {len(LISTE_DE_BLOCAJE) + len(REGULI_DE_STARE)} · '
          f'drumuri de ştergere cu fişiere: {len(FUNCTII_DE_STERGERE)} · '
          f'chei SET NULL ştiute: {len(SET_NULL_STIUTE)}')
    print()

    for parinte, fn, _, motiv in lipsa:
        print(f'🟥 {parinte}: {motiv} ({fn})')

    if rupte:
        print(f'🟥 {cate(len(rupte), "funcţie PICĂ", "funcţii PICĂ")} la chemare (drum rupt, nu listă incompletă):')
        print()
        for fn, eroare in rupte:
            print(f'   {fn}()')
            print(f'      → {eroare}')
        print()

    if fara_paznic:
        print(f'🟥 {cate(len(fara_paznic), "masă în care blocajele NU se impun", "mese în care blocajele NU se impun")} în bază:')
        print()
        for masa, fn, gasit in fara_paznic:
            print(f'   {masa}: niciun BEFORE DELETE care să cheme {fn}()')
            print(f'      găsit în schimb: {gasit}')
        print('   Un `.from(masa).delete()` din browser ocoleşte toate blocajele.')
        print()

    if cosuri:
        print(f'🟥 {cate(len(cosuri), "masă cu coş redeschis", "mese cu coş redeschis")}:')
        print()
        for c in cosuri:
            if not c['incuiat']:
                print(f'   {c["masa"]}: rubrica `deleted_at` FĂRĂ lacăt '
                      f'(lipseşte trg_cosul_e_incuiat)')
            if c['in_cos']:
                print(f'   {c["masa"]}: {c["in_cos"]} rânduri ASCUNSE în coş — '
                      f'invizibile în aplicaţie, imposibil de scos')
        print('   Owner, 17 aug 2026: ştergerea merge până în bază. '
              'Nu există drum de recuperare, deci un rând ascuns e un rând pierdut.')
        print()

    if gauri_blocaje:
        print(f'🟥 {cate(len(gauri_blocaje), "masă OPREŞTE", "mese OPRESC")} ştergerea fără să apară în listă:')
        print()
        for _parinte, fn, copil, regula in gauri_blocaje:
            print(f'   {copil}  ({regula}) → lipseşte din {fn}()')
        print('   Omul apasă butonul şi primeşte o eroare brută de cheie străină.')
        print()

    if orfane:
        # Verbul se acordă şi el, nu doar substantivul: „1 coloană care rămân"
        # sună a raport scris de-o maşină, exact ce nu vrei la 3 dimineaţa.
        ramane = 'rămâne' if len(orfane) == 1 else 'rămân'
        print(f'🟥 {cate(len(orfane), "coloană de fişier", "coloane de fişier")} '
              f'care {ramane} în depozit după ce rândul pleacă:')
        print()
        latime = max(len(o[3]) for o in orfane)
        for _radacina, fn, drum, coloana in orfane:
            print(f'   {coloana:<{latime}}  pe {drum}')
            print(f'   {"":<{latime}}  → {fn}() nu o pomeneşte')
        print('   Baza NU poate şterge din depozit. Dacă funcţia nu adună calea')
        print('   înainte, fişierul rămâne pe disc pe veci — vezi `caile_de_scos`.')
        print()

    if incuiate:
        print(f'🟥 {cate(len(incuiate), "găleată în care se pune", "găleţi în care se pune")} '
              f'şi din care nu se poate scoate:')
        print()
        for galeata, fisiere in incuiate:
            print(f'   {galeata}: nicio regulă de ştergere '
                  f'({cate(fisiere, "fişier", "fişiere")} înăuntru)')
        print('   Depozitul răspunde „ok" şi nu şterge nimic — un coş cu fund fals.')
        print('   Se adaugă o politică de ştergere, sau o linie în')
        print('   GALETI_DOAR_DE_PE_SERVER cu motivul.')
        print()

    if ratacite:
        print(f'🟥 {cate(len(ratacite), "fişier aşezat", "fişiere aşezate")} '
              f'în afara raftului firmei:')
        print()
        for galeata, cale, de_ce in ratacite:
            print(f'   {galeata}/{cale}')
            print(f'      → {de_ce}')
        print('   Mătura firmei adună doar ce începe cu numărul firmei. Ce e')
        print('   aşezat altfel supravieţuieşte ştergerii — pe veci, şi fără')
        print('   ca cineva să afle. Se mută pe raftul firmei, sau se scrie o')
        print('   linie în FISIERE_RATACITE_STIUTE, cu măsurătoarea.')
        print()

    if orfani_stiuti:
        print(f'⏳ {cate(len(orfani_stiuti), "cheie care face ORFANI", "chei care fac ORFANI")}, '
              f'măsurate şi neholărâte:')
        print()
        latime = max(len(f'{o[1]}.{o[2]}') for o in orfani_stiuti)
        for parinte, copil, coloana in orfani_stiuti:
            print(f'   {copil + "." + coloana:<{latime}}  ştergi din {parinte} '
                  f'→ rândul rămâne cu rubrica goală')
        print('   Fiecare devine ori BLOCAJ (cineva din afară ţine o copie), ori')
        print('   PLECARE (moare cu părintele). Hotărăşte ownerul — spec')
        print('   `docs/superpowers/specs/2026-08-17-ce-blocheaza-stergerea-design.md`.')
        print()

    if (not gauri and not lipsa and not rupte and not gauri_blocaje
            and not fara_paznic and not cosuri and not orfane and not incuiate
            and not ratacite and not orfani_noi):
        print('✅ Fiecare masă-copil e pomenită, toate funcţiile merg, '
              'blocajele se impun în bază, coşul e încuiat peste tot, '
              'fişierele pleacă odată cu rândurile şi niciunul nu e aşezat '
              'în afara raftului firmei.')
        if orfani_stiuti:
            # Bifa verde de mai sus e despre CE ŞTIE paznicul azi. Cele de mai
            # sus, neholărâte, rămân o datorie — se spune, nu se ascunde sub bifă.
            print(f'   ⏳ Mai puţin cele {cate(len(orfani_stiuti), "cheie", "chei")} '
                  f'de mai sus, care aşteaptă hotărârea ownerului.')
        return 0

    if orfani_noi:
        print(f'🟥 {cate(len(orfani_noi), "cheie NOUĂ care face orfani", "chei NOI care fac orfani")}:')
        print()
        for parinte, copil, coloana in orfani_noi:
            print(f'   {copil}.{coloana}  →  {parinte}   (ON DELETE SET NULL)')
        print('   Ştergi părintele şi copilul rămâne pe ecran, arătând spre gol.')
        print('   Se pune CASCADE (pleacă cu el) sau RESTRICT (îl opreşte), sau o')
        print('   linie în SET_NULL_STIUTE cu motivul scris.')
        print()

    if gauri:
        print(f'🟥 {cate(len(gauri), "masă-copil despre care omul NU află", "mese-copil despre care omul NU află")} nimic:')
        print()
        latime = max(len(g[2]) for g in gauri)
        for parinte, fn, copil, regula in gauri:
            urmarea = ('rândurile MOR odată cu părintele' if regula == 'CASCADE'
                       else 'rândurile rămân, dar rup legătura')
            print(f'   {copil:<{latime}}  {regula:<9} {urmarea}')
            print(f'   {"":<{latime}}  → lipseşte din {fn}()')
        print()
        print('Se adaugă un contor în funcţia de impact, sau o linie în IERTATE cu motivul.')

    return 1


if __name__ == '__main__':
    sys.exit(main())
