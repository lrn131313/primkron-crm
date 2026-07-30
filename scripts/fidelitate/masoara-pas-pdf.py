"""Pasul dintre două rânduri de LISTĂ, luat direct din hârtie.

Histograma pe tot documentul amestecă rânduri de text, titluri și buline. Aici
se aleg NUMAI rândurile de listă — cele care încep la retragerea listei — și se
măsoară pasul dintre două buline vecine.

Rândul de listă se recunoaște după x: bulinele stau retrase față de textul
obișnuit. Se ia x-ul cel mai frecvent al primelor rânduri și cel imediat mai
la dreapta.
"""

import re
import subprocess
import sys
from collections import Counter


def linii(cale):
    xml = subprocess.run(
        ["pdftohtml", "-xml", "-i", "-stdout", cale],
        capture_output=True, text=True, check=True,
    ).stdout
    info = subprocess.run(["pdfinfo", cale], capture_output=True, text=True, check=True).stdout
    inalt_pt = float(re.search(r"Page size:\s+([\d.]+) x ([\d.]+) pts", info).group(2))
    pagini, pag, inalt_px = [], None, None
    for l in xml.split("\n"):
        m = re.search(r'<page number="(\d+)" position="\w+" top="\d+" left="\d+" height="(\d+)"', l)
        if m:
            pag = []
            pagini.append(pag)
            inalt_px = int(m.group(2))
        t = re.search(r'<text top="(\d+)" left="(\d+)" width="(\d+)" height="(\d+)" font="(\d+)">(.*)', l)
        if t and pag is not None:
            txt = re.sub(r"<[^>]+>", "", t.group(6)).strip()
            if txt:
                pag.append({"top": int(t.group(1)), "left": int(t.group(2)), "text": txt})
    mm = (inalt_pt * 25.4 / 72) / inalt_px
    return pagini, mm


for cale, eticheta in zip(sys.argv[1::2], sys.argv[2::2]):
    pagini, mm = linii(cale)
    # Rândurile, unul pe „top", cu cel mai din stânga x al rândului.
    stangi = Counter()
    randuri_pe_pagina = []
    for pag in pagini:
        d = {}
        for r in pag:
            if r["top"] not in d or r["left"] < d[r["top"]]["left"]:
                d[r["top"]] = r
        randuri = sorted(d.values(), key=lambda r: r["top"])
        randuri_pe_pagina.append(randuri)
        for r in randuri:
            stangi[r["left"]] += 1
    marginea = min(stangi)
    print(f"\n=== {eticheta}   1px = {mm:.4f} mm")
    print("   x-uri de start (px→mm față de margine): " + "  ".join(
        f"{x}({round((x - marginea) * mm, 1)}mm)×{n}" for x, n in stangi.most_common(5)
    ))
    # Bulinele: rândurile care NU încep la marginea textului.
    pasi_lista, pasi_text = Counter(), Counter()
    for randuri in randuri_pe_pagina:
        for a, b in zip(randuri, randuri[1:]):
            d = round((b["top"] - a["top"]) * mm * 20) / 20
            if not (1 < d < 20):
                continue
            retras_a = (a["left"] - marginea) * mm > 2
            retras_b = (b["left"] - marginea) * mm > 2
            (pasi_lista if retras_a and retras_b else pasi_text)[d] += 1
    print("   pas listă→listă:  " + "  ".join(f"{p}mm×{n}" for p, n in pasi_lista.most_common(5)))
    print("   pas restul:       " + "  ".join(f"{p}mm×{n}" for p, n in pasi_text.most_common(5)))
