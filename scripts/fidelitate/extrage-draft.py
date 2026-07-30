#!/usr/bin/env python3
"""Face „poza canonică" a unui draft .docx: rândurile așa cum se văd pe hârtie.

# Ce problemă rezolvă

Cerința utilizatorului (29 iulie 2026) e „1:1 cu documentele din folder, fără
nicio diferență vizuală, inclusiv aliniate, puncte". Ca să poți verifica asta
îți trebuie o măsurătoare, nu o părere: două oameni care se uită la aceeași
pagină numără altfel rândurile goale, iar îngroșarea moștenită dintr-un stil
NU se vede cu ochiul liber — niciodată.

Poza e lista rândurilor: pentru fiecare rând, bucățile de text cu formatarea
lor (îngroșat / înclinat / subliniat), alinierea, aliniatul, semnul de listă
sau numărul, și câte rânduri goale îl preced. Ce iese de aici se compară cu
șablonul nostru din `src/templates/defaults/`.

# Patru capcane, fiecare cu un mod concret de a minți

**a) Word sparge textul în bucăți fără sens.** La fiecare corectură
ortografică taie o „rulă" (run = o bucată de text cu aceeași formatare) în
două. În Contractul Cadru sunt 1086 de rule brute, dar pe hârtie se văd ~150
de bucăți. Fără unirea rulelor vecine care arată la fel, raportezi sute de
diferențe fantomă. Deci unim.

**b) Înclinarea poate veni dintr-un stil, nu din butonul de italic.** Art. 8.2
din Contractul Cadru e înclinat prin stilul de caracter „Emphasis"
(`word/styles.xml`), nu prin `<w:i/>` pe rulă. Cine se uită doar la
formatarea directă vede 3 bucăți înclinate; cine rezolvă stilurile vede 24.
Asta e clasa de greșeală care a scăpat de fiecare dată. Scriptul măsoară
AMBELE numere și le tipărește unul lângă altul, tocmai ca să se vadă că
rezolvarea chiar funcționează.

**c) Modificările urmărite (track changes) păstrează și textul vechi.** Dacă
draftul are `w:ins` / `w:del`, XML-ul conține și ce s-a șters. O comparație
peste așa ceva raportează diferențe inventate. Refuzăm fișierul.

**d) XML cu DOCTYPE/ENTITY.** Fișierele vin din afară, prin email. Un XML
care își aduce propriile entități poate cere parserului `/etc/passwd` (atac
„XXE") sau se poate umfla până consumă memoria („billion laughs"). Un .docx
normal n-are DOCTYPE, deci refuzul e gratuit. Aceeași poartă ca în
`extrage-literali.py`.

# Trei capcane pe care le-am găsit măsurând, nu citind documentația

**Cutiile de text se numără de două ori.** Formularul ITL 054 (CVC Național)
își ține cartușele oficiale, notele 1)–6) și blocul „Copie 1 – 4" în cutii
plutitoare (`mc:AlternateContent`). Fiecare cutie e scrisă de DOUĂ ori în
fișier: o dată modern (`mc:Choice`) și o dată pentru Word vechi
(`mc:Fallback`). Măsurat: 22 de cutii în fișier = 11 reale × 2. Citim doar
`mc:Choice`.

**Câmpul de hyperlink își ascunde adresa în `w:instrText`.** În acordul GDPR,
căutarea naivă după „w:ins" dă 3 potriviri — sunt `<w:instrText>`, nu
inserări urmărite. De aceea verificarea de track-changes se face pe ELEMENTE
parsate, nu pe șirul de caractere. Iar `w:instrText` nu se tipărește pe
hârtie, deci nu intră în poză.

**Citirea se face PE PARAGRAFE.** Dacă ștergi etichetele din tot XML-ul și
lipești ce rămâne, cifre din elemente vecine se lipesc și fabrică valori care
nu există pe hârtie — așa a apărut, la o măsurătoare anterioară, un „CNP"
inexistent în formularul național.

# Ce NU intră în repo

Drafturile conțin datele unei firme reale și **CNP-ul valid al unui om real**.
Poza se comite, drafturile nu. Deci:

- zonele evidențiate de partener (galben = „aici se completează din
  aplicație") devin `«»` — marcaj de câmp, fără valoare;
- orice altă identitate (CUI, IBAN, telefon, email, nr. reg. com., CNP, serie
  de șasiu, nume de firmă, numere de act) se ascunde tot cu `«»`, folosind
  EXACT tiparele din `extrage-literali.py` — importate, nu copiate, ca să nu
  existe două liste care o iau în direcții diferite. Căutarea se face și pe
  textul fără spații, altfel „RO61 BTRL RONC RT0C Q716 1901" trece nevăzut;
- la sfârșit, `verifica_curatenia()` refuză să scrie poza dacă a supraviețuit
  ceva din `literali-interzisi.json` — aceeași verificare pe care o face
  `antibetonare.test.ts` peste șabloane.

🟥 **Poarta NU e completă, și n-are cum să fie.** Un tipar poate recunoaște un
CNP fiindcă un CNP arată altfel decât un cuvânt. Nu poate recunoaște NUMELE
unui om, o stradă sau un site: „Ionut Alexandru UDDREA", „Brasov, str.
Buzesti, nr. 11" și „www.hardtech.ro" arată exact ca text obișnuit de
contract. Măsurat, ele rămân în poze. Închiderea lor cere tipare noi în
`extrage-literali.py` și regenerarea listei — decizie de luat conștient, nu
un lucru pe care scriptul ăsta îl poate rezolva singur.

# Cum se rulează

    python3 scripts/fidelitate/extrage-draft.py

Scrie `src/templates/defaults/__tests__/poze/<tip>.json`, câte una pentru
fiecare din cele 6 drafturi. `test_drive` n-are draft de la partener.
"""

from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import re
import subprocess
import sys
import zipfile
from typing import Any
from xml.etree import ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
MC = "{http://schemas.openxmlformats.org/markup-compatibility/2006}"

RADACINA = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DOSAR_DRAFTURI = os.environ.get("PRIMKRON_DRAFTURI", "/home/lrn/Desktop/PRIMKRON DOCUMENTS")
DOSAR_POZE = os.path.join(RADACINA, "src", "templates", "defaults", "__tests__", "poze")

# Numele fișierului nu spune slug-ul șablonului, deci harta se scrie o dată,
# aici. Un .docx necunoscut în dosar OPREȘTE scriptul: mai bine o eroare
# zgomotoasă decât o poză lipsă pe care n-o observă nimeni.
DRAFT_PENTRU_TIP: dict[str, str] = {
    "Oferta autorulat-PHASE1DONE.docx": "oferta",
    "Draft Contract Cadru - Autoturism rulat.docx": "cvc_cadru",
    "Draft - Anexa 1 - Specificatie.docx": "anexa_spec",
    "Draft - Anexa 2 - Acord Prelucrare Date - GDPR.docx": "gdpr",
    "Draft - Anexa 3 - Proces Verbal Predare Primire auto rulat P.F.docx": "pvr",
    "Draft - CVC Cadru National.docx": "cvc_national",
}

MARCAJ_CAMP = "«»"

# Elemente care înseamnă „documentul are modificări urmărite". Oricare dintre
# ele înseamnă că XML-ul mai conține și o versiune veche a textului.
URME_DE_REVIZIE = {
    f"{W}ins",
    f"{W}del",
    f"{W}delText",
    f"{W}moveFrom",
    f"{W}moveTo",
    f"{W}pPrChange",
    f"{W}rPrChange",
    f"{W}tblPrChange",
    f"{W}tcPrChange",
    f"{W}sectPrChange",
}

# Bulinele Word se scriu ca un caracter din zona privată a fontului: „•" din
# Symbol e F0B7. Traducem doar ce e verificat; restul rămâne cu fontul lângă
# el, ca să nu inventăm un semn care nu se tipărește așa.
BULINE_CUNOSCUTE = {
    ("Symbol", "\uf0b7"): "•",
    ("Wingdings", "\uf0a7"): "▪",
    ("Wingdings", "\uf0fc"): "✔",
    ("Courier New", "o"): "o",
}


# ── Porți de siguranță ───────────────────────────────────────────────────


def fara_dtd(xml: bytes) -> bytes:
    """Refuză XML-ul care își aduce propriile definiții de entități.

    Aceeași poartă ca în `extrage-literali.py`, din același motiv: un .docx e
    o arhivă venită prin email, iar un `<!DOCTYPE …>` deschide XXE și
    „billion laughs". Documentele Word normale n-au așa ceva, deci refuzul nu
    strică niciun fișier legitim.
    """
    if b"<!DOCTYPE" in xml[:2048].lstrip() or b"<!ENTITY" in xml[:8192]:
        raise ValueError(
            "XML cu DOCTYPE/ENTITY — un .docx normal n-are așa ceva. Refuz să-l citesc."
        )
    return xml


def refuza_reviziile(radacina: ET.Element, nume: str) -> None:
    """Oprește-te dacă draftul are modificări urmărite.

    Verificarea se face pe ELEMENTE, nu pe text: căutarea de șiruri după
    „w:ins" dă potriviri false pe `<w:instrText>` (codul unui hyperlink) — s-a
    întâmplat pe acordul GDPR, 3 potriviri, toate false.
    """
    for el in radacina.iter():
        if el.tag in URME_DE_REVIZIE:
            eticheta = el.tag.replace(W, "w:")
            raise ValueError(
                f"{nume} are modificări urmărite ({eticheta}). XML-ul conține și textul\n"
                "vechi, deci poza ar amesteca două versiuni și comparația ar raporta\n"
                "diferențe inventate. Acceptă/respinge modificările în Word și reia."
            )


# ── Ascunderea identităților ─────────────────────────────────────────────


def _tipare_de_identitate() -> dict[str, re.Pattern[str]]:
    """Ia tiparele din `extrage-literali.py` — importate, nu copiate.

    Două liste scrise separat o iau, mai devreme sau mai târziu, în direcții
    diferite. Proiectul a plătit deja de mai multe ori pentru liste bătute la
    tastatură; numele fișierului are o cratimă, deci importul normal nu merge
    și îl încărcăm după cale.
    """
    cale = os.path.join(os.path.dirname(os.path.abspath(__file__)), "extrage-literali.py")
    spec = importlib.util.spec_from_file_location("extrage_literali", cale)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Nu pot încărca {cale}")
    modul = importlib.util.module_from_spec(spec)
    # Fără pasul ăsta, Python lasă un `scripts/fidelitate/__pycache__/` după
    # fiecare rulare, iar `.gitignore` nu-l acoperă — adică gunoi în `git
    # status` de fiecare dată.
    scria_bytecode = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec.loader.exec_module(modul)
    finally:
        sys.dont_write_bytecode = scria_bytecode
    return modul.TIPARE


TIPARE_IDENTITATE = _tipare_de_identitate()


def _fara_ultima_granita(tipar: re.Pattern[str]) -> re.Pattern[str]:
    r"""Aceleași tipare, dar fără ultimul `\b` — pentru textul fără spații.

    Partenerul scrie IBAN-ul cu spații: „RO61 BTRL RONC RT0C Q716 1901".
    Lipind textul, iese „…RT0CQ7161901deschisla…", iar `\b`-ul de la coadă
    cere după el un semn de punctuație, nu litera lui „deschis" — deci tiparul
    nu se potrivește și IBAN-ul ar ajunge în repo.

    Tăierea granței face tiparele mai lacome, deci am MĂSURAT-o pe toate cele
    6 drafturi: o singură potrivire nouă în total, exact IBAN-ul. Zero text
    legitim înghițit. Tăiem doar ULTIMA granță, nu toate: cea de la început
    ține ancorat unde poate să înceapă potrivirea.
    """
    sursa = tipar.pattern
    taietura = sursa.rfind(r"\b")
    if taietura < 0:
        return tipar
    return re.compile(sursa[:taietura] + sursa[taietura + 2 :])


TIPARE_COMPACTE = {k: _fara_ultima_granita(v) for k, v in TIPARE_IDENTITATE.items()}


def _literali_interzisi() -> list[str]:
    """Lista deja generată de `extrage-literali.py` și comisă în repo.

    E a doua plasă, sub tipare: același fișier pe care îl folosește
    `antibetonare.test.ts`. Dacă cineva adaugă un tipar acolo, poza se
    curăță și ea, fără să fie nevoie de vreo modificare aici.
    """
    cale = os.path.join(
        RADACINA, "src", "templates", "defaults", "__tests__", "literali-interzisi.json"
    )
    with open(cale, encoding="utf8") as f:
        lista: list[str] = json.load(f)
    return sorted(lista, key=len, reverse=True)


LITERALI_INTERZISI = _literali_interzisi()


def _zone_de_ascuns(text: str) -> list[tuple[int, int]]:
    """Intervalele din text care identifică o firmă, un om sau o mașină.

    Căutăm de trei ori: pe textul așa cum e, pe textul cu spațiile scoase
    (prinde valorile scrise cu spații), și după literalii deja cunoscuți.
    """
    zone: list[tuple[int, int]] = []

    compact_chars: list[str] = []
    harta: list[int] = []
    for i, ch in enumerate(text):
        if not ch.isspace():
            compact_chars.append(ch)
            harta.append(i)
    compact = "".join(compact_chars)

    for nume, tipar in TIPARE_IDENTITATE.items():
        for m in tipar.finditer(text):
            if len(m.group(0).strip(" .,;:")) >= 5:
                zone.append((m.start(), m.end()))
        for m in TIPARE_COMPACTE[nume].finditer(compact):
            if m.end() - m.start() < 5:
                continue
            zone.append((harta[m.start()], harta[m.end() - 1] + 1))

    for literal in LITERALI_INTERZISI:
        pornire = 0
        while (gasit := text.find(literal, pornire)) >= 0:
            zone.append((gasit, gasit + len(literal)))
            pornire = gasit + len(literal)

    if not zone:
        return []
    zone.sort()
    unite = [zone[0]]
    for inceput, sfarsit in zone[1:]:
        if inceput <= unite[-1][1]:
            unite[-1] = (unite[-1][0], max(unite[-1][1], sfarsit))
        else:
            unite.append((inceput, sfarsit))
    return unite


def ascunde_identitati(text: str) -> tuple[str, int]:
    """Înlocuiește cu «» tot ce identifică pe cineva anume."""
    zone = _zone_de_ascuns(text)
    if not zone:
        return text, 0
    bucati: list[str] = []
    ultim = 0
    for inceput, sfarsit in zone:
        bucati.append(text[ultim:inceput])
        bucati.append(MARCAJ_CAMP)
        ultim = sfarsit
    bucati.append(text[ultim:])
    return "".join(bucati), len(zone)


# ── Stiluri ──────────────────────────────────────────────────────────────


def _comutator(el: ET.Element | None) -> bool | None:
    """Citește o proprietate de tip da/nu (`<w:b/>`, `<w:b w:val="0"/>`)."""
    if el is None:
        return None
    val = el.get(f"{W}val")
    if val is None:
        return True
    return val not in ("0", "false", "off")


def _proprietati_rula(rpr: ET.Element | None) -> dict[str, Any]:
    """Îngroșarea/înclinarea/sublinierea/evidențierea dintr-un `<w:rPr>`."""
    if rpr is None:
        return {}
    gasite: dict[str, Any] = {}
    ingrosat = _comutator(rpr.find(f"{W}b"))
    if ingrosat is not None:
        gasite["b"] = ingrosat
    inclinat = _comutator(rpr.find(f"{W}i"))
    if inclinat is not None:
        gasite["i"] = inclinat
    subliniat = rpr.find(f"{W}u")
    if subliniat is not None:
        gasite["u"] = subliniat.get(f"{W}val") not in ("none", "0", "false")
    # Ridicat/coborât. Pe formularul ITL 054 sunt 30 de rule ridicate — chiar
    # trimiterile la notele 1)–6). Fără ele, poza ar scrie „REMTII1)" ca text
    # obișnuit și ar ascunde o diferență care se vede pe hârtie.
    inaltime = rpr.find(f"{W}vertAlign")
    if inaltime is not None:
        valoare = inaltime.get(f"{W}val")
        gasite["sus"] = valoare == "superscript"
        gasite["jos"] = valoare == "subscript"
    evidentiat = rpr.find(f"{W}highlight")
    if evidentiat is not None:
        val = evidentiat.get(f"{W}val")
        gasite["camp"] = val not in (None, "none")
    culoare = rpr.find(f"{W}color")
    if culoare is not None:
        gasite["culoare"] = culoare.get(f"{W}val")
    return gasite


class Stiluri:
    """Rezolvă lanțurile de stiluri din `word/styles.xml`.

    Un stil poate fi „bazat pe" altul (`w:basedOn`), deci înclinarea poate
    veni de la doi părinți mai sus. Ochiul nu urcă lanțul; scriptul da.
    """

    def __init__(self, xml: bytes | None) -> None:
        self.implicit_rula: dict[str, Any] = {}
        self._definitii: dict[str, dict[str, Any]] = {}
        self._memo: dict[str, dict[str, Any]] = {}
        if xml is None:
            return
        radacina = ET.fromstring(fara_dtd(xml))
        implicite = radacina.find(f"{W}docDefaults/{W}rPrDefault/{W}rPr")
        self.implicit_rula = _proprietati_rula(implicite)
        for stil in radacina.findall(f"{W}style"):
            ident = stil.get(f"{W}styleId")
            if ident is None:
                continue
            bazat = stil.find(f"{W}basedOn")
            self._definitii[ident] = {
                "bazatPe": bazat.get(f"{W}val") if bazat is not None else None,
                "rula": _proprietati_rula(stil.find(f"{W}rPr")),
                "paragraf": stil.find(f"{W}pPr"),
            }

    def proprietati_rula(self, ident: str | None, _vizitate: tuple[str, ...] = ()) -> dict[str, Any]:
        """Formatarea de rulă adusă de un stil, cu tot cu părinții lui."""
        if ident is None or ident not in self._definitii:
            return {}
        if ident in self._memo:
            return self._memo[ident]
        if ident in _vizitate:  # lanț circular scris greșit în fișier
            return {}
        definitie = self._definitii[ident]
        rezultat = dict(self.proprietati_rula(definitie["bazatPe"], (*_vizitate, ident)))
        rezultat.update(definitie["rula"])
        self._memo[ident] = rezultat
        return rezultat

    def paragraf_xml(self, ident: str | None) -> list[ET.Element]:
        """`<w:pPr>`-urile stilului, de la strămoș spre urmaș."""
        lant: list[ET.Element] = []
        vazute: set[str] = set()
        while ident is not None and ident in self._definitii and ident not in vazute:
            vazute.add(ident)
            definitie = self._definitii[ident]
            if definitie["paragraf"] is not None:
                lant.append(definitie["paragraf"])
            ident = definitie["bazatPe"]
        lant.reverse()
        return lant


# ── Numerotare și buline ─────────────────────────────────────────────────


def _romane(n: int) -> str:
    perechi = ((1000, "m"), (900, "cm"), (500, "d"), (400, "cd"), (100, "c"), (90, "xc"),
               (50, "l"), (40, "xl"), (10, "x"), (9, "ix"), (5, "v"), (4, "iv"), (1, "i"))
    iesire = ""
    for valoare, semn in perechi:
        while n >= valoare:
            iesire += semn
            n -= valoare
    return iesire


def _litere(n: int) -> str:
    iesire = ""
    while n > 0:
        n, rest = divmod(n - 1, 26)
        iesire = chr(ord("a") + rest) + iesire
    return iesire


def _formateaza(n: int, format_: str) -> str:
    if format_ == "decimal":
        return str(n)
    if format_ == "decimalZero":
        return f"{n:02d}"
    if format_ == "lowerLetter":
        return _litere(n)
    if format_ == "upperLetter":
        return _litere(n).upper()
    if format_ == "lowerRoman":
        return _romane(n)
    if format_ == "upperRoman":
        return _romane(n).upper()
    return str(n)


class Numerotare:
    """Traduce `<w:numPr>` în semnul care se tipărește: „o", „•", „3.", „b)".

    Numerele se numără mergând prin document, exact ca Word: un nivel care
    crește resetează nivelurile de sub el. Contorul e ținut pe `numId` (lista
    ca obiect), nu pe definiția abstractă — în cele 6 drafturi fiecare listă
    are definiția ei, deci nu există ambiguitate.
    """

    def __init__(self, xml: bytes | None) -> None:
        self._niveluri: dict[str, dict[int, dict[str, Any]]] = {}
        self._contor: dict[tuple[str, int], int] = {}
        if xml is None:
            return
        radacina = ET.fromstring(fara_dtd(xml))
        abstracte: dict[str, dict[int, dict[str, Any]]] = {}
        for abstract in radacina.findall(f"{W}abstractNum"):
            ident = abstract.get(f"{W}abstractNumId")
            if ident is None:
                continue
            abstracte[ident] = {}
            for nivel in abstract.findall(f"{W}lvl"):
                ilvl = int(nivel.get(f"{W}ilvl") or 0)
                abstracte[ident][ilvl] = self._citeste_nivel(nivel)
        for lista in radacina.findall(f"{W}num"):
            num_id = lista.get(f"{W}numId")
            legatura = lista.find(f"{W}abstractNumId")
            if num_id is None or legatura is None:
                continue
            niveluri = {k: dict(v) for k, v in abstracte.get(legatura.get(f"{W}val") or "", {}).items()}
            for suprascriere in lista.findall(f"{W}lvlOverride"):
                ilvl = int(suprascriere.get(f"{W}ilvl") or 0)
                start = suprascriere.find(f"{W}startOverride")
                nivel_nou = suprascriere.find(f"{W}lvl")
                if nivel_nou is not None:
                    niveluri[ilvl] = self._citeste_nivel(nivel_nou)
                if start is not None:
                    niveluri.setdefault(ilvl, {"format": "decimal", "sablon": "%1.", "font": None})
                    niveluri[ilvl] = dict(niveluri[ilvl])
                    niveluri[ilvl]["start"] = int(start.get(f"{W}val") or 1)
            self._niveluri[num_id] = niveluri

    @staticmethod
    def _citeste_nivel(nivel: ET.Element) -> dict[str, Any]:
        format_ = nivel.find(f"{W}numFmt")
        sablon = nivel.find(f"{W}lvlText")
        start = nivel.find(f"{W}start")
        fonturi = nivel.find(f"{W}rPr/{W}rFonts")
        return {
            "format": format_.get(f"{W}val") if format_ is not None else "decimal",
            "sablon": sablon.get(f"{W}val") if sablon is not None else "",
            "start": int(start.get(f"{W}val") or 1) if start is not None else 1,
            "font": fonturi.get(f"{W}ascii") if fonturi is not None else None,
        }

    def semn(self, num_id: str, ilvl: int) -> dict[str, Any] | None:
        """Semnul de listă al paragrafului curent; avansează contoarele."""
        niveluri = self._niveluri.get(num_id)
        if niveluri is None:
            return {"nivel": ilvl, "format": "necunoscut", "semn": None, "numId": num_id}
        nivel = niveluri.get(ilvl)
        if nivel is None:
            return {"nivel": ilvl, "format": "necunoscut", "semn": None, "numId": num_id}

        format_ = nivel["format"]
        if format_ == "none":
            return None
        if format_ == "bullet":
            brut = nivel["sablon"] or ""
            font = nivel["font"]
            semn = BULINE_CUNOSCUTE.get((font or "", brut), None)
            rezultat: dict[str, Any] = {"nivel": ilvl, "format": "bulina", "semn": semn or brut}
            if semn is None and font:
                rezultat["font"] = font
            return rezultat

        cheie = (num_id, ilvl)
        if cheie in self._contor:
            self._contor[cheie] += 1
        else:
            self._contor[cheie] = nivel["start"]
        for adanc in list(self._contor):
            if adanc[0] == num_id and adanc[1] > ilvl:
                del self._contor[adanc]

        scris = nivel["sablon"] or ""
        for i in range(9):
            marcaj = f"%{i + 1}"
            if marcaj not in scris:
                continue
            nivel_i = niveluri.get(i, {"format": "decimal", "start": 1})
            valoare = self._contor.get((num_id, i), nivel_i.get("start", 1))
            scris = scris.replace(marcaj, _formateaza(valoare, nivel_i["format"]))
        return {"nivel": ilvl, "format": format_, "semn": scris}


# ── Citirea paragrafelor ─────────────────────────────────────────────────


def _rule_proprii(element: ET.Element) -> list[ET.Element]:
    """Rulele unui paragraf, FĂRĂ cele din cutiile de text plutitoare.

    Cutiile se scot separat: pe hârtie ele stau unde le-a pus autorul, nu în
    firul textului, iar textul lor ar fi altfel lipit de paragraful-ancoră.
    """
    gasite: list[ET.Element] = []

    def coboara(nod: ET.Element) -> None:
        for copil in nod:
            if copil.tag == f"{MC}AlternateContent" or copil.tag == f"{W}txbxContent":
                continue
            if copil.tag == f"{W}r":
                gasite.append(copil)
                continue
            coboara(copil)

    coboara(element)
    return gasite


def _casete_din(element: ET.Element) -> list[ET.Element]:
    """Cutiile de text ancorate în paragraf, citite o SINGURĂ dată.

    Fiecare `mc:AlternateContent` scrie același text de două ori: `mc:Choice`
    (Word modern) și `mc:Fallback` (Word vechi). Măsurat pe formularul ITL
    054: 22 de cutii în fișier = 11 reale × 2. Citim doar `mc:Choice`; dacă
    lipsește, `mc:Fallback`.
    """
    casete: list[ET.Element] = []
    for alternativa in element.iter(f"{MC}AlternateContent"):
        ramura = alternativa.find(f"{MC}Choice")
        if ramura is None:
            ramura = alternativa.find(f"{MC}Fallback")
        if ramura is None:
            continue
        casete.extend(ramura.iter(f"{W}txbxContent"))
    return casete


def _text_rula(rula: ET.Element) -> str:
    """Ce se tipărește dintr-o rulă.

    `w:instrText` (codul unui câmp, de exemplu adresa dintr-un hyperlink) NU
    se tipărește — deci nu intră. Tabulatorul rămâne „\\t" și rândul rupt
    „\\n": prezența lor se vede, lățimea nu (vezi limitele din raport).
    """
    bucati: list[str] = []
    for copil in rula:
        if copil.tag == f"{W}t":
            bucati.append(copil.text or "")
        elif copil.tag == f"{W}tab":
            bucati.append("\t")
        elif copil.tag in (f"{W}br", f"{W}cr"):
            bucati.append("\n")
        elif copil.tag == f"{W}noBreakHyphen":
            bucati.append("-")
        elif copil.tag == f"{W}sym":
            # Un caracter dintr-un font simbolic. Nu-l traducem: „Symbol/F09B"
            # nu are un echivalent verificabil, iar un semn ghicit ar fi exact
            # genul de diferență inventată pe care unealta trebuie s-o
            # prevină.
            font = copil.get(f"{W}font")
            cod = copil.get(f"{W}char")
            bucati.append(f"⟦sym:{font}/{cod}⟧")
    return "".join(bucati)


def _aliniere(ppr_lant: list[ET.Element]) -> str | None:
    valoare: str | None = None
    for ppr in ppr_lant:
        jc = ppr.find(f"{W}jc")
        if jc is not None:
            valoare = jc.get(f"{W}val")
    if valoare is None:
        return None
    return {
        "both": "justify",
        "distribute": "justify",
        "center": "center",
        "right": "right",
        "end": "right",
        "left": "left",
        "start": "left",
    }.get(valoare, valoare)


def _indentare(ppr_lant: list[ET.Element]) -> tuple[int, int]:
    """(retragere stânga, retragerea primei linii), în douăzecimi de punct."""
    stanga = 0
    prima = 0
    for ppr in ppr_lant:
        ind = ppr.find(f"{W}ind")
        if ind is None:
            continue
        if ind.get(f"{W}left") is not None:
            stanga = int(ind.get(f"{W}left") or 0)
        if ind.get(f"{W}firstLine") is not None:
            prima = int(ind.get(f"{W}firstLine") or 0)
        if ind.get(f"{W}hanging") is not None:
            prima = -int(ind.get(f"{W}hanging") or 0)
    return stanga, prima


def _uneste(bucati: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Lipește la loc rulele vecine care arată la fel.

    Word taie o frază în zeci de rule la fiecare corectură ortografică. Fără
    pasul ăsta, o comparație raportează sute de diferențe care nu se văd pe
    hârtie.
    """
    unite: list[dict[str, Any]] = []
    for bucata in bucati:
        if not bucata["t"]:
            continue
        if unite and all(unite[-1][k] == bucata[k] for k in ("b", "i", "u", "sus", "jos", "camp")):
            unite[-1] = {**unite[-1], "t": unite[-1]["t"] + bucata["t"]}
        else:
            unite.append(dict(bucata))
    return unite


class Extractor:
    def __init__(self, arhiva: zipfile.ZipFile, rezolva_stiluri: bool) -> None:
        self.rezolva_stiluri = rezolva_stiluri
        nume = arhiva.namelist()
        self.stiluri = Stiluri(
            fara_dtd(arhiva.read("word/styles.xml")) if "word/styles.xml" in nume else None
        )
        self.numerotare = Numerotare(
            fara_dtd(arhiva.read("word/numbering.xml")) if "word/numbering.xml" in nume else None
        )
        self.rule_brute = 0
        self.paragrafe_brute = 0
        self.identitati_ascunse = 0
        self.campuri = 0
        self.rosii_neevidentiate = 0
        # Numărate ÎNAINTE de unirea rulelor. Ăsta e controlul că rezolvarea
        # stilurilor chiar funcționează: pe Contractul Cadru, formatarea
        # directă dă 3, iar cu stilurile rezolvate 24 (3 directe + 21 prin
        # stilul „Emphasis"). Dacă cele două cifre ies egale pe un document
        # cu `w:rStyle`, rezolvarea nu funcționează.
        self.rule_inclinate = 0
        self.rule_ingrosate = 0

    # ── un paragraf ──────────────────────────────────────────────────
    def paragraf(self, par: ET.Element) -> dict[str, Any]:
        self.paragrafe_brute += 1
        ppr = par.find(f"{W}pPr")
        lant_ppr: list[ET.Element] = []
        stil_paragraf: str | None = None
        if ppr is not None:
            pstyle = ppr.find(f"{W}pStyle")
            stil_paragraf = pstyle.get(f"{W}val") if pstyle is not None else None
            if self.rezolva_stiluri:
                lant_ppr.extend(self.stiluri.paragraf_xml(stil_paragraf))
            lant_ppr.append(ppr)

        de_baza: dict[str, Any] = dict(self.stiluri.implicit_rula) if self.rezolva_stiluri else {}
        if self.rezolva_stiluri and stil_paragraf:
            de_baza.update(self.stiluri.proprietati_rula(stil_paragraf))

        bucati: list[dict[str, Any]] = []
        for rula in _rule_proprii(par):
            self.rule_brute += 1
            text = _text_rula(rula)
            rpr = rula.find(f"{W}rPr")
            proprietati = dict(de_baza)
            if rpr is not None:
                if self.rezolva_stiluri:
                    rstyle = rpr.find(f"{W}rStyle")
                    if rstyle is not None:
                        proprietati.update(self.stiluri.proprietati_rula(rstyle.get(f"{W}val")))
                proprietati.update(_proprietati_rula(rpr))
            camp = bool(proprietati.get("camp"))
            culoare = (proprietati.get("culoare") or "").upper()
            if not camp and culoare in ("EE0000", "FF0000") and text.strip():
                self.rosii_neevidentiate += 1
            if text.strip():
                if proprietati.get("i"):
                    self.rule_inclinate += 1
                if proprietati.get("b"):
                    self.rule_ingrosate += 1
            bucati.append(
                {
                    "t": text,
                    "b": bool(proprietati.get("b")),
                    "i": bool(proprietati.get("i")),
                    "u": bool(proprietati.get("u")),
                    "sus": bool(proprietati.get("sus")),
                    "jos": bool(proprietati.get("jos")),
                    "camp": camp,
                }
            )

        bucati = _uneste(bucati)
        curatate: list[dict[str, Any]] = []
        for bucata in bucati:
            if bucata["camp"]:
                self.campuri += 1
                bucata = {**bucata, "t": MARCAJ_CAMP}
            else:
                text, ascunse = ascunde_identitati(bucata["t"])
                self.identitati_ascunse += ascunse
                bucata = {**bucata, "t": text}
            curatate.append(bucata)

        rand: dict[str, Any] = {"bucati": []}
        aliniere = _aliniere(lant_ppr)
        if aliniere:
            rand["aliniere"] = aliniere
        stanga, prima = _indentare(lant_ppr)
        if prima:
            rand["aliniat"] = prima
        if stanga:
            rand["retras"] = stanga
        numpr = None
        for candidat in lant_ppr:
            gasit = candidat.find(f"{W}numPr")
            if gasit is not None:
                numpr = gasit
        if numpr is not None:
            num_id = numpr.find(f"{W}numId")
            ilvl = numpr.find(f"{W}ilvl")
            if num_id is not None and num_id.get(f"{W}val") not in (None, "0"):
                semn = self.numerotare.semn(
                    num_id.get(f"{W}val") or "", int(ilvl.get(f"{W}val") or 0) if ilvl is not None else 0
                )
                if semn is not None:
                    rand["lista"] = semn
        rand["bucati"] = [
            {k: v for k, v in b.items() if k == "t" or v} for b in curatate
        ]
        return rand

    # ── o secvență de paragrafe ─────────────────────────────────────
    def secventa(self, paragrafe: list[ET.Element], suplimentar: dict[str, Any]) -> list[dict[str, Any]]:
        randuri: list[dict[str, Any]] = []
        goale = 0
        for par in paragrafe:
            rand = self.paragraf(par)
            vizibil = "".join(b["t"] for b in rand["bucati"]).strip()
            if not vizibil and "lista" not in rand:
                goale += 1
                continue
            if goale:
                rand = {"goale": goale, **rand}
                goale = 0
            randuri.append({**rand, **suplimentar})
        return randuri

    # ── corpul documentului ─────────────────────────────────────────
    def corp(self, body: ET.Element) -> list[dict[str, Any]]:
        randuri: list[dict[str, Any]] = []
        goale = 0
        caseta = 0
        for copil in body:
            if copil.tag == f"{W}p":
                rand = self.paragraf(copil)
                vizibil = "".join(b["t"] for b in rand["bucati"]).strip()
                if vizibil or "lista" in rand:
                    if goale:
                        rand = {"goale": goale, **rand}
                        goale = 0
                    randuri.append(rand)
                else:
                    goale += 1
                for continut in _casete_din(copil):
                    caseta += 1
                    randuri.extend(
                        self.secventa(continut.findall(f"{W}p"), {"caseta": caseta})
                    )
            elif copil.tag == f"{W}tbl":
                for i_rand, rand_tabel in enumerate(copil.findall(f"{W}tr")):
                    for i_celula, celula in enumerate(rand_tabel.findall(f"{W}tc")):
                        randuri.extend(
                            self.secventa(
                                celula.findall(f"{W}p"),
                                {"tabel": {"rand": i_rand, "celula": i_celula}},
                            )
                        )
        return randuri


def poza_documentului(cale: str, rezolva_stiluri: bool) -> dict[str, Any]:
    nume = os.path.basename(cale)
    with zipfile.ZipFile(cale) as arhiva:
        document = ET.fromstring(fara_dtd(arhiva.read("word/document.xml")))
        refuza_reviziile(document, nume)
        extractor = Extractor(arhiva, rezolva_stiluri)
        body = document.find(f"{W}body")
        if body is None:
            raise ValueError(f"{nume}: lipsește `w:body`")
        randuri = extractor.corp(body)
        paragrafe_corp = extractor.paragrafe_brute

        margini: list[dict[str, Any]] = []
        for parte in sorted(arhiva.namelist()):
            if not re.fullmatch(r"word/(header|footer)\d*\.xml", parte):
                continue
            radacina = ET.fromstring(fara_dtd(arhiva.read(parte)))
            refuza_reviziile(radacina, f"{nume} / {parte}")
            zona = "antet" if "header" in parte else "subsol"
            margini.extend(
                extractor.secventa(list(radacina.iter(f"{W}p")), {"zona": zona})
            )

    return {
        "randuri": randuri,
        "margini": margini,
        "masuratori": {
            "paragrafeCorp": paragrafe_corp,
            "paragrafeMargini": extractor.paragrafe_brute - paragrafe_corp,
            "ruleBrute": extractor.rule_brute,
            "bucatiUnite": sum(len(r["bucati"]) for r in randuri) + sum(len(r["bucati"]) for r in margini),
            "ruleInclinate": extractor.rule_inclinate,
            "ruleIngrosate": extractor.rule_ingrosate,
            "bucatiInclinate": sum(
                1 for r in (*randuri, *margini) for b in r["bucati"] if b.get("i")
            ),
            "bucatiIngrosate": sum(
                1 for r in (*randuri, *margini) for b in r["bucati"] if b.get("b")
            ),
            "randuriGoale": sum(r.get("goale", 0) for r in randuri),
            "campuri": extractor.campuri,
            "identitatiAscunse": extractor.identitati_ascunse,
            "ruleRosiiNeevidentiate": extractor.rosii_neevidentiate,
        },
    }


TIPAR_CNP = re.compile(r"[1-8]\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{6}")


def verifica_curatenia(poza: dict[str, Any]) -> None:
    """Refuză să scrie o poză în care a supraviețuit identitatea cuiva.

    Aceeași verificare pe care o face `antibetonare.test.ts` peste șabloane,
    aplicată aici peste poză — fiindcă poza se comite, iar un CNP scăpat în
    ea ar fi exact greșeala pe care testul acela există ca s-o prindă.

    ⚠️ Poarta e mărginită de listă: acoperă ce se poate deriva mecanic (CUI,
    IBAN, telefon, email, CNP, serie de șasiu, nume de firmă). NU acoperă
    numele unui om sau o adresă de stradă — niciun tipar nu le distinge de
    text obișnuit.
    """
    supravietuitori: list[str] = []
    for rand in (*poza["randuri"], *poza["margini"]):
        for bucata in rand["bucati"]:
            text = bucata["t"]
            cnp = TIPAR_CNP.search(text)
            if cnp:
                supravietuitori.append(f"CNP: {cnp.group(0)}")
            for literal in LITERALI_INTERZISI:
                if literal in text:
                    supravietuitori.append(f"identitate: {literal!r}")
    if supravietuitori:
        raise ValueError(
            f"Poza pentru {poza['tip']} conține date care aparțin cuiva anume:\n  "
            + "\n  ".join(sorted(set(supravietuitori)))
            + "\nPoza se comite în repo — nu o scriu așa. Extinde tiparele din\n"
            "scripts/fidelitate/extrage-literali.py și regenerează lista."
        )


def amprenta(cale: str) -> str:
    rezumat = hashlib.sha256()
    with open(cale, "rb") as f:
        for bucata in iter(lambda: f.read(1 << 16), b""):
            rezumat.update(bucata)
    return rezumat.hexdigest()


def formateaza_cu_biome() -> None:
    """Trece pozele prin formatorul repo-ului.

    Pozele se comit, iar `lint-staged` rulează Biome la fiecare commit: dacă
    scriptul scrie JSON în alt stil, prima încercare de commit eșuează sau
    rescrie fișierele, și diff-ul următoarei generări arată zgomot în loc de
    diferențe reale. Mai bine le formatăm noi, o dată.
    """
    try:
        rezultat = subprocess.run(
            ["npx", "biome", "format", "--write", DOSAR_POZE],
            cwd=RADACINA,
            capture_output=True,
            text=True,
            timeout=180,
        )
    except (OSError, subprocess.TimeoutExpired) as eroare:
        print(
            f"\n⚠️  N-am putut rula Biome ({eroare}). Rulează manual:\n"
            f"    npx biome format --write {DOSAR_POZE}",
            file=sys.stderr,
        )
        return
    if rezultat.returncode != 0:
        print(
            f"\n⚠️  Biome a ieșit cu codul {rezultat.returncode}:\n{rezultat.stderr.strip()}",
            file=sys.stderr,
        )
        return
    print("Pozele au trecut prin `biome format`.")


def main() -> int:
    if not os.path.isdir(DOSAR_DRAFTURI):
        print(f"Nu găsesc dosarul cu drafturi: {DOSAR_DRAFTURI}", file=sys.stderr)
        return 1

    gasite = sorted(
        f for f in os.listdir(DOSAR_DRAFTURI) if f.endswith(".docx") and not f.startswith(".")
    )
    necunoscute = [f for f in gasite if f not in DRAFT_PENTRU_TIP]
    if necunoscute:
        print(
            "Draft necunoscut în dosar — nu știu ce tip de document e:\n  "
            + "\n  ".join(necunoscute)
            + "\nAdaugă-l în DRAFT_PENTRU_TIP sau scoate-l din dosar.",
            file=sys.stderr,
        )
        return 1
    lipsa = [f for f in DRAFT_PENTRU_TIP if f not in gasite]
    if lipsa:
        print("Lipsesc drafturi:\n  " + "\n  ".join(lipsa), file=sys.stderr)
        return 1

    os.makedirs(DOSAR_POZE, exist_ok=True)
    print(
        f"{'document':<14} {'par.':>5} {'rule':>6} {'unite':>6} {'goale':>6} "
        f"{'câmp':>5} {'ascuns':>7} {'roșu?':>6} "
        f"{'rule italice fără→cu':>21} {'bucăți italice':>15}"
    )
    for nume, tip in sorted(DRAFT_PENTRU_TIP.items(), key=lambda kv: kv[1]):
        cale = os.path.join(DOSAR_DRAFTURI, nume)
        cu_stiluri = poza_documentului(cale, rezolva_stiluri=True)
        fara_stiluri = poza_documentului(cale, rezolva_stiluri=False)
        masuratori = cu_stiluri["masuratori"]
        masuratori["ruleInclinateFaraStiluri"] = fara_stiluri["masuratori"]["ruleInclinate"]
        masuratori["ruleIngrosateFaraStiluri"] = fara_stiluri["masuratori"]["ruleIngrosate"]
        masuratori["bucatiInclinateFaraStiluri"] = fara_stiluri["masuratori"]["bucatiInclinate"]
        masuratori["bucatiIngrosateFaraStiluri"] = fara_stiluri["masuratori"]["bucatiIngrosate"]

        poza = {
            "tip": tip,
            "sursa": nume,
            "sha256": amprenta(cale),
            "generatDe": "scripts/fidelitate/extrage-draft.py",
            "marcajCamp": MARCAJ_CAMP,
            "masuratori": masuratori,
            "randuri": cu_stiluri["randuri"],
            "margini": cu_stiluri["margini"],
        }
        verifica_curatenia(poza)
        iesire = os.path.join(DOSAR_POZE, f"{tip}.json")
        with open(iesire, "w", encoding="utf8") as f:
            json.dump(poza, f, ensure_ascii=False, indent=2)
            f.write("\n")

        paragrafe = masuratori["paragrafeCorp"] + masuratori["paragrafeMargini"]
        print(
            f"{tip:<14} {paragrafe:>5} {masuratori['ruleBrute']:>6} "
            f"{masuratori['bucatiUnite']:>6} {masuratori['randuriGoale']:>6} "
            f"{masuratori['campuri']:>5} {masuratori['identitatiAscunse']:>7} "
            f"{masuratori['ruleRosiiNeevidentiate']:>6} "
            f"{masuratori['ruleInclinateFaraStiluri']:>9} → {masuratori['ruleInclinate']:<9} "
            f"{masuratori['bucatiInclinateFaraStiluri']:>5} → {masuratori['bucatiInclinate']:<5}"
        )

    print(f"\n{len(DRAFT_PENTRU_TIP)} poze scrise în {DOSAR_POZE}")
    formateaza_cu_biome()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
