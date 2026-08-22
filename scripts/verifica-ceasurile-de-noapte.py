"""A bătut fiecare ceas de noapte, şi a bătut cu bine?

    python3 scripts/verifica-ceasurile-de-noapte.py

Nu scrie nimic — doar se uită şi raportează. Cod de ieşire 0 = curat.

## De ce există

Un ceas oprit şi un ceas care lucrează fără să spună nimic arată LA FEL de pe
margine. Treaba de noapte rulează la 00:05, nimeni nu se uită, iar dacă pică nu
se aprinde niciun bec.

**Măsurat pe 22 aug 2026, prima rulare:** `stornarea-facturilor-neplatite` —
treaba care storneaza facturile de abonament rămase neachitate — picase la
FIECARE rulare de când exista:

    ERROR: stornarea_facturilor_neplatite: doar service_role (ceasul de noapte).

Propria ei poartă refuza exact ceasul pentru care fusese scrisă. Poarta întreabă
`auth.role()`, care citeşte rolul din jetonul cererii; `pg_cron` n-are jeton —
rulează direct în bază. Comparaţie: paznicul cere legitimaţia, iar şeful vine pe
uşa din spate, unde nu se dau legitimaţii. E trimis acasă în fiecare noapte.

Şi nu era primul ceas mut: `notify_overdue_tasks` şi `check_itp_rca_expiring`
nu erau legate de niciun orar — le-a găsit tot o numărătoare, nu o alarmă.

## Ce citeşte

`ceasurile_de_noapte()` din bază: pentru fiecare treabă din `cron.job`, când a
rulat ultima oară, cum s-a terminat, câte eşecuri are în urmă şi de cât timp
tace. Răgazul îngăduit se ia din ORARUL trebii, nu scris de mână: una din oră în
oră are alt prag decât una zilnică.

## Ce NU acoperă

Nu ştie dacă treaba a făcut ce trebuia, doar că n-a crăpat. Un ceas care rulează
cu succes şi nu găseşte nimic de făcut arată identic cu unul care ar fi trebuit
să găsească ceva.
"""

import json
import pathlib
import sys
import urllib.error
import urllib.request

RADACINA = pathlib.Path(__file__).resolve().parent.parent

env = {}
for linie in (RADACINA / '.env.local').read_text().splitlines():
    if '=' in linie and not linie.strip().startswith('#'):
        cheie, _, valoare = linie.partition('=')
        env[cheie.strip()] = valoare.strip().strip('"').strip("'")

URL = env['VITE_SUPABASE_URL'].rstrip('/')
SRV = env['SUPABASE_SERVICE_ROLE_KEY']

SEMNE = {
    'bate': '✅',
    'oprita din orar': '⏸️ ',
    'tace de prea mult': '⚠️ ',
    'ultima rulare A PICAT': '🟥',
    "n-a rulat NICIODATA": '🟥',
}
RELE = {'ultima rulare A PICAT', "n-a rulat NICIODATA"}


def din_baza(rpc: str):
    """O eroare de reţea n-are voie să raporteze fals „totul e curat"."""
    cerere = urllib.request.Request(
        f'{URL}/rest/v1/rpc/{rpc}',
        data=b'{}',
        headers={'apikey': SRV, 'Authorization': f'Bearer {SRV}',
                 'Content-Type': 'application/json'})
    ultima = None
    for _ in range(3):
        try:
            return json.load(urllib.request.urlopen(cerere, timeout=30))
        except (urllib.error.URLError, TimeoutError) as e:
            ultima = e
    raise SystemExit(f'Baza nu răspunde: {ultima}')


def main() -> int:
    ceasuri = din_baza('ceasurile_de_noapte')
    if not ceasuri:
        raise SystemExit('Baza n-a întors nicio treabă de noapte — proba n-a măsurat nimic.')

    for c in ceasuri:
        semn = SEMNE.get(c['verdict'], '  ')
        tacere = f"{c['tacere_ore']}h" if c['tacere_ore'] is not None else 'niciodată'
        coada = c['verdict']
        if c['esecuri']:
            coada += f" · {c['esecuri']} eşecuri în urmă"
        print(f"{semn} {c['treaba']:36} {c['orar']:12} ultima acum {tacere:>10}  {coada}")

    rele = [c for c in ceasuri if c['verdict'] in RELE]
    mute = [c for c in ceasuri if c['verdict'] == 'tace de prea mult']

    print()
    print(f'Trebi de noapte: {len(ceasuri)}')
    if rele:
        print(f'🟥 {len(rele)} nu lucrează. Vezi eroarea:')
        print('   select return_message from cron.job_run_details')
        print("    where status <> 'succeeded' order by start_time desc limit 5;")
        return 1
    if mute:
        print(f'⚠️  {len(mute)} n-au mai bătut de mai mult decât le e orarul.')
        return 2
    print('✅ Toate ceasurile bat, şi ultima bătaie a fost cu bine.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
