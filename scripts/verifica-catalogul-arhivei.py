"""Fiecare masă a firmei e hotărâtă: intră sau nu intră în arhiva dealerului?

    python3 scripts/verifica-catalogul-arhivei.py

Nu scrie nimic — doar se uită şi raportează. Cod de ieşire 0 = curat.

## De ce există

Din 23 august 2026 arhiva nu mai ia tot ce ştie baza. Ownerul a cerut să
cuprindă doar munca dealerului: stoc, clienţi şi lead-uri, test drive, vânzări,
facturi, documente, service — plus sarcinile şi şabloanele lui.

Uşor de scris ca o listă de „ce intră". Şi fix aşa s-ar strica: modulul de mâine
n-ar fi pe listă, n-ar intra în arhivă, şi ar dispărea în tăcere la ziua 90.
Datele alea nu se mai recuperează de nicăieri — arhiva e singura copie.

De aceea `_masa_intra_in_arhiva` are DOUĂ liste: „da" şi „nu". O masă care nu e
pe niciuna întoarce NULL, nu intră în arhivă (partea prudentă) şi e strigată
aici. Comparaţie: nu o listă de invitaţi la uşă, ci un catalog în care fiecare
nume trebuie bifat „da" sau „nu" — un nume nebifat opreşte petrecerea, în loc să
treacă neobservat.

**Măsurat la prima rulare, 23 august 2026: 49 intră, 21 nu, 0 nehotărâte.**

## Când sună

Când cineva adaugă o masă legată de o firmă (are `dealership_id` sau o cheie
străină spre ceva care are) fără s-o treacă în `_masa_intra_in_arhiva`.
Reparaţia e o migrare care recreează funcţia cu masa pusă în lista potrivită.

## Ce NU acoperă

Fişierele. Ele se iau pe găleţi (`ce_fisiere_intra_in_arhiva`), nu pe mese — o
găleată nouă de storage nu se prinde de aici.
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
    print(f'❌ Nu s-a putut întreba baza ({rpc}): {ultima}')
    sys.exit(2)


nehotarate = [r['masa'] for r in din_baza('mese_neclasificate_pentru_arhiva')]

if not nehotarate:
    print('✅ Fiecare masă a firmei e hotărâtă: intră sau nu intră în arhivă.')
    sys.exit(0)

print(f'❌ {len(nehotarate)} masă/mese nu sunt trecute nici la „intră", nici la „nu intră":')
for m in nehotarate:
    print(f'   · {m}')
print()
print('Nu intră în arhivă, deci s-ar şterge la ziua 90 fără nicio copie.')
print('Reparaţia: o migrare care recreează `_masa_intra_in_arhiva` cu ele puse')
print('în lista potrivită.')
sys.exit(1)
