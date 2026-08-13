"""Registrul de păstrare acoperă toată baza?

    python3 scripts/verifica-registrul-pastrarii.py           # doar verifică
    python3 scripts/verifica-registrul-pastrarii.py --scrie   # + rescrie docul

Cod 0 = fiecare masă din bază are o linie în registru. Cod 1 = nu.

## De ce există

`public.registrul_pastrarii` spune, pentru fiecare masă, cât o ţinem şi de ce.
O masă nouă adăugată printr-o migrare NU intră singură acolo — iar o regulă de
păstrare care „uită" o masă e tăcută: nimeni nu observă că datele stau la
nesfârşit până când întreabă cineva din afară.

Aşa că santinela din bază (`registrul_pastrarii_e_complet()`) compară registrul
cu catalogul Postgres. Fişierul ăsta o cheamă din linia de comandă şi, la cerere,
rescrie `docs/PASTRAREA-DATELOR.md` DIN bază — ca hârtia să nu poată minţi faţă
de cod.

Comparaţie: e ca inventarul din magazie. Nu-l ţii minte, îl numeri; iar lista de
pe uşă se scrie din numărătoare, nu invers.
"""

import json
import pathlib
import subprocess
import sys
import urllib.error
import urllib.request

PROIECT = pathlib.Path(__file__).resolve().parent.parent
REF = 'rlimecnytanppzmgbtlp'
DOC = PROIECT / 'docs' / 'PASTRAREA-DATELOR.md'

CLASE = {
    'dealer': ('Munca dealerului', 'Fără ceas propriu. Cât plăteşte, rămâne.'),
    'urma': ('Urme despre folosire', 'Au ceas propriu, care merge şi cât timp firma plăteşte.'),
    'platforma': ('Ale PRIMKRON', 'Nu pier odată cu firma.'),
    'efemer': ('Se sting singure', 'Pe expirare sau pe eveniment, nu pe vârstă.'),
}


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


def luni(n):
    if n is None:
        return '—'
    if n == 1:
        return '1 lună'
    if n < 20:
        return f'{n} luni'
    return f'{n} de luni'


def scrie_docul(randuri, atinse_de_90):
    pe_clase = {}
    for r in randuri:
        pe_clase.setdefault(r['clasa'], []).append(r)

    out = ['# Cât ţinem datele',
           '',
           '> Fişierul ăsta se GENEREAZĂ din bază:',
           '> `python3 scripts/verifica-registrul-pastrarii.py --scrie`.',
           '> Nu-l edita de mână — adevărul stă în `public.registrul_pastrarii`.',
           '',
           '## Cele două ceasuri',
           '',
           'Merg în paralel şi nu ştiu unul de altul. Care se aprinde primul, ăla taie.',
           '',
           '1. **Ceasul firmei — 90 de zile.** Dacă un dealer stă 90 de zile la rând fără',
           '   abonament activ, i se şterge tot ce e al lui: date şi fişiere. Între ziua 14',
           '   şi ziua 90 îşi poate descărca arhiva completă de pe `primkron.ro/cont`.',
           f'   Atinge **{atinse_de_90} din {len(set(r["masa"] for r in randuri))}** de mese.',
           '2. **Ceasul mesei.** Câteva mese se scurtează singure, indiferent de abonament —',
           '   jurnalele despre folosire. Merg şi cât timp firma plăteşte.',
           '',
           '## Ce cere legea',
           '',
           '**Legea contabilităţii 82/1991 art. 25** (verificat la sursă, forma în vigoare):',
           'registrele şi documentele justificative, inclusiv statele de salarii, se ţin',
           '**5 ani socotiţi de la 1 iulie a anului URMĂTOR** celui în care s-a încheiat',
           'exerciţiul. O factură din 2026 se ţine până pe 1 iulie 2032.',
           '',
           'Obligaţia e a DEALERULUI (el e operatorul datelor clienţilor lui; noi suntem',
           'împuternicitul). De aceea nu punem ceas pe munca lui — dacă i-am şterge',
           'facturile, l-am pune noi în ilegalitate. Arhiva de la ziua 14 e felul în care',
           'pleacă cu tot şi ţine el.',
           '',
           '**GDPR art. 5(1)(e)**, limitarea stocării: jurnalele NOASTRE despre folosirea',
           'aplicaţiei (adrese IP, ce a apăsat cine) sunt ale noastre şi trebuie să aibă termen.',
           '']

    for clasa in ('dealer', 'urma', 'platforma', 'efemer'):
        if clasa not in pe_clase:
            continue
        titlu, explicatie = CLASE[clasa]
        lot = sorted(pe_clase[clasa], key=lambda r: (r['masa'], r['regula']))
        out += [f'## {titlu} — {len(lot)} reguli', '', explicatie, '',
                '| masă | termen | ce ţine |', '|---|---|---|']
        for r in lot:
            nume = r['masa'] if r['regula'] == 'implicita' else f"{r['masa']} · {r['regula']}"
            ce = r['ce_tine'].replace('|', '\\|').replace('\n', ' ')
            if len(ce) > 180:
                ce = ce[:177] + '…'
            semn = ' 🔸' if r['nesigur'] else ''
            out.append(f"| `{nume}`{semn} | {luni(r['termen_luni'])} | {ce} |")
        out.append('')

    nesigure = [r for r in randuri if r['nesigur']]
    if nesigure:
        out += ['## 🔸 Alese la limită', '',
                'Toate au fost trase spre partea sigură (fără ceas). Merită revăzute de un om:',
                '']
        for r in sorted(nesigure, key=lambda r: r['masa']):
            out.append(f"- **`{r['masa']}`** — {r['de_ce']}")
        out.append('')

    out += ['## De ce nu poate deraia', '',
            '- Regulile stau în `public.registrul_pastrarii`, nu împrăştiate prin cron şi cod.',
            '- Constrângerea `munca_dealerului_nu_primeste_ceas` **interzice în bază** un termen',
            '  pe clasa `dealer`. Nu e o convenţie, e un refuz.',
            '- Mătura `curata_dupa_registru()` mai verifică o dată în mers şi sare peste orice',
            '  rând care ar avea şi clasa `dealer`, şi termen.',
            '- Fără argument, mătura doar NUMĂRĂ. Ca să şteargă, trebuie cerut: `(false)`.',
            '- Santinela `registrul_pastrarii_e_complet()` se plânge când apare o masă nouă',
            '  neclasificată. Se rulează cu `python3 scripts/verifica-registrul-pastrarii.py`.',
            '']
    DOC.parent.mkdir(parents=True, exist_ok=True)
    DOC.write_text('\n'.join(out), encoding='utf-8')


def main() -> int:
    probleme = sql('select * from public.registrul_pastrarii_e_complet()')
    randuri = sql('select masa, regula, clasa, termen_luni, coloana_data, conditie, '
                  'ce_tine, de_ce, nesigur from public.registrul_pastrarii order by masa, regula')
    atinse = sql("with t as (select c.relname::text as masa from pg_class c "
                 "join pg_namespace n on n.oid=c.relnamespace "
                 "where n.nspname='public' and c.relkind='r') "
                 "select count(*) as n from t where public._unde_e_firma(masa) is not null")

    mese = len({r['masa'] for r in randuri})
    cu_ceas = [r for r in randuri if r['termen_luni']]
    print(f'{mese} de mese · {len(randuri)} reguli · {len(cu_ceas)} cu ceas propriu')
    print(f'{atinse[0]["n"]} de mese pier odată cu firma (ceasul de 90 de zile)')

    if '--scrie' in sys.argv:
        scrie_docul(randuri, atinse[0]['n'])
        print(f'scris {DOC.relative_to(PROIECT)}')

    if probleme:
        print()
        print('🟥 Registrul nu acoperă toată baza:')
        for p in probleme:
            print(f'   · {p["masa"]}: {p["ce_e_in_neregula"]}')
        return 1

    print()
    print('✅ Fiecare masă din bază are o linie în registru.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
