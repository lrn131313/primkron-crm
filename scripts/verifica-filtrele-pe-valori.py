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

## Se uită în DOUĂ locuri

1. **`src/*.ts*`** — lanţurile PostgREST: `.from('masa').eq('col', 'valoare')`.
2. **Trupul funcţiilor PL/pgSQL din bază**, luat prin `sursele_functiilor()`.
   Jumătate din regulile produsului trăiesc acolo, iar defectul arată la fel:
   `where status = 'cancelled'` pe o masă care n-a avut niciodată starea aia
   întoarce zero rânduri şi tace. Un `if not found` care nu se aprinde
   niciodată e o pază care doarme.

   Se citeşte din BAZĂ, nu din fişierele de migrare: o funcţie se rescrie de
   mai multe ori, iar migrările vechi păstrează trupul VECHI.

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


def din_baza(rpc: str = 'valorile_permise_de_baza'):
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



# ─────────────────────────────────────────────────────────────────────────────
# Partea a doua: acelaşi defect, dar în PL/pgSQL
# ─────────────────────────────────────────────────────────────────────────────

CUVINTE = {
    'where', 'on', 'set', 'select', 'values', 'using', 'left', 'right', 'inner',
    'outer', 'full', 'cross', 'join', 'order', 'group', 'limit', 'offset',
    'returning', 'and', 'or', 'not', 'as', 'into', 'from', 'having', 'union',
    'for', 'update', 'delete', 'insert', 'with', 'lateral', 'loop', 'if',
}


def fara_comentarii_sql(sql: str) -> str:
    """Comentariile POVESTESC ce era greşit — deci scriu chiar valoarea veche.

    Se taie şi `--`, şi blocurile. Aceeaşi lecţie ca la scanarea TypeScript.
    """
    fara_bloc = re.sub(r'/\*.*?\*/', ' ', sql, flags=re.S)
    return re.sub(r'--[^\n]*', ' ', fara_bloc)


def ascunde_textele(sql: str) -> tuple[str, list[str]]:
    """Scoate şirurile din text şi lasă în loc un jeton.

    De ce: un mesaj de eroare poate să CITEZE o comparaţie —
    `raise exception 'status = ''cancelled'' nu mai există'`. Fără pasul ăsta,
    paznicul s-ar speria de descrierea hoţului. Cu el, o comparaţie adevărată
    rămâne vizibilă (`col = <jeton>`), iar una din interiorul unui mesaj e
    ascunsă în acelaşi jeton cu tot mesajul.
    """
    texte: list[str] = []

    def prinde(m: re.Match) -> str:
        texte.append(m.group(1).replace("''", "'"))
        return f'\x01{len(texte) - 1}\x01'

    return re.sub(r"'((?:[^']|'')*)'", prinde, sql), texte


def mesele_din_fraza(fraza: str) -> dict[str, str]:
    """Ce mese atinge fraza, plus poreclele lor (`from sales s` → `s` = sales)."""
    harta: dict[str, str] = {}
    # ⚠️ Porecla NU are voie să înghită un cuvânt-cheie. Prima variantă citea
    # `into n from public.test_drives` şi lua `from` drept poreclă — aşa că
    # `test_drives` nu mai era văzută deloc, iar controlul negativ n-a sunat.
    # Măsurat 21 aug 2026, cu un filtru pus înadins pe o stare inexistentă.
    nu_e_cuvant = r'(?!(?:' + '|'.join(sorted(CUVINTE)) + r')\b)'
    for m in re.finditer(
            r'\b(?:from|join|update|into)\s+(?:public\.)?(\w+)'
            r'(?:\s+(?:as\s+)?' + nu_e_cuvant + r'(\w+))?',
            fraza, re.I):
        masa = m.group(1).lower()
        harta[masa] = masa
        porecla = (m.group(2) or '').lower()
        if porecla and porecla not in CUVINTE:
            harta[porecla] = masa
    return harta


def filtrele_din_sql(permise: dict[str, set[str]]):
    """Filtrele din trupul funcţiilor, comparate cu ce acceptă baza."""
    suspecti = []
    for f in din_baza('sursele_functiilor'):
        curat, texte = ascunde_textele(fara_comentarii_sql(f['sursa']))

        for fraza in curat.split(';'):
            mese = mesele_din_fraza(fraza)
            if not mese:
                continue

            perechi = []
            # `col = 'x'` / `col <> 'x'`. Lookbehind ca să NU prindă `v := 'x'`,
            # `<=`, `>=`, `!=`, `==`.
            for m in re.finditer(
                    r'(?:(\w+)\.)?(\w+)\s*(?<![:<>!=])(=|<>)\s*\x01(\d+)\x01', fraza):
                perechi.append((m.group(1), m.group(2), [int(m.group(4))]))
            # `col in ('a','b')`
            for m in re.finditer(
                    r'(?:(\w+)\.)?(\w+)\s+in\s*\(([^)]*)\)', fraza, re.I):
                indici = [int(i) for i in re.findall(r'\x01(\d+)\x01', m.group(3))]
                if indici:
                    perechi.append((m.group(1), m.group(2), indici))

            for porecla, coloana, indici in perechi:
                coloana = coloana.lower()
                if porecla:
                    masa = mese.get(porecla.lower())
                    candidate = [masa] if masa else []
                else:
                    candidate = sorted(set(mese.values()))
                chei = [f'{t}.{coloana}' for t in candidate
                        if f'{t}.{coloana}' in permise]
                if not chei:
                    continue
                for i in indici:
                    valoare = texte[i]
                    if any(valoare in permise[k] for k in chei):
                        continue
                    ok: set[str] = set()
                    for k in chei:
                        ok |= permise[k]
                    suspecti.append((f"funcţia {f['nume']}()", 0,
                                     ' / '.join(chei), 'where', valoare, ok))
    return suspecti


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

    din_ts = len(suspecti)
    suspecti += filtrele_din_sql(permise)
    din_sql = len(suspecti) - din_ts

    suspecti = [s for s in suspecti if (s[0], s[4]) not in iertate]

    print(f'Coloane cu listă închisă în bază: {len(permise)}')
    print(f'Filtre pe valori pe care baza NU le acceptă: {len(suspecti)}'
          f'  ({din_ts} în TypeScript, {din_sql} în PL/pgSQL)\n')

    if not suspecti:
        print('✅ Niciun filtru pe o valoare inexistentă.')
        if IERTATE:
            print(f'   ({len(IERTATE)} iertate, cu motiv scris în script.)')
        return 0

    for fisier, linie, cheie, verb, valoare, ok in suspecti:
        coloana = cheie.split('.', 1)[1] if '.' in cheie else cheie
        mese = ', '.join(sorted({k.split('.', 1)[0] for k in cheie.split(' / ')}))
        print(f'🟥 {fisier}' + (f':{linie}' if linie else ''))
        print(f"     {verb} {coloana} = '{valoare}'  pe masa `{mese}`")
        print(f"     baza acceptă doar: {', '.join(sorted(ok))}")
        print('     → filtrul nu se potriveşte cu nimic: zero rânduri, fără eroare.\n')
    return 1


if __name__ == '__main__':
    sys.exit(main())
