#!/usr/bin/env python3
"""Reface fonturile pe care le tipărește PDF-ul, cu literele românești în ele.

# Ce era stricat

Fonturile din `api/_pdf/templates/shared/fonts/` erau tăieturi de 232 de semne
— exact subsetul „latin" al Google Fonts, cel care se oprește ÎNAINTE de
literele est-europene. Măsurat, în toate cele șase fișiere lipseau:

    ă  ș  ț  Ș  Ț  ş  ţ  □

Ce se întâmpla pe hârtie: fiecare cuvânt românesc era desenat de DOUĂ fonturi
diferite. „Următoarele" ieșea cu „U-r-m-t-o-a-r-e-l-e" în Montserrat și „ă" în
fontul de rezervă al sistemului. E ca și cum ai scrie un rând cu pixul și, din
zece în zece litere, ai schimba pe creion: se citește, dar se vede.

Pe serverul de la Vercel rezerva e Open Sans (vine în pachetul
`@sparticuz/chromium`, `bin/fonts.tar.br`), care ARE diacriticele — deci nu
ieșeau pătrate goale, cum s-ar fi putut crede. Ieșeau doar cu alt desen de
literă. Singurul semn care nu-l are nici Open Sans e **□** (pătratul de
bifat), folosit de patru ori în acordul GDPR: acolo chiar nu se tipărea nimic.

Două fișiere mai aveau câte o problemă proprie:

  * `NotoSans-Bold.woff2` era **bit cu bit același fișier** ca
    `NotoSans-Regular.woff2` (aceeași amprentă sha256). Adică orice text
    „îngroșat" care cădea pe Noto ieșea subțire.
  * `Montserrat-*.woff2` aveau în cartea lor de identitate numele greșit
    („Montserrat Thin"). Grosimile MĂSURATE erau însă normale (71 și 156 de
    miimi de cadran pentru linia lui „l", față de 82 și 149 la Open Sans
    400/700) — deci doar eticheta era greșită, nu desenul. Se repară oricum,
    fiindcă un nume greșit trimite pe piste false pe oricine se uită după.

# De unde vin literele noi

Din fonturile întregi instalate pe calculator, nu de pe internet — ca să fie
reproductibil și ca să nu depindem de o rețea la momentul construirii:

  * **Montserrat** (OFL) — fontul drafturilor partenerului pentru cele trei
    anexe, contractul cadru și ofertă. Sursa: `~/.local/share/fonts/`.
  * **Liberation Serif** (OFL) — pentru formularul național ITL 054, singurul
    draft cules cu **Times New Roman**. Times New Roman e al Microsoft și nu
    se poate împacheta; Liberation Serif e clona lui cu ACELEAȘI lățimi de
    literă („metric-compatible"), deci rândurile se rup în aceleași locuri.
  * **Noto Sans** (OFL) — rezerva și pagina de partajare mașină.
  * **Caveat** și **Dancing Script** (OFL) — semnăturile dactilografiate ale
    dealerului. Se aduc de pe Google Fonts fiindcă nu sunt instalate local;
    fără ele, un reprezentant pe nume „Ștefan" semna „tefan".

# Cât tăiem

Păstrăm exact intervalele `latin` + `latin-ext` ale Google Fonts (granița
testată de toată lumea, acoperă orice nume european), plus semnele de care au
nevoie documentele noastre: □ ○ ● ☐ ☒ și spațiul neîntrerupt.

Rulare:

    python3 scripts/fidelitate/construieste-fonturi.py [--verifica]

`--verifica` nu scrie nimic: doar confirmă că fișierele de pe disc au literele
românești și că nu există două identice. Așa poate fi chemat și din teste.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import sys
import urllib.request
from pathlib import Path
from typing import NamedTuple

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

RADACINA = Path(__file__).resolve().parents[2]
DESTINATIA = RADACINA / "api/_pdf/templates/shared/fonts"

# Intervalele `latin` + `latin-ext` ale Google Fonts, litera cu litera așa cum
# le publică ei. Le ținem verbatim ca să se poată compara cu sursa.
LATIN = (
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,"
    "U+0304,U+0308,U+0329,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,"
    "U+2212,U+2215,U+FEFF,U+FFFD"
)
LATIN_EXT = (
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,"
    "U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,"
    "U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"
)
# Semnele cerute de documentele noastre. □ e pătratul de bifat din GDPR (patru
# bucăți); ○/● sunt cele două feluri de bulină din drafturi (Anexa 1 le are
# goale, GDPR pline); ☐/☒ sunt rezerve pentru formulare.
SEMNE = "U+00A0,U+25A1,U+25CB,U+25CF,U+25E6,U+2610,U+2611,U+2612,U+2713,U+2714"

INTERVALE = f"{LATIN},{LATIN_EXT},{SEMNE}"

SISTEM_MONTSERRAT = Path.home() / ".local/share/fonts"
SISTEM_LIBERATION = Path("/usr/share/fonts/truetype/liberation")
SISTEM_NOTO = Path("/usr/share/fonts/truetype/noto")

# Fonturile care nu-s instalate local (semnăturile) se aduc din depozitul
# oficial Google Fonts, NU de pe `fonts.googleapis.com`.
#
# ⚠️ De ce contează distincția, măsurat: `fonts.googleapis.com` livrează fontul
# DEJA TĂIAT pe intervale, iar tăietura implicită e „latin" — exact problema de
# la care am plecat. Fișierul primit de acolo pentru Caveat n-avea `ș`, `ț`,
# `Ș`, `Ț`. Cel din depozit e întreg (753 de semne) și le are pe toate.
#
# Fișierele din depozit sunt „variabile": un singur fișier conține toate
# grosimile, de la subțire la negru, ca un buton de reglaj. Îl fixăm pe 400
# (normal) înainte de tăiere — altfel browserul ar primi butonul, nu litera.
GITHUB_FONTURI = "https://raw.githubusercontent.com/google/fonts/main"


class Sursa(NamedTuple):
    """Un font de construit: de unde vine și cum se numește la ieșire."""

    iesire: str
    cale_sistem: Path | None
    adresa: str | None
    de_ce: str
    # Fonturile de corp trebuie să știe și pătratul de bifat (□). Cele de
    # semnătură și rezerva nu — n-ajung niciodată să tipărească acordul GDPR.
    cu_patrat: bool = True


SURSE: tuple[Sursa, ...] = (
    Sursa(
        "Montserrat-Regular.woff2",
        SISTEM_MONTSERRAT / "Montserrat-Regular.ttf",
        None,
        "corpul celor 3 anexe + contract cadru + ofertă",
    ),
    Sursa("Montserrat-Bold.woff2", SISTEM_MONTSERRAT / "Montserrat-Bold.ttf", None, "îngroșările"),
    Sursa(
        "Montserrat-Italic.woff2",
        SISTEM_MONTSERRAT / "Montserrat-Italic.ttf",
        None,
        "înclinările — nu exista deloc, browserul le apleca strâmb",
    ),
    Sursa(
        "Montserrat-BoldItalic.woff2",
        SISTEM_MONTSERRAT / "Montserrat-BoldItalic.ttf",
        None,
        "«Conform cu originalul» + Cap. IX din cadru",
    ),
    Sursa(
        "LiberationSerif-Regular.woff2",
        SISTEM_LIBERATION / "LiberationSerif-Regular.ttf",
        None,
        "formularul ITL 054 — clona cu aceleași lățimi a lui Times New Roman",
    ),
    Sursa(
        "LiberationSerif-Bold.woff2",
        SISTEM_LIBERATION / "LiberationSerif-Bold.ttf",
        None,
        "valorile îngroșate de pe ITL 054",
    ),
    Sursa(
        "LiberationSerif-Italic.woff2",
        SISTEM_LIBERATION / "LiberationSerif-Italic.ttf",
        None,
        "cele 107 bucăți înclinate de pe ITL 054",
    ),
    Sursa(
        "LiberationSerif-BoldItalic.woff2",
        SISTEM_LIBERATION / "LiberationSerif-BoldItalic.ttf",
        None,
        "«Conform cu originalul» de pe ITL 054",
    ),
    Sursa(
        "NotoSans-Regular.woff2",
        SISTEM_NOTO / "NotoSans-Regular.ttf",
        None,
        "rezervă + pagina de partajare mașină",
        cu_patrat=False,
    ),
    Sursa(
        "NotoSans-Bold.woff2",
        SISTEM_NOTO / "NotoSans-Bold.ttf",
        None,
        "rezerva îngroșată — era o copie a celei subțiri",
        cu_patrat=False,
    ),
    Sursa(
        "Caveat-Regular.woff2",
        None,
        f"{GITHUB_FONTURI}/ofl/caveat/Caveat%5Bwght%5D.ttf",
        "semnătura dactilografiată a dealerului",
        cu_patrat=False,
    ),
    Sursa(
        "DancingScript-Regular.woff2",
        None,
        f"{GITHUB_FONTURI}/ofl/dancingscript/DancingScript%5Bwght%5D.ttf",
        "a doua variantă de semnătură dactilografiată",
        cu_patrat=False,
    ),
)

# Ce TREBUIE să știe fiecare font după tăiere.
OBLIGATORII = "ăâîșțĂÂÎȘȚşţ"
PATRATUL = "□"


def _descarca(adresa: str) -> bytes:
    if not adresa.startswith("https://"):
        raise RuntimeError(f"adresă neacceptată: {adresa}")
    with urllib.request.urlopen(adresa, timeout=60) as raspuns:  # noqa: S310 — https verificat
        return raspuns.read()


def _taie(brut: bytes) -> bytes:
    """Taie fontul la intervalele noastre și îl împachetează ca woff2."""
    font = TTFont(io.BytesIO(brut))
    # Un font variabil are un „buton de reglaj" al grosimii (`fvar`). Îl fixăm
    # pe 400 ca să iasă o literă normală, nu butonul.
    if "fvar" in font:
        font = instancer.instantiateVariableFont(font, {"wght": 400}, inplace=True)
    optiuni = subset.Options()
    # Doar potrivelile de literă de care are nevoie un text tipărit. Restul
    # (cifre vechi, fracții, seturi stilistice) sunt kilograme moarte în
    # fiecare PDF generat.
    optiuni.layout_features = ["ccmp", "locl", "kern", "liga", "clig", "rlig", "mark", "mkmk"]
    # Numele păstrate: familia, stilul, versiunea — ȘI cele două care poartă
    # licența OFL (13 și 14). OFL cere ca licența să călătorească odată cu
    # fontul; tăierea lor ar fi o încălcare, nu o optimizare.
    optiuni.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    # Instrucțiunile de „hinting" ocupă mult și nu folosesc la nimic aici:
    # `renderer.ts` pornește Chromium cu `--font-render-hinting=none`.
    optiuni.hinting = False
    optiuni.drop_tables += ["FFTM"]
    optiuni.notdef_outline = True
    optiuni.recalc_bounds = True
    subsetor = subset.Subsetter(options=optiuni)
    subsetor.populate(unicodes=subset.parse_unicodes(INTERVALE))
    subsetor.subset(font)
    font.flavor = "woff2"
    iesire = io.BytesIO()
    font.save(iesire)
    return iesire.getvalue()


def _lipsesc(cale: Path, cu_patrat: bool) -> list[str]:
    """Semnele obligatorii pe care fontul de pe disc NU le are."""
    tabela = set(TTFont(cale).getBestCmap())
    cerute = OBLIGATORII + (PATRATUL if cu_patrat else "")
    return [semn for semn in cerute if ord(semn) not in tabela]


def construieste() -> int:
    DESTINATIA.mkdir(parents=True, exist_ok=True)
    for sursa in SURSE:
        if sursa.cale_sistem is not None:
            if not sursa.cale_sistem.exists():
                print(f"✗ lipsește sursa {sursa.cale_sistem}", file=sys.stderr)
                return 1
            brut = sursa.cale_sistem.read_bytes()
            de_unde = str(sursa.cale_sistem)
        else:
            assert sursa.adresa is not None
            brut = _descarca(sursa.adresa)
            de_unde = "depozitul google/fonts"
        taiat = _taie(brut)
        (DESTINATIA / sursa.iesire).write_bytes(taiat)
        print(f"✓ {sursa.iesire:32} {len(taiat) // 1024:4} KB   ← {de_unde}")
    return verifica()


def verifica() -> int:
    """Poarta: literele românești există și niciun fișier nu e duplicat."""
    amprente: dict[str, str] = {}
    probleme: list[str] = []
    for sursa in SURSE:
        cale = DESTINATIA / sursa.iesire
        if not cale.exists():
            probleme.append(f"{sursa.iesire}: lipsește de pe disc")
            continue
        if lipsa := _lipsesc(cale, sursa.cu_patrat):
            probleme.append(f"{sursa.iesire}: n-are {''.join(lipsa)}")
        amprenta = hashlib.sha256(cale.read_bytes()).hexdigest()
        if geamana := amprente.get(amprenta):
            probleme.append(f"{sursa.iesire}: fișier IDENTIC cu {geamana}")
        amprente[amprenta] = sursa.iesire
    for problema in probleme:
        print(f"✗ {problema}", file=sys.stderr)
    if probleme:
        return 1
    total = sum((DESTINATIA / s.iesire).stat().st_size for s in SURSE)
    print(f"✓ {len(SURSE)} fonturi, toate cu diacritice, niciunul duplicat — {total // 1024} KB")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verifica", action="store_true", help="doar verifică, nu scrie nimic")
    argumente = parser.parse_args()
    return verifica() if argumente.verifica else construieste()


if __name__ == "__main__":
    raise SystemExit(main())
