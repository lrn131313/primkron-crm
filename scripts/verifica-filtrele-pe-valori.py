"""Filtrează codul pe valori pe care baza nu le poate avea?

    python3 scripts/verifica-filtrele-pe-valori.py

Nu scrie nimic — doar se uită şi raportează. Cod de ieşire 0 = curat.

## De ce există

**Un filtru pe o valoare inexistentă nu dă eroare.** PostgREST întoarce zero
rânduri şi tace. Un ecran gol arată exact ca un dealer fără date, iar un filtru
de excludere care nu exclude nimic arată exact ca unul care merge.

Comparaţie: e ca şi cum ai cere la ghişeu „toate dosarele de culoare mov", într-o
arhivă unde nu există mov. Nu ţi se spune „nu avem mov" — ţi se dă un teanc gol,
şi pleci convins că n-are nimeni dosare.

Măsurat de TREI ori, în trei module diferite, în trei săptămâni:

  28 iul 2026  Tabloul de bord cerea `status = 'delivered'`. Livrarea se cheamă
               `livrat`. Cardul „Vânzări recente" nu putea arăta nimic — la
               niciun dealer, oricâte livrări ar fi avut.

  15 aug 2026  Fişa clientei Larisa Pavel scria „183.526 RON Restant" pentru
               singura ei afacere, una PIERDUTĂ. Filtrul scotea `'cancelled'`,
               o stare care n-a existat niciodată.

  17 aug 2026  Pagina de test drive arăta banda verde „Acest client a cumpărat
               această maşină" — iar în bază vânzarea era în `negociere`.
               Filtrul ei scotea, iarăşi, `'cancelled'`. Toate cele 3 vânzări
               PIERDUTE din bază treceau prin el.

De fiecare dată reparaţia a fost locală, într-un singur fişier. Scriptul ăsta e
leacul de fond: întreabă baza ce valori acceptă şi le compară cu ce scrie în cod.

## Ce compară

Ia din bază, prin `valorile_permise_de_baza()`, toate coloanele cu listă închisă
(constrângere CHECK de forma `col = ANY (ARRAY[…])`, sau tip enum). Apoi caută în
`src/` lanţurile care încep cu `.from('masa')` şi verifică fiecare
`.eq/.neq/.in/.not` pe o astfel de coloană.

## 🟥 Ce NU acoperă (citeşte, ca să nu te bizui pe el degeaba)

**Doar filtrele trimise LA BAZĂ.** Filtrele făcute în memorie, pe rânduri deja
aduse — `vanzari.filter(s => s.status !== 'cancelled')` — trec neatinse, fiindcă
din cod nu se poate şti din ce masă vin rândurile dintr-o variabilă.

Şi exact aşa arăta bugul din 15 aug. Pentru el apărarea e alta, complementară:
un **vocabular tipizat** (`src/lib/sales/saleStatus.ts`), unde
`satisfies Record<SaleStatus, boolean>` face din orice stare nouă nedeclarată o
eroare de compilare. Adică `tsc` e paznicul din memorie, iar scriptul ăsta e
paznicul de la uşa bazei. Cine adaugă o coloană nouă cu listă închisă ar face
bine să-i dea şi un vocabular tipizat, nu doar să se bizuie pe scriptul ăsta.

Citeşte singur `.env.local`, deci nicio parolă nu trece prin linia de comandă.
"""

import json
import pathlib
import re
import sys
import urllib.error
import urllib.request

RADACINA = pathlib.Path(__file__).resolve().parent.parent
SURSA = RADACINA / 'src'

env = {}
for linie in (RADACINA / '.env.local').read_text().splitlines():
    if '=' in linie and not linie.strip().startswith('#'):
        cheie, _, valoare = linie.partition('=')
        env[cheie.strip()] = valoare.strip().strip('"').strip("'")

URL = env['VITE_SUPABASE_URL'].rstrip('/')
SRV = env['SUPABASE_SERVICE_ROLE_KEY']

# Locuri unde o valoare din afara listei e CORECTĂ, cu motivul scris.
# Se adaugă aici doar cu motiv măsurat, nu ca să tacă scriptul.
IERTATE: list[dict[str, str]] = []


def din_baza():
    """O eroare de reţea n-are voie să raporteze fals „totul e curat"."""
    cerere = urllib.request.Request(
        f'{URL}/rest/v1/rpc/valorile_permise_de_baza',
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


def lantul(randuri, i):
    """Lanţul de apeluri care începe la `.from(…)`.

    ⚠️ Se opreşte şi la următorul `.from(`, nu doar la `;`. Fără asta, un
    `Promise.all([...])` cu mai multe interogări e UN singur `;`, iar filtrele
    celei de-a doua se pun în cârca primei: prima versiune a raportat aşa un
    `.eq('status','signed')` pe masa `cars`, care era de fapt pe `contracts`.
    Un paznic care arată cu degetul spre omul greşit e mai rău decât unul care
    doarme.
    """
    bucata = []
    for j in range(i, min(i + 25, len(randuri))):
        if j > i and re.search(r"\.from\(\s*['\"]", randuri[j]):
            break
        bucata.append(randuri[j])
        if re.search(r';\s*$', randuri[j]):
            break
    return '\n'.join(bucata)


def main():
    permise: dict[str, set[str]] = {}
    for r in din_baza():
        permise.setdefault(f"{r['masa']}.{r['coloana']}", set()).add(r['valoare'])

    iertate = {(i['fisier'], i['valoare']) for i in IERTATE}
    suspecti = []

    for p in sorted(SURSA.rglob('*.ts*')):
        if p.name == 'types.ts':
            continue
        # Comentariile CITEAZĂ valorile greşite — fişierele reparate explică
        # exact ce scria înainte. Un paznic care se sperie de descrierea
        # hoţului nu e paznic.
        randuri = [('' if re.match(r'\s*(//|\*|/\*)', r) else r)
                   for r in p.read_text().split('\n')]
        relativa = str(p.relative_to(RADACINA))

        for i, r in enumerate(randuri):
            m = re.search(r"\.from\(\s*['\"](\w+)['\"]\s*\)", r)
            if not m:
                continue
            masa = m.group(1)
            text = lantul(randuri, i)

            for mm in re.finditer(
                    r"\.(eq|neq)\(\s*['\"](\w+)['\"]\s*,\s*['\"]([^'\"]+)['\"]\s*\)", text):
                cheie = f'{masa}.{mm.group(2)}'
                if cheie in permise and mm.group(3) not in permise[cheie]:
                    suspecti.append((relativa, i + 1, cheie, f'.{mm.group(1)}',
                                     mm.group(3), permise[cheie]))

            for mm in re.finditer(
                    r"\.(in|not)\(\s*['\"](\w+)['\"]\s*,[^)]*?[\[(]([^\])]*)[\])]", text):
                cheie = f'{masa}.{mm.group(2)}'
                if cheie not in permise:
                    continue
                brut = mm.group(3)
                valori = re.findall(r"['\"]([^'\"]+)['\"]", brut) or \
                    [v.strip() for v in brut.split(',') if v.strip()]
                for val in valori:
                    if val not in permise[cheie]:
                        suspecti.append((relativa, i + 1, cheie, f'.{mm.group(1)}',
                                         val, permise[cheie]))

    suspecti = [s for s in suspecti if (s[0], s[4]) not in iertate]

    print(f'Coloane cu listă închisă în bază: {len(permise)}')
    print(f'Filtre pe valori pe care baza NU le acceptă: {len(suspecti)}\n')

    if not suspecti:
        print('✅ Niciun filtru pe o valoare inexistentă.')
        if IERTATE:
            print(f'   ({len(IERTATE)} iertate, cu motiv scris în script.)')
        return 0

    for fisier, linie, cheie, verb, valoare, ok in suspecti:
        masa, coloana = cheie.split('.', 1)
        print(f'🟥 {fisier}:{linie}')
        print(f"     {verb}('{coloana}', '{valoare}')  pe masa `{masa}`")
        print(f"     baza acceptă doar: {', '.join(sorted(ok))}")
        print('     → filtrul nu se potriveşte cu nimic: zero rânduri, fără eroare.\n')
    return 1


if __name__ == '__main__':
    sys.exit(main())
