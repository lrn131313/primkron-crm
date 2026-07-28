#!/usr/bin/env python3
"""Scoate din drafturile partenerului identitățile care NU au voie în șabloane.

# Ce problemă rezolvă

Șabloanele de documente sunt GLOBALE: `scripts/seed-default-templates.ts` le
scrie cu `dealership_id: null`, deci un singur nume de firmă sau CNP betonat
acolo se tipărește pe actele TUTUROR dealerilor. E ca și cum ai scrie adresa
vecinului cu pixul pe formularele din tot orașul.

Iar drafturile partenerului sunt pline de asemenea date: numele lui de firmă
(în 5 scrieri diferite), CUI-ul, telefonul, adresele de email, două serii de
șasiu — și **un CNP românesc valid, al unui om real** (`2970108132805`, în
„Draft Contract Cadru"; cifra de control se verifică: iese 5, exact cum e
scris).

⚠️ Citirea se face PE PARAGRAFE, nu pe tot fișierul deodată. Nu e un moft:
dacă ștergi etichetele din tot XML-ul și lipești ce rămâne, cifre din
elemente vecine se lipesc și fabrică numere care nu există nicăieri pe
hârtie. Așa a apărut, la o primă măsurătoare, un „al doilea CNP" în
formularul național — nu exista; erau fragmente din titlu lipite de un număr
de pagină.

Capcana e că munca de fidelitate *premiază* greșeala: cu cât copiezi mai
fidel din draft, cu atât e mai tentant să lași CUI-ul acolo, fiindcă „așa
scrie în original". De aceea lista de interziceri se derivă MECANIC din
drafturi, nu se scrie de mână — o listă bătută la tastatură ratează exact ce
ratează listele bătute la tastatură.

# Ce anume extrage

Doar rulele EVIDENȚIATE (galben/roșu) — convenția partenerului: ce e colorat
e o rubrică a aplicației, deci valoarea de acolo e un exemplu, nu text de
contract. Dintre ele păstrăm doar ce ARATĂ a identitate (are cifre, e un
CUI/IBAN/telefon/email, sau e un nume de firmă cu SRL/SA/PFA). Un cuvânt
obișnuit ca „Data" e evidențiat, dar ar produce alarme false — nu intră.

# Cum se rulează

    python3 scripts/fidelitate/extrage-literali.py

Scrie `src/templates/defaults/__tests__/literali-interzisi.json`, care se
COMITE. Drafturile NU se comit niciodată: conțin CNP-ul unui om real, iar
`.gitignore` nu acoperă `*.docx`.
"""

from __future__ import annotations

import json
import os
import re
import sys
import zipfile
from xml.etree import ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

DOSAR_DRAFTURI = os.environ.get(
    "PRIMKRON_DRAFTURI", "/home/lrn/Desktop/PRIMKRON DOCUMENTS"
)
IESIRE = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "src",
    "templates",
    "defaults",
    "__tests__",
    "literali-interzisi.json",
)

# ── Ce înseamnă „identitatea cuiva anume" ────────────────────────────────
#
# ⚠️ NU ne luăm după evidențierea galbenă, deși e convenția partenerului
# pentru „aici e o rubrică". Măsurat pe cele 6 drafturi: acordul GDPR are
# ZERO zone galbene, iar în Contractul Cadru preambulul cu CUI-ul, IBAN-ul și
# telefonul firmei **nu e marcat deloc**. Adică exact identitățile cele mai
# periculoase scapă printre degete. Deci căutăm în TOT textul, după FORMĂ.
#
# Fiecare tipar prinde exact bucata care identifică, nu propoziția din jur —
# o listă de interziceri e utilă doar dacă e precisă.
TIPARE: dict[str, re.Pattern[str]] = {
    "cod fiscal": re.compile(r"\bRO\s?\d{6,10}\b"),
    "IBAN": re.compile(r"\bRO\d{2}[A-Z]{4}[A-Z0-9]{16}\b"),
    "telefon": re.compile(r"\b0[237]\d{8}\b"),
    "email": re.compile(r"[\w.+-]+@[\w-]+\.[\w]{2,}"),
    "reg. comerțului": re.compile(r"\bJ\d{2}/\d+/\d{4}\b"),
    # 13 cifre cu o dată calendaristică la mijloc. NU verificăm cifra de
    # control: un CNP scris greșit e tot datele cuiva, și tot n-are ce căuta
    # betonat într-un șablon. Verificarea ar face poarta mai îngustă fără să
    # o facă mai deșteaptă.
    "CNP": re.compile(r"[1-8]\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{6}"),
    "serie de șasiu": re.compile(r"\b[A-HJ-NPR-Z0-9]{17}\b"),
    # Nume de firmă: până la 4 cuvinte cu majusculă înaintea formei juridice.
    "nume de firmă": re.compile(
        r"\b(?:[A-ZĂÂÎȘȚ][\wĂÂÎȘȚăâîșț&.-]*\s+){1,4}(?:S\.?R\.?L|S\.?A|P\.?F\.?A)\b\.?"
    ),
    # Serii de acte și numere de înmatriculare: orice token care duce cel
    # puțin 6 cifre la un loc. Prinde „CT1032799", „1727780". Un preț n-are
    # 6 cifre lipite (21.900 are punct), un an are 4.
    "număr de act": re.compile(r"\b[A-Z]{0,3}\d{6,}\b"),
}


def identitati_din(text: str) -> set[str]:
    """Toate bucățile din text care identifică o firmă, un om sau o mașină."""
    gasite: set[str] = set()
    for tipar in TIPARE.values():
        for m in tipar.finditer(text):
            bucata = m.group(0).strip(" .,;:")
            if len(bucata) >= 5:
                gasite.add(bucata)
    return gasite


def fara_dtd(xml: bytes) -> bytes:
    """Refuză XML-ul care își aduce propriile definiții de entități.

    Un .docx e o arhivă venită din afară — de la partener, prin email. Un XML
    cu `<!DOCTYPE …>` poate cere parserului să citească `/etc/passwd` (atac
    „XXE") sau să umfle o entitate până consumă toată memoria („billion
    laughs"). `defusedxml` ar rezolva asta, dar nu e instalat și n-am de gând
    să adaug o dependență pentru un script care rulează la mine pe calculator.

    Documentele Word normale NU au DOCTYPE. Deci refuzul e gratuit: nu strică
    niciun fișier legitim și taie ambele atacuri din rădăcină, înainte ca
    parserul să apuce să se uite la conținut.
    """
    inceput = xml[:2048].lstrip()
    if b"<!DOCTYPE" in inceput or b"<!ENTITY" in xml[:8192]:
        raise ValueError(
            "XML cu DOCTYPE/ENTITY — un .docx normal n-are așa ceva. Refuz să-l citesc."
        )
    return xml


def text_pe_paragrafe(xml: bytes) -> list[str]:
    """Textul documentului, un rând per paragraf.

    Word sparge o frază în zeci de „rule" la fiecare corectură ortografică, așa
    că un CNP poate sta tăiat în trei bucăți. Le lipim la loc în interiorul
    paragrafului — dar NU peste paragrafe, ca să nu fabricăm din două numere
    vecine un al treilea care nu există.
    """
    radacina = ET.fromstring(fara_dtd(xml))
    randuri: list[str] = []
    for par in radacina.iter(f"{W}p"):
        randuri.append("".join(t.text or "" for t in par.iter(f"{W}t")))
    return randuri


def main() -> int:
    if not os.path.isdir(DOSAR_DRAFTURI):
        print(f"Nu găsesc dosarul cu drafturi: {DOSAR_DRAFTURI}", file=sys.stderr)
        return 1

    fisiere = sorted(
        f for f in os.listdir(DOSAR_DRAFTURI) if f.endswith(".docx") and not f.startswith(".")
    )
    if not fisiere:
        print(f"Niciun .docx în {DOSAR_DRAFTURI}", file=sys.stderr)
        return 1

    interzisi: set[str] = set()
    raport: list[str] = []
    for nume in fisiere:
        cale = os.path.join(DOSAR_DRAFTURI, nume)
        with zipfile.ZipFile(cale) as z:
            parti = [n for n in z.namelist() if re.fullmatch(r"word/(document|header\d*|footer\d*)\.xml", n)]
            paragrafe: list[str] = []
            for parte in sorted(parti):
                paragrafe += text_pe_paragrafe(z.read(parte))
        identitati: set[str] = set()
        for rand in paragrafe:
            identitati |= identitati_din(rand)
        interzisi |= identitati
        raport.append(
            f"  {nume[:52]:<52} {len(paragrafe):>4} paragrafe → {len(identitati):>3} identități"
        )

    # O prăbușire a numărului de zone marcate înseamnă că unealta partenerului
    # s-a schimbat, nu că draftul e curat. Mai bine ne oprim decât să scriem un
    # gol peste o listă bună.
    if not interzisi:
        print(
            "ZERO identități extrase. Ori drafturile s-au schimbat radical, ori\n"
            "evidențierile ies acum în alt fel. NU suprascriu lista existentă.",
            file=sys.stderr,
        )
        return 1

    lista = sorted(interzisi)
    with open(IESIRE, "w", encoding="utf8") as f:
        json.dump(lista, f, ensure_ascii=False, indent=2)
        f.write("\n")

    print("\n".join(raport))
    print(f"\n{len(lista)} identități scrise în {IESIRE}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
