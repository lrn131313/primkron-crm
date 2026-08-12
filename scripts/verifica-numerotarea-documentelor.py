"""Mai taie vreo funcţie numerele de document?

    python3 scripts/verifica-numerotarea-documentelor.py

Nu scrie nimic — doar se uită şi raportează. Cod 0 = curat.

## De ce există

`lpad` din Postgres nu doar completează cu zerouri, ci şi RETEAZĂ dacă numărul
e mai lung decât lăţimea cerută:

    lpad('9999',  4, '0')  →  '9999'   ✅
    lpad('10000', 4, '0')  →  '1000'   🟥  acelaşi număr ca factura 1.000

Măsurat pe 12 aug 2026, pe baza reală, cu contorul dus înadins la 999, 9.999 şi
99.999: toate trei facturile au primit `PKR-2026-1000`.

Comparaţie: e un sertar de patru cifre. A cincea cifră nu încape, aşa că se
taie — iar tu nu afli, fiindcă sertarul se închide frumos.

## Ce păţeşte dealerul

**În acelaşi an:** numărul retezat se loveşte de indexul unic. Emiterea crapă,
iar data viitoare numărătoarea iese la fel ⇒ **blocaj permanent**: dealerul nu
mai poate emite niciun document de tipul ăla. Niciodată.

**Peste ani:** contorul seriei de facturi nu se resetează, dar anul din
denumire se schimbă — deci numărul retezat nu se mai loveşte de nimic. Şirul
merge ÎNAPOI: …9998, 9999, 1000. Codul fiscal art. 319 alin. (16) cere
numerotare secvenţială continuă. O factură cu şirul rupt e neconformă, şi
nimeni n-o observă până la control.

## Regula

Un număr de document se umple DOAR prin `public.numar_cu_zerouri(numar, lăţime)`,
care nu retează niciodată. Scriptul ăsta găseşte pe oricine a ocolit-o.

## Ce înseamnă rezultatele

  ✅ curat                    — nicio funcţie nu mai umple cu lpad direct
  🟥 funcţii care retează     — înlocuieşte `lpad(x, N, '0')` cu
                                `public.numar_cu_zerouri(x, N)`

Citeşte singur `.env.local`, deci nicio parolă nu trece prin linia de comandă.
"""

import json
import pathlib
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

# Funcţii moarte cunoscute: nu sunt legate de niciun declanşator, deci nu
# numerotează nimic azi. Rămân în listă ca să nu ascundem faptul că EXISTĂ —
# dar nu opresc verificarea. Când dispar din bază, se şterg şi de aici.
MOARTE = {
    # Fără declanşator (verificat 12 aug 2026). Are un defect mai grav decât
    # retezarea: numerotează dintr-o secvenţă GLOBALĂ, aceeaşi pentru toţi
    # dealerii — dacă cineva o re-leagă vreodată, doi dealeri primesc acelaşi
    # număr de factură. De şters, nu de reparat.
    'generate_invoice_number',
}


def din_baza():
    """O eroare de reţea n-are voie să raporteze fals „e curat"."""
    cerere = urllib.request.Request(
        f'{URL}/rest/v1/rpc/numerotarea_e_curata',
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


def main():
    randuri = din_baza()
    vii = [r for r in randuri if r['functia'] not in MOARTE]
    moarte = [r for r in randuri if r['functia'] in MOARTE]

    if moarte:
        nume = sorted({r['functia'] for r in moarte})
        print(f'⚠️  {len(nume)} funcţii moarte retează încă, dar nu le cheamă nimeni:')
        for n in nume:
            print(f'      {n}')
        print()

    if not vii:
        print('✅ Curat. Nicio funcţie vie nu umple numere cu lpad direct.')
        return

    print(f'🟥 {len(vii)} locuri retează numerele de document:')
    for r in vii:
        print(f"      {r['functia']}\n          {r['linia']}")
    print('\n   Înlocuieşte `lpad(x, N, \'0\')` cu `public.numar_cu_zerouri(x, N)`.')
    raise SystemExit(1)


if __name__ == '__main__':
    main()
