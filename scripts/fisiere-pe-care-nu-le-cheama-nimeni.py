"""Ce fişiere din `src/` nu le mai cheamă nimeni?

    python3 scripts/fisiere-pe-care-nu-le-cheama-nimeni.py

Nu şterge nimic — doar se uită şi raportează. Cod de ieşire 0 mereu: e o
unealtă de curăţenie, nu o poartă de CI.

## De ce există

`tsc` verifică doar drumurile pe care le parcurge. Un fişier pe care nu-l
importă nimeni nu e o eroare — e invizibil. Aşa au stat în depozit, luni de
zile, 26 de componente şi cârlige care nu se mai randau nicăieri: 9.327 de
linii pe care oricine le citea le credea vii.

E ca o cameră din casă la care s-a zidit uşa: mobila e încă acolă, plăteşti
încălzirea, dar nu mai intră nimeni. Nu se vede din hol.

## 🟥 De ce NU e destul să te uiţi la calea importului

Prima variantă a scriptului ăsta a dat 45 de „morţi", din care 8 erau vii.
Motivul: în proiect există mai multe fişiere cu ACELAŞI nume, în directoare
diferente — două `MarketingTab.tsx`, două `CarsTab.tsx`, două
`RegisterForm.tsx`. Un `import { MarketingTab } from '@/features/…'` ţine în
viaţă unul dintre ele, nu pe celălalt — dar dacă te uiţi doar la nume, pari
să-i fi găsit pe amândoi.

De-aia scriptul face DOUĂ treceri:

  1. **după cale** — cine importă exact fişierul ăsta (rezolvă şi `./x`, şi
     `@/x`, şi `index.ts`-urile);
  2. **după nume exportat** — pentru fiecare lucru pe care fişierul îl scoate
     afară, caută dacă îl mai foloseşte cineva. Trecerea asta prinde cazurile
     în care unealta se înşală, nu invers: dacă un nume apare oriunde
     altundeva, fişierul e raportat ca INCERT, nu ca mort.

Verdictul „mort" cere ca AMBELE treceri să fie de acord.

## Ce înseamnă rezultatele

  🟥 mort    — nimeni nu-l importă şi niciun nume exportat de el nu apare
               altundeva. Şterge-l, apoi rulează `npm run typecheck`,
               `npx vitest run` şi `npm run build`.
  ⚠️ incert  — nu-l importă nimeni pe cale, dar un nume exportat de el se
               foloseşte în altă parte. Uită-te cu ochii: cel mai probabil
               există un al doilea fişier cu acelaşi nume.

## Ce NU raportează niciodată

Punctele de intrare (`main`, `App`), testele, declaraţiile de tipuri, şi
fişierele din `_saved-for-website/` — alea sunt puse deoparte dinadins.

⚠️ După ştergeri, RULEAZĂ-L DIN NOU: ştergerea unui fişier lasă de obicei în
urmă alte orfane, care erau ţinute în viaţă doar de el. La curăţenia din
15 aug 2026 au fost nevoie de trei treceri până s-a golit lista.
"""

import os
import re
import subprocess
import sys

RADACINA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INTRARI = {"main", "App", "vite-env.d"}
PUSE_DEOPARTE = ("_saved-for-website/",)

IMPORTURI = re.compile(r"""(?:from\s+|import\s*\(\s*|require\(\s*)['"]([^'"]+)['"]""")
EXPORTURI = re.compile(
    r"export\s+(?:default\s+)?(?:async\s+)?"
    r"(?:function|const|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)"
)


def fisiere_de_cod(*directoare: str) -> list[str]:
    """Toate fişierele `.ts`/`.tsx` din directoarele date, relativ la rădăcină."""
    gasite: list[str] = []
    for director in directoare:
        for dosar, _, nume in os.walk(os.path.join(RADACINA, director)):
            for f in nume:
                if f.endswith((".ts", ".tsx")):
                    gasite.append(os.path.relpath(os.path.join(dosar, f), RADACINA))
    return sorted(gasite)


def e_test(cale: str) -> bool:
    return (
        "__tests__" in cale
        or cale.endswith((".test.ts", ".test.tsx"))
        or cale.startswith("src/test/")
    )


def cheile(cale: str) -> list[str]:
    """Cum arată fişierul ăsta scris ca specificator de import.

    `src/lib/x/index.ts` se poate cere şi ca `lib/x/index`, şi ca `lib/x`.
    """
    fara_src = cale[len("src/") :]
    for sufix in (".tsx", ".ts"):
        if fara_src.endswith(sufix):
            fara_src = fara_src[: -len(sufix)]
    if fara_src.endswith("/index"):
        return [fara_src, fara_src[: -len("/index")]]
    return [fara_src]


def fara_extensie(spec: str) -> str:
    """🟥 Unii importă cu extensie, alţii fără — `./x.tsx` şi `./x` sunt acelaşi
    fişier. Fără tăierea asta, `main.tsx` (care scrie
    `'./components/AppErrorBoundary.tsx'`) părea să nu cheme nimic."""
    for sufix in (".tsx", ".ts"):
        if spec.endswith(sufix):
            return spec[: -len(sufix)]
    return spec


def cerute_de_cineva(fisiere: list[str]) -> set[str]:
    """Toate fişierele din `src/` pe care le cere cineva, ca chei de import."""
    cerute: set[str] = set()
    for cale in fisiere:
        with open(os.path.join(RADACINA, cale), encoding="utf-8", errors="replace") as f:
            text = f.read()
        for spec in IMPORTURI.findall(text):
            if spec.startswith("@/"):
                cerute.add(fara_extensie(spec[2:]))
            elif spec.startswith("."):
                absolut = os.path.normpath(os.path.join(os.path.dirname(cale), spec))
                if absolut.startswith("src/"):
                    cerute.add(fara_extensie(absolut[len("src/") :]))
    return cerute


def numele_folosite_altundeva(cale: str) -> list[str]:
    """Ce nume exportate de fişierul ăsta mai apar în alt fişier."""
    with open(os.path.join(RADACINA, cale), encoding="utf-8", errors="replace") as f:
        nume = sorted(set(EXPORTURI.findall(f.read())))
    gasite: list[str] = []
    for n in nume:
        rezultat = subprocess.run(
            ["grep", "-rlw", "--include=*.ts", "--include=*.tsx", n, "src", "e2e"],
            cwd=RADACINA,
            capture_output=True,
            text=True,
            check=False,
        )
        if [x for x in rezultat.stdout.split() if x != cale]:
            gasite.append(n)
    return gasite


def main() -> int:
    din_src = fisiere_de_cod("src")
    toate = din_src + fisiere_de_cod("e2e")
    for config in ("vite.config.ts", "vitest.config.ts", "playwright.config.ts"):
        if os.path.exists(os.path.join(RADACINA, config)):
            toate.append(config)

    cerute = cerute_de_cineva(toate)

    morti: list[str] = []
    incerti: list[tuple[str, list[str]]] = []
    for cale in din_src:
        if e_test(cale) or cale.endswith(".d.ts"):
            continue
        if any(p in cale for p in PUSE_DEOPARTE):
            continue
        chei = cheile(cale)
        if any(k in cerute for k in chei) or chei[0] in INTRARI:
            continue
        folosite = numele_folosite_altundeva(cale)
        if folosite:
            incerti.append((cale, folosite))
        else:
            morti.append(cale)

    print(f"{len(din_src)} fişiere de cod în src/\n")
    if morti:
        print(f"🟥 {len(morti)} pe care nu le cheamă nimeni:")
        for cale in morti:
            with open(os.path.join(RADACINA, cale), encoding="utf-8") as f:
                linii = sum(1 for _ in f)
            print(f"   {cale}  ({linii} linii)")
    else:
        print("✅ niciun fişier mort")

    if incerti:
        print(f"\n⚠️  {len(incerti)} incerte — nu le cheamă nimeni pe cale, dar")
        print("   numele lor se folosesc altundeva (probabil există un omonim):")
        for cale, nume in incerti:
            print(f"   {cale}  →  {', '.join(nume[:4])}")

    if morti:
        print("\nDupă ştergere: `npm run typecheck`, `npx vitest run`, `npm run build`,")
        print("apoi RULEAZĂ SCRIPTUL DIN NOU — apar orfani noi, ţinuţi în viaţă de cei şterşi.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
