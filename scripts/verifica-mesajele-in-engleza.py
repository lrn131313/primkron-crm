"""Ce mesaje din bază ar ajunge pe ecran în engleză?

    python3 scripts/verifica-mesajele-in-engleza.py

Nu scrie nimic — doar se uită şi raportează. Cod 0 = curat.

## De ce există

🟥 Măsurat 17 aug 2026: zeci de texte în ENGLEZĂ ajungeau neatinse pe ecranul
unui dealer român. „Car not found". „Unauthorized: no dealership". „Invalid
status transition: in_progress → completed".

Cele mai dese nici măcar nu sunt defecţiuni, ci viaţa de zi cu zi într-un CRM cu
mai mulţi oameni: unul şterge maşina, celălalt o are încă pe ecran şi apasă.

Traducerile trăiesc în `src/lib/translateDbError.ts`. Nimic nu lega cele două
liste, deci fiecare funcţie nouă putea adăuga un mesaj englezesc fără să sune
nimic.

## Cele trei liste — TOATE calculate, niciuna scrisă de mână

O listă scrisă de mână rămâne în urmă la primul `create function`. E o clasă
măsurată deja de patru ori în proiectul ăsta. Deci:

  1. **ce ridică baza**   ← RPC-ul `mesajele_ridicate_de_baza()`, din `pg_proc`
  2. **ce ştim traduce**  ← citit din `ERROR_MAP`, din fişierul TypeScript
  3. **ce cheamă ecranul** ← căutat în `src/` după `.rpc('nume')`

## De ce contează a treia

Fără ea, scriptul raporta 145 de mesaje şi era zgomot: majoritatea vin din
paznici interni pe care niciun ecran nu-i cheamă, aşa că textul lor nu poate
ajunge sub ochii nimănui.

**Poarta se pune doar pe ce ecranul chiar cheamă.** Restul se arată separat, ca
listă de citit, fără să oprească nimic — printre ele sunt şi declanşatoare care
se aprind la scrierile din browser, deci merită o privire din când în când.

## Ce NU ştie

Nu ştie româna scrisă fără diacritice („Acces interzis: doar saas_admin...").
De-aia se uită după cuvinte de legătură româneşti, nu doar după diacritice — şi
tot poate greşi pe mesaje foarte scurte („Status invalid."). Când greşeşte,
răul e că ceri o traducere pentru ceva deja tradus. Nu e o pagubă.

Citeşte singur `.env.local`, deci nicio cheie nu trece prin linia de comandă.
"""

import json
import pathlib
import re
import sys
import urllib.error
import urllib.request

RADACINA = pathlib.Path(__file__).resolve().parent.parent
TRADUCERI = RADACINA / 'src' / 'lib' / 'translateDbError.ts'
SURSA = RADACINA / 'src'

env = {}
for linie in (RADACINA / '.env.local').read_text().splitlines():
    if '=' in linie and not linie.strip().startswith('#'):
        cheie, _, valoare = linie.partition('=')
        env[cheie.strip()] = valoare.strip().strip('"').strip("'")

URL = env['VITE_SUPABASE_URL'].rstrip('/')
SRV = env['SUPABASE_SERVICE_ROLE_KEY']

DIACRITICE = re.compile(r'[ăâîșşțţĂÂÎȘŞȚŢ]')

# Cuvinte de legătură care nu există în engleză. Dacă apare unul, mesajul e
# românesc — chiar scris fără diacritice.
CUVINTE_ROMANESTI = re.compile(
    r'\b(nu|doar|este|sunt|trebuie|poate|pentru|deja|intre|între|sau|si|și|care'
    r'|acest|aceasta|această|niciun|nicio|fara|fără|dupa|după|din|cu|la|se|ale'
    r'|obligatoriu|firma|firmei|fisa|fişa|randuri|rânduri|masa|masă'
    r'|maxim|imagini|neautentificat)\b',
    re.I,
)

# Româneşti, dar prea scurte ca să aibă vreun cuvânt de legătură în ele. Semnul
# după care se recunosc: în română adjectivul stă DUPĂ substantiv („Status
# invalid"), în engleză înainte („Invalid status"). Regula asta e prea subţire
# ca s-o scriu în cod, deci cele două se spun pe nume.
DEJA_ROMANESTI = {'Status invalid.', 'Status invalid: %'}

# Semnale pentru COD, nu texte pentru om — tratate în altă parte, cu numele lor.
SEMNALE = {
    'feature_not_in_plan': 'poarta de plan — `parseFeatureGateError` o traduce cu numele planului',
}

# Fişiere generate sau de probă: `types.ts` conţine TOATE numele de funcţii, deci
# ar face orice funcţie să pară chemată de ecran.
NECITITE = {'types.ts'}


def din_baza():
    """Cheamă RPC-ul de întreţinere, deschis doar cheii de server.

    O pică de reţea n-are voie să raporteze fals „mesaj netradus" — ar trimite
    pe cineva să repare ce nu e stricat. De-aia se reîncearcă.
    """
    cerere = urllib.request.Request(
        f'{URL}/rest/v1/rpc/mesajele_ridicate_de_baza',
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


def cheile_traduse():
    """Cheile din `ERROR_MAP`, plus tiparele prinse cu regex.

    Dacă bucata nu se mai găseşte, scriptul CRAPĂ — mai bine zgomotos decât să
    raporteze fals „totul e tradus" fiindcă n-a găsit dicţionarul.
    """
    text = TRADUCERI.read_text()

    inceput = text.find('const ERROR_MAP')
    if inceput < 0:
        raise SystemExit('Nu găsesc `ERROR_MAP` în src/lib/translateDbError.ts')
    sfarsit = text.find('\n};', inceput)
    if sfarsit < 0:
        raise SystemExit('Nu găsesc sfârşitul lui `ERROR_MAP`')
    bloc = text[inceput:sfarsit]

    chei = set(re.findall(r"^\s*'([^']+)':", bloc, re.M))          # 'text cu spaţii':
    chei |= set(re.findall(r'^\s*([A-Za-z_][\w]*):', bloc, re.M))  # identificator:
    chei.discard('ERROR_MAP')
    if len(chei) < 10:
        raise SystemExit(f'Am citit doar {len(chei)} traduceri — parserul s-a rupt.')

    tipare = [re.compile(r'Tranziție status invalidă|Invalid status transition')]
    return chei, tipare


def chemate_de_ecran(nume_functii):
    """Care dintre funcţiile bazei sunt pomenite pe nume în `src/`.

    ## De ce aşa, şi nu căutând `.rpc('nume')`

    Prima versiune căuta exact tiparul `.rpc('nume')` — şi a ratat trei apeluri
    care trec printr-un înveliş: `(supabase.rpc as …)('change_service_status',…)`.
    Scriptul a spus „curat" în timp ce trei drumuri chemate de ecran rămăseseră
    neverificate. Un detector care ratează în tăcere e mai rău decât niciunul.

    Deci nu mai ghicim FORMA apelului, ci căutăm NUMELE. Numele vin de la bază,
    nu dintr-o listă scrisă de mână, deci nu pot rămâne în urmă.

    Greşeşte doar într-o direcţie: un nume pomenit într-un comentariu trece drept
    chemat. Asta lărgeşte poarta, adică cere mai multe traduceri decât strictul
    necesar. E partea bună a greşelii.
    """
    text = []
    for cale in SURSA.rglob('*'):
        if cale.suffix not in {'.ts', '.tsx'} or '__tests__' in cale.parts:
            continue
        if cale.name in NECITITE:
            continue
        text.append(cale.read_text(errors='ignore'))
    tot = '\n'.join(text)
    return {n for n in nume_functii if f"'{n}'" in tot or f'"{n}"' in tot}


def pare_englezesc(mesaj):
    if DIACRITICE.search(mesaj) or mesaj in DEJA_ROMANESTI:
        return False
    return not CUVINTE_ROMANESTI.search(mesaj)


def main():
    chei, tipare = cheile_traduse()
    randuri = din_baza()
    chemate = chemate_de_ecran({r['functie'] for r in randuri})

    de_pe_ecran, doar_din_bucatarie = {}, {}
    for r in randuri:
        mesaj = (r.get('mesaj') or '').strip()
        functie = r['functie']
        if not mesaj or mesaj in SEMNALE or not pare_englezesc(mesaj):
            continue
        if any(cheie in mesaj for cheie in chei) or any(t.search(mesaj) for t in tipare):
            continue
        unde = de_pe_ecran if functie in chemate else doar_din_bucatarie
        unde.setdefault(mesaj, set()).add(functie)

    total = len({(r['functie'], r['mesaj']) for r in randuri})
    print(f'Mesaje ridicate de bază: {total} · traduceri: {len(chei)} · '
          f'funcţii pomenite în src/: {len(chemate)}')

    if doar_din_bucatarie:
        print(f'\nℹ️  {len(doar_din_bucatarie)} mesaje englezeşti în funcţii pe care ecranul NU le '
              f'cheamă direct.\n    Nu opresc nimic — dar unele sunt declanşatoare care se aprind '
              f'la scrierile din browser:')
        for mesaj in sorted(doar_din_bucatarie)[:8]:
            print(f'      {mesaj!r}  ← {sorted(doar_din_bucatarie[mesaj])[0]}')
        if len(doar_din_bucatarie) > 8:
            print(f'      … încă {len(doar_din_bucatarie) - 8}')

    if not de_pe_ecran:
        print('\n✅ Niciun mesaj englezesc pe drumurile pe care ecranul chiar le cheamă.')
        return 0

    print(f'\n🟥 {len(de_pe_ecran)} mesaje ar ajunge pe ecran ÎN ENGLEZĂ:\n')
    for mesaj in sorted(de_pe_ecran):
        functii = sorted(de_pe_ecran[mesaj])
        unde = ', '.join(functii[:3]) + (f' (+{len(functii) - 3})' if len(functii) > 3 else '')
        print(f'   {mesaj!r}')
        print(f'      ← {unde}')
    print('\nAdaugă-le în `ERROR_MAP` din src/lib/translateDbError.ts,')
    print('DE LA CEA MAI PRECISĂ LA CEA MAI LARGĂ (potrivirea e pe `includes`).')
    return 1


if __name__ == '__main__':
    sys.exit(main())
