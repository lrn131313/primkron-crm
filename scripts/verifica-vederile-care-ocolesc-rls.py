"""Vede vreo vedere rânduri ale altor dealeri?

    python3 scripts/verifica-vederile-care-ocolesc-rls.py

Nu scrie nimic — doar se uită şi raportează. Cod de ieşire 0 = curat.

## De ce există

**Pe 7 august 2026** oricine era logat afla, printr-o singură vedere, despre
TOŢI dealerii din platformă: conectat la ANAF sau nu, are `client_id` /
`client_secret`, când îi expiră jetonul, ce eroare a dat ultima verificare.
Măsurat atunci: 8 rânduri, dintre care 7 ale altor firme. Nu ieşeau parole —
coloanele sunt „are/n-are" — dar era lista concurenţei.

Comparaţie: geamul de la ghişeu era mat dinadins, ca să nu se vadă în birou;
numai că uşa de lângă el rămăsese deschisă.

**Cauza.** Implicitul Postgres pentru o vedere e `security_invoker = false`:
citeşte cu drepturile PROPRIETARULUI. Uneori chiar aşa trebuie — vederea aia e
uşa îngustă prin care iese doar „are token: da/nu" dintr-o masă închisă complet.
Dar, ocolind drepturile, ocoleşte şi **poliţia de rânduri** (RLS). Deci vederea
trebuie să-şi pună SINGURĂ `where`-ul.

**De ce un paznic, nu doar reparaţia.** Reparaţia de atunci a fost pe o singură
vedere. Nimic nu opreşte a doua. Între timp a şi apărut una nouă
(`v_alerte_itp_rca`, 16 aug) — curată, dar din noroc: nimeni n-a verificat-o.

## Cum probează (şi de ce NU citeşte textul vederii)

Se aşază în pielea unui dealer REAL şi **cheamă** fiecare vedere care ocoleşte
RLS-ul, numărând câte rânduri vede din alte firme. Regula stă în bază, în
`verificarea_vederilor()`.

O probă care s-ar uita doar după cuvintele `get_my_dealership_id` în textul
vederii ar trece verde şi cu un `where` scris greşit, şi s-ar speria de orice
comentariu care pomeneşte cuvântul. Aici se numără rânduri, nu cuvinte.

**Control negativ, probat pe baza reală (22 aug 2026):** cu `where`-ul scos din
`spv_connection_status`, într-o tranzacţie dată înapoi → 7 rânduri văzute, 6
străine, verdict SCURGERE. Cu el la loc → 1 văzut, 0 străine.

## Ce NU acoperă

O vedere care ocoleşte RLS-ul şi **n-are coloană `dealership_id`** nu se poate
număra automat. Nu e trecută cu vederea: iese pe ecran cu „de citit cu ochii",
iar scriptul întoarce cod 2 — nici curat, nici scurgere. Azi nu există niciuna.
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


def randuri_ro(n: int) -> str:
    """1 rând · 2-19 rânduri · 20 de rânduri."""
    return '1 rând' if n == 1 else f'{n} rânduri' if n < 20 else f'{n} de rânduri'


def main() -> int:
    randuri = din_baza('verificarea_vederilor')
    if not randuri:
        raise SystemExit('Baza n-a întors nicio vedere — proba n-a măsurat nimic.')

    scurgeri = [r for r in randuri if (r['randuri_straine'] or 0) > 0]
    de_citit = [r for r in randuri if r['ocoleste_rls'] and not r['are_dealership_id']]
    ocolesc = [r for r in randuri if r['ocoleste_rls']]

    print(f'Vederi în `public`: {len(randuri)} · ocolesc RLS-ul: {len(ocolesc)}')
    print()
    for r in randuri:
        if not r['ocoleste_rls']:
            semn, coada = '  ', 'RLS se aplică'
        elif (r['randuri_straine'] or 0) > 0:
            semn = '🟥'
            coada = (f"SCURGERE — vede {randuri_ro(r['randuri_vazute'])}, "
                     f"dintre care {r['randuri_straine']} ale altor dealeri")
        elif not r['are_dealership_id']:
            semn, coada = '⚠️ ', 'ocoleşte RLS, n-are `dealership_id` — de citit cu ochii'
        else:
            semn = '✅'
            coada = f"îşi pune singură WHERE ({randuri_ro(r['randuri_vazute'])}, 0 străine)"
        print(f'{semn} {r["vedere"]:32} {coada}')

    print()
    if scurgeri:
        print(f'🟥 {len(scurgeri)} vederi lasă un dealer să vadă datele altuia.')
        print('   Leacul: `where x.dealership_id = public.get_my_dealership_id()`')
        print('           `   or public.is_saas_admin(auth.uid())`')
        print('   sau, dacă vederea n-are nevoie să ocolească drepturile,')
        print('   `alter view … set (security_invoker = true)`.')
        return 1
    if de_citit:
        print(f'⚠️  {len(de_citit)} vederi ocolesc RLS-ul şi nu se pot număra automat.')
        return 2
    print('✅ Nicio vedere nu scapă rânduri către alt dealer.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
