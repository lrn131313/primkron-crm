"""Se potrivesc migrările de pe disc cu cele înscrise în bază?

    python3 scripts/verifica-registrul-migrarilor.py

Nu scrie nimic — doar se uită şi raportează.

## De ce există

Baza ţine un catalog cu tot ce s-a rulat pe ea: `supabase_migrations`. Pe disc
ţinem fişierele. `supabase db push` compară exact aceste două liste ca să ştie
ce mai are de rulat.

Când nu se potrivesc, unealta fie sare peste o migrare, fie o rulează a doua
oară. Până acum diferenţa se descoperea doar din întâmplare.

## Capcana care le-a produs pe toate 35

**Unealta de administrare NU foloseşte numărul din numele fişierului.** Îşi
pune numărul ei — ora la care a rulat migrarea. Măsurat pe 9 aug 2026:
fişierul se numea `20260809141820_...`, iar în bază s-a înscris
`20260809141847` — 27 de secunde mai târziu.

Deci nu poţi alege numărul dinainte. E ca la un bon de casă: scrii pe hârtie
ce cumperi, dar numărul bonului îl dă casa de marcat, la plată. Dacă păstrezi
hârtia cu numărul pe care l-ai ghicit tu, ai două acte pentru o cumpărătură.

**Regula:** după fiecare migrare aplicată prin unealtă, redenumeşte fişierul
cu numărul pe care l-a înscris baza. Scriptul ăsta îţi spune când ai uitat.

## Ce înseamnă rezultatele

  ✅ se potrivesc                  — nimic de făcut
  🟥 în bază, fără fişier          — cel mai probabil ai uitat redenumirea;
                                     caută fişierul cu ACELAŞI nume şi alt
                                     număr, apoi redenumeşte-l
  🟥 pe disc, neînscrise în bază   — migrarea n-a rulat niciodată pe server

Citeşte singur `.env.local`, deci nicio parolă nu trece prin linia de comandă.
"""

import json
import pathlib
import re
import urllib.error
import urllib.request

RADACINA = pathlib.Path(__file__).resolve().parent.parent
MIGRARI = RADACINA / 'supabase' / 'migrations'

env = {}
for linie in (RADACINA / '.env.local').read_text().splitlines():
    if '=' in linie and not linie.strip().startswith('#'):
        cheie, _, valoare = linie.partition('=')
        env[cheie.strip()] = valoare.strip().strip('"').strip("'")

URL = env['VITE_SUPABASE_URL'].rstrip('/')
SRV = env['SUPABASE_SERVICE_ROLE_KEY']

# Două formate, amândouă reale în proiect: cele din februarie au doar data
# (`20260210_...`), cele de după au data + ora (`20260809141847_...`). Baza le
# ţine exact aşa cum sunt, deci şi noi trebuie să le acceptăm pe amândouă.
# Prima versiune a scriptului cerea 14 cifre şi raporta 6 migrări „lipsă" care
# erau, de fapt, la locul lor.
NUME_FISIER = re.compile(r'^(\d{8}|\d{14})_(.+)\.sql$')


def din_baza():
    """Cheamă RPC-ul închis pentru toată lumea în afară de cheia de server.

    O eroare de reţea n-are voie să raporteze fals „lipseşte o migrare" — ar
    trimite pe cineva să repare ce nu e stricat. De-aia se reîncearcă.
    """
    cerere = urllib.request.Request(
        f'{URL}/rest/v1/rpc/registrul_migrarilor',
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


def de_pe_disc():
    fisiere = {}
    fara_tipar = []
    for f in sorted(MIGRARI.glob('*.sql')):
        m = NUME_FISIER.match(f.name)
        if m:
            fisiere[m.group(1)] = m.group(2)
        else:
            fara_tipar.append(f.name)
    return fisiere, fara_tipar


def main():
    baza = {r['version']: r['name'] for r in din_baza()}
    disc, fara_tipar = de_pe_disc()

    print(f'În bază: {len(baza)} · pe disc: {len(disc)}')
    if fara_tipar:
        print(f'\n⚠️  {len(fara_tipar)} fişiere fără numărul în nume (ignorate):')
        for n in fara_tipar:
            print(f'      {n}')

    doar_in_baza = sorted(set(baza) - set(disc))
    doar_pe_disc = sorted(set(disc) - set(baza))

    if not doar_in_baza and not doar_pe_disc:
        print('\n✅ Se potrivesc. Registrul e curat.')
        return

    # Numele curăţat de eventualul număr pus în faţă de unealta veche, ca să
    # putem găsi fişierul care ACOPERĂ o înscriere rămasă fără pereche.
    def curat(nume):
        return re.sub(r'^(\d{8}|\d{14})_', '', nume or '')

    dupa_nume = {}
    for v, n in disc.items():
        dupa_nume.setdefault(curat(n), []).append(v)

    if doar_in_baza:
        print(f'\n🟥 {len(doar_in_baza)} înscrise în bază, fără fişier cu acelaşi număr:')
        for v in doar_in_baza:
            gemeni = dupa_nume.get(curat(baza[v]), [])
            unde = f'există pe disc ca {", ".join(gemeni)}' if gemeni else '🟥 NICIUN fişier cu numele ăsta'
            print(f'      {v}  {curat(baza[v])}\n          → {unde}')

    if doar_pe_disc:
        print(f'\n🟥 {len(doar_pe_disc)} pe disc, neînscrise în bază (n-au rulat pe server?):')
        for v in doar_pe_disc:
            print(f'      {v}  {disc[v]}')

    raise SystemExit(1)


if __name__ == '__main__':
    main()
