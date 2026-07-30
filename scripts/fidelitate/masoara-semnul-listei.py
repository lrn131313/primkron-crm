"""Ce semn are FIECARE listă folosită într-un draft .docx.

# De ce există

Că un semn e DEFINIT în `word/numbering.xml` nu spune care listă îl folosește:
un document definește de obicei mai multe tipare de listă deodată — cerculețul
gol („o" în Courier New), bulina plină (din Symbol), pătrățelul (Wingdings),
„%1." în trei fonturi. Scrisesem în cod, ca fapt, că „Anexa 1 și procesul-verbal
cer cerculețul gol, iar acordul GDPR bulina plină", apoi o măsurătoare
automată a contestat cu „toate listele folosesc același semn". Niciuna dintre
cele două afirmații nu era dovedită.

Dovada cere trei pași, în ordine:

    paragraf (w:numPr → numId + ilvl)  →  w:num (numId → abstractNumId)
                                       →  w:abstractNum/w:lvl[ilvl]

și abia atunci se citește `w:numFmt` (fel), `w:lvlText` (semnul) și
`w:rFonts` (litera cu care e desenat semnul).

# Cum se cheamă

    python3 scripts/fidelitate/masoara-semnul-listei.py "<draft>.docx" [alt.docx …]

Nu se folosește `defusedxml`: intrarea e un fișier local, iar poarta de mai jos
refuză orice XML cu `DOCTYPE` sau `ENTITY` (XXE + „billion laughs").
"""

import sys
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

# Semnele pe care le desenează fonturile de simboluri, ca să se citească în clar.
SEMNE = {
    "": "bulină PLINĂ (Symbol)",
    "": "pătrat plin (Wingdings)",
    "": "bifă (Wingdings)",
    "o": "cerculeț GOL (litera o)",
    "·": "punct mijlociu",
    "•": "bulină PLINĂ (•)",
    "○": "cerculeț GOL (○)",
    "▪": "pătrățel plin (▪)",
    "–": "linie (–)",
}


def incarca(z, nume):
    if nume not in z.namelist():
        return None
    date = z.read(nume)
    if b"<!DOCTYPE" in date or b"<!ENTITY" in date:
        raise SystemExit(f"{nume}: XML cu DOCTYPE/ENTITY — refuz")
    return ET.fromstring(date)


def descrie(lvl):
    """Felul, semnul și litera semnului, dintr-un `w:lvl`."""
    fmt = lvl.find(f"{W}numFmt")
    txt = lvl.find(f"{W}lvlText")
    fonts = lvl.find(f"{W}rPr/{W}rFonts")
    semn = txt.get(f"{W}val") if txt is not None else ""
    litera = fonts.get(f"{W}ascii") or fonts.get(f"{W}hAnsi") if fonts is not None else None
    return {
        "fel": fmt.get(f"{W}val") if fmt is not None else "—",
        "semn": semn,
        "citit": SEMNE.get(semn, repr(semn)),
        "litera": litera or "(moștenită)",
    }


for cale in sys.argv[1:]:
    with zipfile.ZipFile(cale) as z:
        doc = incarca(z, "word/document.xml")
        num = incarca(z, "word/numbering.xml")
    print(f"\n{'=' * 78}\n{cale.split('/')[-1]}")
    if num is None:
        print("  n-are numbering.xml — nicio listă")
        continue

    # numId → abstractNumId
    catre_tipar = {
        n.get(f"{W}numId"): n.find(f"{W}abstractNumId").get(f"{W}val")
        for n in num.findall(f"{W}num")
        if n.find(f"{W}abstractNumId") is not None
    }
    # abstractNumId → {ilvl: descriere}
    tipare = {}
    for a in num.findall(f"{W}abstractNum"):
        tipare[a.get(f"{W}abstractNumId")] = {
            lvl.get(f"{W}ilvl"): descrie(lvl) for lvl in a.findall(f"{W}lvl")
        }

    # Ce liste FOLOSEȘTE documentul, cu un exemplu de text pentru fiecare.
    folosite = Counter()
    exemple = {}
    for p in doc.iter(f"{W}p"):
        ppr = p.find(f"{W}pPr")
        if ppr is None:
            continue
        npr = ppr.find(f"{W}numPr")
        if npr is None:
            continue
        nid = npr.find(f"{W}numId")
        ilvl = npr.find(f"{W}ilvl")
        cheie = (
            nid.get(f"{W}val") if nid is not None else "?",
            ilvl.get(f"{W}val") if ilvl is not None else "0",
        )
        folosite[cheie] += 1
        if cheie not in exemple:
            exemple[cheie] = "".join(t.text or "" for t in p.iter(f"{W}t"))[:52]

    if not folosite:
        print(f"  {len(tipare)} tipare DEFINITE, dar niciun paragraf nu le folosește")
    print(f"  tipare definite: {len(tipare)} · liste chiar folosite: {len(folosite)}")
    for (nid, ilvl), n in folosite.most_common():
        tipar = tipare.get(catre_tipar.get(nid, ""), {})
        d = tipar.get(ilvl, {"fel": "?", "citit": "?", "litera": "?"})
        print(
            f"  {n:4} ¶ · numId={nid} nivel={ilvl} → {d['fel']:8} "
            f"{d['citit']:26} literă={d['litera']:14} „{exemple[(nid, ilvl)]}”"
        )
