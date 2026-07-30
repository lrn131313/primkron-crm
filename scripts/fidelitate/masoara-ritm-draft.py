"""Ritmul REAL al unui draft .docx: interlinie și goluri, cu stilurile rezolvate.

# De ce există

O citire care se uită numai la paragraf („ce scrie în `w:pPr`?") minte, fiindcă
paragraful moștenește de la STIL, iar stilul de la stilul lui, și abia la capăt
de la rețeta documentului. Ordinea pe care o urmează Word:

    docDefaults  →  stil (cu basedOn, recursiv)  →  pPr propriu

Ultimul care scrie o valoare câștigă. Cu citirea naivă am scris în cod, ca fapt,
că „84 din cele 110 paragrafe ale acordului GDPR moștenesc rețeta de plecare".
Fals: 85 din 110 sunt pe rânduri SIMPLE, fiindcă stilurile „Compact" / „BodyText"
/ „FirstParagraph" își scriu ele `w:line="240"`.

# Ce mai trebuie știut, ca să nu minți din nou

Word ADUNĂ spațiul de după al paragrafului de sus cu cel de dinainte al celui de
jos. LibreOffice ia MAXIMUL. Deci golul calculat aici e cel din Word; PDF-ul
scos cu `libreoffice --convert-to pdf` arată mai strâns. Verificat pe acordul
GDPR, pe perechile cu 9 pt + 9 pt: pe hârtia LibreOffice golul e rând + 9 pt, nu
+ 18. Când cele două nu se potrivesc, cea care decide e hârtia pe care o poți
măsura — vezi `masoara-pas-pdf.py`.

Excepția care le anulează pe amândouă: `w:contextualSpacing`, adică „nu adăuga
spațiu între paragrafe de același stil". Stilul „ListParagraph" o are, de aceea
bulinele din patru drafturi sunt lipite.

# Cum se cheamă

    python3 scripts/fidelitate/masoara-ritm-draft.py "<draft>.docx" [alt.docx …]

Nu se folosește `defusedxml`: intrarea e un fișier local, iar poarta de mai jos
refuză orice XML cu `DOCTYPE` sau `ENTITY` (XXE + „billion laughs").
"""

import sys
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def incarca(z, nume):
    date = z.read(nume)
    if b"<!DOCTYPE" in date or b"<!ENTITY" in date:
        raise SystemExit(f"{nume}: XML cu DOCTYPE/ENTITY — refuz")
    return ET.fromstring(date)


def spacing(ppr):
    """Ce scrie ACEST `pPr` despre spațiere. Nimic moștenit."""
    out = {}
    if ppr is None:
        return out
    sp = ppr.find(f"{W}spacing")
    if sp is not None:
        for a in ("after", "before", "line", "lineRule"):
            v = sp.get(f"{W}{a}")
            if v is not None:
                out[a] = v
    cs = ppr.find(f"{W}contextualSpacing")
    if cs is not None:
        out["contextual"] = cs.get(f"{W}val", "1") not in ("0", "false")
    return out


def citeste(cale):
    with zipfile.ZipFile(cale) as z:
        doc = incarca(z, "word/document.xml")
        rs = incarca(z, "word/styles.xml")

    stiluri = {s.get(f"{W}styleId"): s for s in rs.findall(f"{W}style")}
    implicit = {}
    dd = rs.find(f"{W}docDefaults")
    if dd is not None and dd.find(f"{W}pPrDefault") is not None:
        implicit = spacing(dd.find(f"{W}pPrDefault").find(f"{W}pPr"))
    stil_implicit = next(
        (
            s.get(f"{W}styleId")
            for s in stiluri.values()
            if s.get(f"{W}default") == "1" and s.get(f"{W}type") == "paragraph"
        ),
        None,
    )

    def lantul(nume):
        """Stilul, plus strămoșii lui, de la copil spre străbun."""
        lant, vazute = [], set()
        n = nume
        while n and n in stiluri and n not in vazute:
            vazute.add(n)
            lant.append(n)
            b = stiluri[n].find(f"{W}basedOn")
            n = b.get(f"{W}val") if b is not None else None
        return lant

    paragrafe = []
    for p in doc.iter(f"{W}p"):
        ppr = p.find(f"{W}pPr")
        ps = ppr.find(f"{W}pStyle") if ppr is not None else None
        nume = ps.get(f"{W}val") if ps is not None else stil_implicit
        lant = lantul(nume)
        din_stil = {}
        for n in reversed(lant):
            din_stil.update(spacing(stiluri[n].find(f"{W}pPr")))
        final = {**implicit, **din_stil, **spacing(ppr)}
        paragrafe.append(
            {
                "stil": nume,
                "lant": "→".join(lant) or "(fără stil)",
                "lista": ppr is not None and ppr.find(f"{W}numPr") is not None,
                "line": final.get("line", "—"),
                "lineRule": final.get("lineRule", "—"),
                "after": int(final.get("after", 0)) / 20,
                "before": int(final.get("before", 0)) / 20,
                "contextual": bool(final.get("contextual", False)),
                "gol": "".join(t.text or "" for t in p.iter(f"{W}t")).strip() == "",
            }
        )
    return implicit, stil_implicit, paragrafe


for cale in sys.argv[1:]:
    implicit, stil_implicit, paragrafe = citeste(cale)
    print(f"\n{'=' * 78}\n{cale.split('/')[-1]}  —  {len(paragrafe)} paragrafe")
    print(f"  rețeta de plecare (docDefaults): {implicit}")
    print(f"  stilul implicit de paragraf:     {stil_implicit}")

    # 1. Interlinia, pe lanț de stiluri.
    c = Counter(
        (p["lista"] and "LISTĂ" or "text ", p["lant"], f"{p['line']}/{p['lineRule']}")
        for p in paragrafe
    )
    print("\n  INTERLINIE (240 = simplu, 276 = multiplu 1,15)")
    print(f"  {'fel':6} | {'lanț de stiluri':34} | interlinie | câte")
    for (fel, lant, linie), n in c.most_common():
        print(f"  {fel:6} | {lant:34} | {linie:10} | {n}")

    # 2. Golul dintre vecini, pe felul perechii. Se sar paragrafele goale:
    #    ele sunt rânduri albe puse anume, nu spațiere.
    goluri = Counter()
    for a, b in zip(paragrafe, paragrafe[1:]):
        if a["gol"] or b["gol"]:
            continue
        acelasi = a["stil"] == b["stil"]
        gol = 0.0 if ((a["contextual"] or b["contextual"]) and acelasi) else a["after"] + b["before"]
        fel = ("listă" if a["lista"] else "text") + "→" + ("listă" if b["lista"] else "text")
        goluri[(fel, round(gol, 2))] += 1
    print("\n  GOLUL DINTRE VECINI (cum îl calculează Word: după + înainte)")
    for (fel, gol), n in sorted(goluri.items(), key=lambda x: -x[1]):
        print(f"  {n:4} × {fel:13} {gol} pt")
