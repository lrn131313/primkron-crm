"""Vorbește baza cu dealerul pe românește, sau pe turcește?

    python3 scripts/verifica-literele-romanesti.py

Nu scrie nimic — doar se uită și raportează. Cod de ieșire 0 = curat.

## De ce există

Sunt două litere care arată aproape la fel și nu sunt aceeași:

    ș  U+0219  virgulă dedesubt  ← româna corectă
    ş  U+015F  SEDILĂ            ← turcă, moștenită din Windows-urile vechi
    ț  U+021B  virgulă dedesubt  ← româna corectă
    ţ  U+0163  SEDILĂ            ← turcă

Comparație: două chei identice la vedere, dar numai una intră în broască.

**Măsurat pe 22 aug 2026**, prima rulare: 18 funcții din bază scriau mesaje cu
sedile. Unele amestecau ambele scrieri în ACEEAȘI propoziție — de pildă mesajul
arătat când cineva încearcă să schimbe cursul unei facturi deja emise:

    „Cursul facturii % este îngheţat la emitere (% lei/€) și nu se mai schimbă."
      sedilă ─────────────────▲                             ▲───── virgulă

## De ce contează

Propozițiile astea le citește dealerul când e oprit din ceva, iar unele se
copiază mai departe în adrese oficiale (răspunsul la o cerere GDPR, de pildă).

Și mai e o capcană măsurată aici pe 8 august: județul „Braşov" (sedilă) venit
din registrul comerțului nu se potrivea cu „Brașov" (virgulă) din lista noastră,
iar căsuța de județ apărea GOALĂ deși datele fuseseră aduse. Orice text care e
și CHEIE — o stare, o etichetă, un nume de județ — se rupe tăcut dacă cele două
scrieri se amestecă.

## Ce se uită — și de ce doar la asta

Se uită unde citește OMUL:

  1. **Funcțiile din bază** — doar șirurile, nu comentariile.
  2. **Codul din `src/`** care nu e probă — texte, mesaje, șabloane.

Comentariile și titlurile de probe sunt **numărate, nu reclamate**: le citim
doar noi. Măsurat pe 22 aug 2026: 395 de titluri de probe cu sedile. O pază
care se face roșie pentru ele ar fi roșie pentru totdeauna, iar o pază mereu
roșie e o pază pe care nimeni n-o mai citește.

**Migrările vechi nu se ating.** Sunt istorie; ce contează e ce e ÎN bază acum,
iar asta o măsoară punctul 1. O migrare nouă care ar aduce sedile înapoi se
prinde la prima rulare de după aplicare.

## Ce NU acoperă

Nu se uită în DATELE deja scrise în mese (nume de clienți, adrese, note). Alea
vin de la om sau de la registru și se curăță la INTRARE, nu aici — vezi
`scriereRomaneascaModerna()` din site și `potriveresteJudet()` din CRM.

Nu se uită nici în `src/lib/efactura/judete.ts` și `src/lib/romanianCounties.ts`:
acolo sedila e SUBIECTUL (una scoate diacriticele pentru ANAF, cealaltă
potrivește ambele scrieri). Fără scutire, paza s-ar plânge de chiar codul care
rezolvă problema.
"""

import json
import pathlib
import re
import subprocess
import sys

RADACINA = pathlib.Path(__file__).resolve().parent.parent
REF = 'rlimecnytanppzmgbtlp'

SEDILE = 'şŞţŢ'
TIPAR_SEDILA = re.compile('[' + SEDILE + ']')


def env() -> dict:
    d = {}
    for linie in (RADACINA / '.env.local').read_text(encoding='utf-8').splitlines():
        if '=' in linie and not linie.strip().startswith('#'):
            k, _, v = linie.partition('=')
            d[k.strip()] = v.strip().strip('"').strip("'")
    return d


def din_baza(interogare: str):
    """Merge prin API-ul de management; `curl` fiindca Cloudflare refuza urllib.

    O eroare de retea n-are voie sa raporteze fals "totul e curat".
    """
    jeton = env()['SUPABASE_ACCESS_TOKEN']
    r = subprocess.run(
        ['curl', '-s', '-X', 'POST',
         'https://api.supabase.com/v1/projects/' + REF + '/database/query',
         '-H', 'Authorization: Bearer ' + jeton,
         '-H', 'Content-Type: application/json',
         '--data-binary', '@-'],
        input=json.dumps({'query': interogare}), text=True, capture_output=True,
    )
    if r.returncode != 0:
        raise SystemExit('curl a picat: ' + r.stderr[:300])
    try:
        raspuns = json.loads(r.stdout)
    except json.JSONDecodeError:
        raise SystemExit('raspuns neasteptat: ' + r.stdout[:300])
    if isinstance(raspuns, dict) and 'message' in raspuns:
        raise SystemExit('baza a refuzat intrebarea: ' + str(raspuns)[:300])
    return raspuns


def fara_comentarii_sql(sursa: str) -> str:
    """Scoate `--` și `/* */`.

    Paza n-are voie să se sperie de DESCRIEREA hoțului: comentariul care explică
    problema conține chiar literele pe care le caută.
    """
    sursa = re.sub(r'/\*.*?\*/', '', sursa, flags=re.S)
    return '\n'.join(re.sub(r'--.*$', '', linie) for linie in sursa.splitlines())


def siruri_sql(cod: str) -> list[str]:
    """Doar ce e între apostrofuri — adică ce poate ajunge la om."""
    return re.findall(r"'([^']*)'", cod)


def din_functiile_bazei() -> list[tuple[str, str]]:
    randuri = din_baza("""
        select p.proname as nume, pg_get_functiondef(p.oid) as sursa
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.prokind = 'f'
    """)
    if not randuri:
        raise SystemExit('Baza n-a întors nicio funcție — proba n-a măsurat nimic.')
    gasite = []
    for r in randuri:
        for s in siruri_sql(fara_comentarii_sql(r['sursa'])):
            if TIPAR_SEDILA.search(s):
                gasite.append((f"bază · {r['nume']}()", s.strip()))
    return gasite


def e_proba(cale: str) -> bool:
    return ('__tests__' in cale or '/test/' in cale
            or cale.endswith(('.test.ts', '.test.tsx')))


# Fișiere cărora sedila le e SUBIECT, nu greșeală: lista de județe cu ambele
# scrieri și scoaterea diacriticelor pentru ANAF. Fără scutire, paza s-ar
# plânge de exact codul care rezolvă problema.
SCUTITE = {
    'src/lib/romanianCounties.ts',
    'src/lib/efactura/judete.ts',
}


def din_interfata() -> tuple[list[tuple[str, str]], int]:
    """Ce citește DEALERUL, și separat ce citim doar noi (titluri de probe)."""
    gasite: list[tuple[str, str]] = []
    in_probe = 0
    for f in sorted((RADACINA / 'src').rglob('*.ts*')):
        cale = f.relative_to(RADACINA).as_posix()
        if cale in SCUTITE:
            continue
        text = f.read_text(encoding='utf8')
        fara = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
        fara = '\n'.join(re.sub(r'//.*$', '', linie) for linie in fara.splitlines())
        for linie in fara.splitlines():
            if not TIPAR_SEDILA.search(linie):
                continue
            if e_proba(cale):
                in_probe += 1
            else:
                gasite.append((f'ecran · {cale}', linie.strip()[:110]))
    return gasite, in_probe


def main() -> int:
    din_ecran, in_probe = din_interfata()
    grupe = [
        ('mesajele din bază', din_functiile_bazei()),
        ('textele pe care le vede dealerul', din_ecran),
    ]

    total = 0
    for titlu, gasite in grupe:
        if not gasite:
            print(f'✅ {titlu}: curat')
            continue
        total += len(gasite)
        print(f'🟥 {titlu}: {len(gasite)} locuri cu literă turcească')
        for unde, ce in gasite[:20]:
            print(f'   {unde}\n      {ce}')
        if len(gasite) > 20:
            print(f'   … și încă {len(gasite) - 20}')

    print()
    print(f'Titluri de probe cu sedile: {in_probe} — le citim doar noi, nu opresc nimic.')
    if total:
        print(f'🟥 {total} locuri scriu „ş"/„ţ" cu SEDILĂ în loc de „ș"/„ț" cu virgulă.')
        print('   Sunt litere diferite pentru calculator, deși arată la fel.')
        return 1
    print('✅ Peste tot unde citește omul se scrie cu literele românești.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
