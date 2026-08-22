"""Ecranele de activitate știu să deseneze ce scrie baza în jurnal?

    python3 scripts/verifica-cuvintele-jurnalului.py

Nu scrie nimic — doar se uită și raportează. Cod de ieșire 0 = curat.

## De ce există

Jurnalul (`activity_log`) are o rubrică `entity_type`: „despre ce fel de lucru e
rândul ăsta". E TEXT LIBER, nu o listă închisă — deci nimic din bază nu oprește
pe cineva să scrie un cuvânt nou, și nimic nu-l anunță pe cel care desenează.

**Măsurat pe 22 aug 2026**: `useContractMutations` scria acordurile de test drive
sub `'test_drives'` (plural). Fișa documentului filtrează `'contracts'`, fișa
programării filtrează `'test_drive'` (singular). Cuvântul plural nu-l citea
NIMENI — 65 de rânduri, invizibile pe orice ecran. Fișa acordului scria „Nicio
activitate înregistrată" deși rândul exista.

Comparație: pui eticheta pe dosar într-un alfabet pe care niciun sertar nu-l
are. Dosarul e acolo, dar nu-l găsește nimeni.

## Ce se uită

Două întrebări, în ambele sensuri:

  1. **Ce scrie baza și nu știe nimeni să deseneze** → rândul iese „Altele",
     fără iconiță și fără link. Se raportează DOAR dacă rândurile pot chiar
     ajunge pe ecranul acela (au `customer_id`, respectiv `car_id`) — altfel ar
     fi o alarmă pentru ceva ce nu vede nimeni.
  2. **Ce e configurat pe ecran și baza nu scrie niciodată** → configurare
     moartă. Nu strică azi, dar e capcana clasică: cuvântul `'test_drives'`
     avea link către `/test-drive/<id>`, iar id-ul era de CONTRACT.

## Ce NU acoperă

Nu spune dacă eticheta desenată e cea POTRIVITĂ, doar că există una. Și nu se
uită la `action_type`, care spune ce s-a întâmplat — doar la `entity_type`, care
spune despre ce.
"""

import json
import pathlib
import re
import subprocess
import sys

RADACINA = pathlib.Path(__file__).resolve().parent.parent
REF = 'rlimecnytanppzmgbtlp'

# Ecranele care desenează jurnalul, și rubrica pe care filtrează rândurile.
# `None` = ecranul primește rândurile deja alese de altcineva (o singură
# entitate), deci nu poate primi orice.
ECRANE = [
    ('src/components/customers/ActivityTab.tsx', 'customer_id'),
    ('src/components/cars/detail/CarActivityTab.tsx', 'car_id'),
    ('src/components/detail-pages/ActivityFeed.tsx', None),
]


def env() -> dict:
    d = {}
    for linie in (RADACINA / '.env.local').read_text(encoding='utf-8').splitlines():
        if '=' in linie and not linie.strip().startswith('#'):
            k, _, v = linie.partition('=')
            d[k.strip()] = v.strip().strip('"').strip("'")
    return d


def din_baza(interogare: str):
    """O eroare de rețea n-are voie să raporteze fals „totul e curat"."""
    r = subprocess.run(
        ['curl', '-s', '-X', 'POST',
         f'https://api.supabase.com/v1/projects/{REF}/database/query',
         '-H', 'Authorization: Bearer ' + env()['SUPABASE_ACCESS_TOKEN'],
         '-H', 'Content-Type: application/json',
         '--data-binary', '@-'],
        input=json.dumps({'query': interogare}), text=True, capture_output=True,
    )
    if r.returncode != 0:
        raise SystemExit('curl a picat: ' + r.stderr[:300])
    try:
        raspuns = json.loads(r.stdout)
    except json.JSONDecodeError:
        raise SystemExit('răspuns neașteptat: ' + r.stdout[:300])
    if isinstance(raspuns, dict) and 'message' in raspuns:
        raise SystemExit('baza a refuzat întrebarea: ' + str(raspuns)[:300])
    return raspuns


def chei_desenate(cale: str) -> set[str]:
    """Ce `entity_type` știe ecranul ăsta să deseneze (harta ENTITY_CONFIG)."""
    brut = (RADACINA / cale).read_text(encoding='utf8')
    # 🟥 Comentariile DESCRIU cuvintele greșite; paza n-are voie să se sperie de
    # descrierea hoțului.
    cod = re.sub(r'/\*[\s\S]*?\*/', '', brut)
    cod = '\n'.join(re.sub(r'//.*$', '', linie) for linie in cod.splitlines())
    m = re.search(r'ENTITY_CONFIG[^=]*=\s*\{([\s\S]*?)\n\};', cod)
    if not m:
        raise SystemExit(f'{cale}: n-am găsit harta ENTITY_CONFIG — proba n-a măsurat nimic.')
    return {
        (q.group(1) or q.group(2))
        for q in re.finditer(r"^\s{2}(?:'([^']+)'|([A-Za-z_]+)):\s*\{", m.group(1), re.M)
    }


def main() -> int:
    randuri = din_baza(
        'select entity_type,'
        ' count(*) as total,'
        ' count(*) filter (where customer_id is not null) as cu_client,'
        ' count(*) filter (where car_id is not null) as cu_masina'
        ' from public.activity_log group by entity_type'
    )
    if not randuri:
        raise SystemExit('Jurnalul e gol — proba n-a măsurat nimic.')
    in_baza = {r['entity_type']: r for r in randuri if r['entity_type']}

    probleme = 0
    for cale, rubrica in ECRANE:
        chei = chei_desenate(cale)
        nume = cale.split('/')[-1]

        moarte = sorted(c for c in chei if c not in in_baza)
        nedesenate = sorted(
            (v, r) for v, r in in_baza.items()
            if v not in chei and rubrica and int(r['cu_client' if rubrica == 'customer_id' else 'cu_masina']) > 0
        )

        if not moarte and not nedesenate:
            print(f'✅ {nume}: fiecare cuvânt scris are un desen, şi invers')
            continue

        for v, r in nedesenate:
            probleme += 1
            cate = r['cu_client' if rubrica == 'customer_id' else 'cu_masina']
            print(f'🟥 {nume}: baza scrie „{v}" ({cate} rânduri pe ecranul ăsta), '
                  f'dar ecranul nu ştie să-l deseneze — iese „Altele", fără link')
        for v in moarte:
            probleme += 1
            print(f'🟥 {nume}: „{v}" e configurat, dar baza nu scrie asta NICIODATĂ '
                  f'— configurare moartă (şi eventual un link greşit)')

    print()
    print(f'Cuvinte diferite în jurnal: {len(in_baza)}')
    if probleme:
        print(f'🟥 {probleme} nepotriviri între ce scrie baza şi ce desenează ecranele.')
        return 1
    print('✅ Baza şi ecranele vorbesc aceeaşi limbă.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
