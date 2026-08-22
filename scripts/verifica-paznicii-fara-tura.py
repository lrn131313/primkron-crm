"""Are fiecare paznic tura lui trecută în grafic?

    python3 scripts/verifica-paznicii-fara-tura.py

Nu scrie nimic — doar se uită şi raportează. Cod de ieşire 0 = curat.

## De ce există

O funcţie scrisă ca declanşator (`returns trigger`) şi nelegată de nicio masă
**nu poate rula niciodată**. În cod arată exact ca una care lucrează: are trup,
are comentariu, are o migrare care îi explică rostul pe o pagină întreagă, apare
la orice căutare. Doar catalogul bazei ştie că n-a fost pusă de tură.

Comparaţie: ai angajat un paznic, i-ai dat uniformă şi fişa postului, dar n-ai
trecut niciodată tura lui în grafic. Toată lumea crede că e la poartă.

**Măsurat la prima rulare, 22 aug 2026: 2 din 119.**

  · `trigger_cleanup_dealership_storage` — paznicul care OPREŞTE ştergerea unei
    firme dacă nu poate cere ştergerea fişierelor ei. Rescris pe 15 august
    tocmai ca să cadă zgomotos în loc să tacă. Nelegat de nimic din februarie:
    tot ce lucra era un cârlig din tabloul Supabase care trimite cererea şi
    pleacă — dacă pică, ştergerea „a reuşit" şi fişierele rămân fără stăpân.
    Exact defectul pe care 15 august voia să-l închidă.

  · `log_activity()` (varianta fără argumente) — jurnalul generic, scos din
    funcţiune pe 29 martie şi rămas în bază lângă un omonim CHIAR folosit.

Amândouă reparate în aceeaşi zi. Scriptul rămâne ca să nu mai treacă şase luni
până la a treia.

## Ce NU acoperă

Doar funcţiile scrise ca declanşator. O funcţie obişnuită pe care n-o cheamă
nimeni nu se prinde de aici — pentru cod există
`scripts/fisiere-pe-care-nu-le-cheama-nimeni.py`, iar pentru bază, ochii.

Şi nu spune dacă declanşatorul e pus pe masa POTRIVITĂ, doar că e pus pe una.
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


def main() -> int:
    fara_tura = din_baza('paznicii_fara_tura')

    if not fara_tura:
        print('✅ Fiecare funcţie de declanşator e legată de cel puţin o masă.')
        return 0

    print(f'🟥 {len(fara_tura)} funcţii scrise ca declanşator nu sunt legate de nimic:')
    print()
    for r in fara_tura:
        print(f'   · {r["functie"]}()')
        print(f'     {r["motiv"]}')
    print()
    print('Nu pot rula niciodată. Ori li se pune tura:')
    print('   create trigger … before delete on public.masa')
    print('     for each row execute function public.functia();')
    print('ori se scot din bază, ca să nu mai pară că lucrează.')
    return 1


if __name__ == '__main__':
    sys.exit(main())
