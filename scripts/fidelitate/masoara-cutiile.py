"""Cutiile plutitoare ale unui draft .docx: unde stau, cât sunt de mari, ce scrie în ele.

# De ce există

Formularul ITL 054 e un tipizat: o parte din el nu curge cu textul, ci stă în
cutii așezate anume pe foaie (casetele A și B ale organului fiscal, antetul
„Anexa nr. 2 / Model 2016 ITL 054", cartușul REMTII, „Original / Copie"…).
Textul curgător le ignoră, deci un act tipărit fără ele arată altfel decât
formularul de la ghișeu.

# Cele două capcane, măsurate

1. **Fiecare cutie e scrisă de DOUĂ ori** în OOXML: o dată în `mc:Choice`
   (desenul modern) și o dată în `mc:Fallback` (varianta VML, pentru Word 2007).
   Numărate naiv, 13 cutii par 26.
2. Poziția se citește din ancora desenului (`wp:anchor`), în EMU
   (914400 EMU = 1 inch = 25,4 mm), și e RELATIVĂ la ce spune `relativeFrom`:
   pagină, margine sau coloană. Fără asta, cifrele par absolute și nu sunt.

# Cum se cheamă

    python3 scripts/fidelitate/masoara-cutiile.py "<draft>.docx"

Nu se folosește `defusedxml`: intrarea e un fișier local, iar poarta de mai jos
refuză orice XML cu `DOCTYPE` sau `ENTITY` (XXE + „billion laughs").
"""

import sys
import xml.etree.ElementTree as ET
import zipfile

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
WP = "{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}"
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
MC = "{http://schemas.openxmlformats.org/markup-compatibility/2006}"

EMU_PE_MM = 36000  # 914400 EMU / 25,4 mm


def incarca(z, nume):
    date = z.read(nume)
    if b"<!DOCTYPE" in date or b"<!ENTITY" in date:
        raise SystemExit(f"{nume}: XML cu DOCTYPE/ENTITY — refuz")
    return ET.fromstring(date)


def mm(emu):
    return round(int(emu) / EMU_PE_MM, 1)


def textul(nod):
    """Tot textul dintr-un subarbore, paragraf cu paragraf."""
    randuri = []
    for p in nod.iter(f"{W}p"):
        t = "".join(x.text or "" for x in p.iter(f"{W}t")).strip()
        if t:
            randuri.append(t)
    return randuri


def cutiile(rad):
    """Ancorele de desen, sărind peste `mc:Fallback` (fiecare cutie scrisă de 2 ori)."""
    fallback_ids = set()
    for fb in rad.iter(f"{MC}Fallback"):
        for el in fb.iter():
            fallback_ids.add(id(el))

    gasite = []
    for anchor in rad.iter(f"{WP}anchor"):
        if id(anchor) in fallback_ids:
            continue
        poz = {}
        for eticheta, cheie in ((f"{WP}positionH", "x"), (f"{WP}positionV", "y")):
            el = anchor.find(eticheta)
            if el is None:
                continue
            off = el.find(f"{WP}posOffset")
            ali = el.find(f"{WP}align")
            poz[cheie] = (
                f"{mm(off.text)} mm"
                if off is not None and off.text
                else (ali.text if ali is not None else "?")
            )
            poz[f"{cheie}_fata_de"] = el.get("relativeFrom", "?")
        ext = anchor.find(f"{WP}extent")
        latime = mm(ext.get("cx")) if ext is not None else None
        inaltime = mm(ext.get("cy")) if ext is not None else None
        randuri = textul(anchor)
        gasite.append(
            {
                "x": poz.get("x"),
                "x_fata_de": poz.get("x_fata_de"),
                "y": poz.get("y"),
                "y_fata_de": poz.get("y_fata_de"),
                "latime": latime,
                "inaltime": inaltime,
                "randuri": randuri,
            }
        )
    return gasite


for cale in sys.argv[1:]:
    with zipfile.ZipFile(cale) as z:
        doc = incarca(z, "word/document.xml")
    lista = cutiile(doc)
    print(f"\n{'=' * 78}\n{cale.split('/')[-1]} — {len(lista)} cutii plutitoare")
    for i, c in enumerate(lista, 1):
        print(
            f"\n[{i:2}] x={c['x']} (față de {c['x_fata_de']})  "
            f"y={c['y']} (față de {c['y_fata_de']})  "
            f"{c['latime']}×{c['inaltime']} mm"
        )
        for r in c["randuri"][:6]:
            print(f"      „{r[:74]}”")
        if len(c["randuri"]) > 6:
            print(f"      … încă {len(c['randuri']) - 6} rânduri")
