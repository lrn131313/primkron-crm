"""Baza dă exact cât am vândut?

    python3 scripts/verifica-plafoanele-planurilor.py

Cod 0 = cele trei locuri spun acelaşi lucru. Cod 1 = nu.

## De ce există fişierul ăsta

Câţi utilizatori intră într-un plan e scris în TREI locuri:

  1. `web/src/lib/site.ts`               — oferta de pe primkron.ro
  2. `src/pages/pricing/PricingPage.tsx` — pagina de preţuri din CRM
  3. `public.subscription_plans`         — cifra pe care o APLICĂ portarul

Primele două sunt ce citeşte clientul înainte să plătească. A treia e singura
care opreşte pe cineva la uşă. Pe 12 august 2026 s-a măsurat că a treia rămăsese
în urmă: site-ul vindea 5 utilizatori pe Silver, baza dădea 2 — şi poarta chiar
muşca. La fel la maşini: „stoc nelimitat” vândut, 50 aplicat.

Trei liste scrise de mână care trebuie schimbate împreună — clasa de erori
măsurată de şapte ori în proiectul ăsta. `tsc` nu le vede: sunt numere, nu tipuri.

Comparaţie: e ca preţul scris pe raft, pe etichetă şi în casa de marcat. Dacă
unul dintre ele rămâne în urmă, cineva plăteşte greşit — şi întotdeauna clientul
observă primul.

Nu ghiceşte nimic: dacă nu găseşte o cifră unde o aşteaptă, se opreşte cu
eroare. O verificare care „trece” fiindcă n-a găsit ce să compare e mai rea
decât niciuna.
"""

import json
import pathlib
import re
import sys
import urllib.error
import urllib.request

AICI = pathlib.Path(__file__).resolve().parent.parent
SITE = AICI.parent / "SITE PREZENTARE PRIMKRON" / "web" / "src" / "lib" / "site.ts"
PRETURI = AICI / "src" / "pages" / "pricing" / "PricingPage.tsx"

# Acelaşi plan, trei nume. Cheia e numele de pe site.
PLANURI = [
    # (site.ts, PricingPage id, subscription_plans.code, cum îi zice omul)
    ("silver", "basic", "basic", "Silver"),
    ("gold", "premium", "premium", "Gold"),
    ("platinum", "enterprise", "enterprise", "Platinum"),
]

NELIMITAT = "nelimitat"


class Neclar(Exception):
    """N-am găsit cifra unde o aşteptam — mă opresc, nu presupun."""


def citeste_env() -> dict:
    env = {}
    cale = AICI / ".env.local"
    if not cale.exists():
        raise Neclar(f"Nu găsesc {cale}. Fără el nu pot întreba baza.")
    for linie in cale.read_text(encoding="utf-8").splitlines():
        if "=" in linie and not linie.strip().startswith("#"):
            k, _, v = linie.partition("=")
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def bucata(text: str, cheie: str) -> str:
    """Bucata de text care descrie un plan, de la numele lui până la următorul."""
    start = text.find(cheie)
    if start < 0:
        raise Neclar(f"Nu găsesc planul „{cheie}”.")
    # până la următoarea cheie de plan sau 2500 de caractere, ce vine primul
    urmatoarele = [
        text.find(k, start + len(cheie))
        for k, *_ in PLANURI
        if text.find(k, start + len(cheie)) > 0
    ]
    sfarsit = min(urmatoarele) if urmatoarele else start + 2500
    return text[start : min(sfarsit, start + 2500)]


def din_site() -> dict:
    """Ce vinde primkron.ro: locuri incluse şi dacă stocul e „nelimitat”."""
    if not SITE.exists():
        raise Neclar(f"Nu găsesc oferta de pe site: {SITE}")
    text = SITE.read_text(encoding="utf-8")
    iesire = {}
    for cheie, _, _, nume in PLANURI:
        felie = bucata(text, f'key: "{cheie}"')
        m = re.search(r"includedSeats:\s*(\d+|\"unlimited\")", felie)
        if not m:
            raise Neclar(f"{nume}: n-are `includedSeats` în site.ts")
        locuri = None if m.group(1) == '"unlimited"' else int(m.group(1))
        stoc_nelimitat = NELIMITAT in felie.lower() and "stoc" in felie.lower()
        iesire[cheie] = {"locuri": locuri, "stoc_nelimitat": stoc_nelimitat}
    return iesire


def din_pagina_crm() -> dict:
    """Ce scrie pagina de preţuri din CRM."""
    if not PRETURI.exists():
        raise Neclar(f"Nu găsesc pagina de preţuri: {PRETURI}")
    text = PRETURI.read_text(encoding="utf-8")
    iesire = {}
    for cheie, id_crm, _, nume in PLANURI:
        felie = bucata(text, f"id: '{id_crm}'")
        m = re.search(r"seats:\s*(\d+|null)", felie)
        if not m:
            raise Neclar(f"{nume}: n-are `seats` în PricingPage.tsx")
        iesire[cheie] = None if m.group(1) == "null" else int(m.group(1))
    return iesire


def din_baza(env: dict) -> dict:
    url = env.get("VITE_SUPABASE_URL", "").rstrip("/")
    cheie = env.get("SUPABASE_SERVICE_ROLE_KEY") or env.get("VITE_SUPABASE_SERVICE_ROLE_KEY")
    if not url or not cheie:
        raise Neclar("Lipsesc VITE_SUPABASE_URL sau SUPABASE_SERVICE_ROLE_KEY din .env.local")
    cerere = urllib.request.Request(
        f"{url}/rest/v1/subscription_plans?select=code,name,max_agents,max_cars",
        headers={"apikey": cheie, "Authorization": f"Bearer {cheie}"},
    )
    try:
        randuri = json.load(urllib.request.urlopen(cerere, timeout=25))
    except urllib.error.HTTPError as e:  # noqa: BLE001 — vrem textul, nu doar codul
        raise Neclar(f"Baza a răspuns {e.code}: {e.read().decode()[:200]}") from e
    return {r["code"]: r for r in randuri}


def main() -> int:
    try:
        env = citeste_env()
        site = din_site()
        pagina = din_pagina_crm()
        baza = din_baza(env)
    except Neclar as e:
        print(f"⛔ Nu pot verifica: {e}")
        return 2

    probleme = []
    print("plan       site  pagina CRM  baza (agenţi)   baza (maşini)")
    print("-" * 62)
    for cheie, _, cod, nume in PLANURI:
        s = site[cheie]
        p = pagina[cheie]
        b = baza.get(cod)
        if b is None:
            probleme.append(f"{nume}: nu există în subscription_plans (cod „{cod}”)")
            continue

        def scrie(v):
            return "nelimitat" if v is None else str(v)

        print(
            f"{nume:<10} {scrie(s['locuri']):<5} {scrie(p):<11} "
            f"{scrie(b['max_agents']):<15} {scrie(b['max_cars'])}"
        )

        if s["locuri"] != p:
            probleme.append(
                f"{nume}: site-ul vinde {scrie(s['locuri'])} utilizatori, "
                f"pagina CRM scrie {scrie(p)}"
            )
        if s["locuri"] != b["max_agents"]:
            probleme.append(
                f"{nume}: site-ul vinde {scrie(s['locuri'])} utilizatori, "
                f"BAZA aplică {scrie(b['max_agents'])} — portarul e cel care opreşte omul"
            )
        if s["stoc_nelimitat"] and b["max_cars"] is not None:
            probleme.append(
                f"{nume}: site-ul vinde „stoc nelimitat”, BAZA aplică {b['max_cars']} maşini"
            )

    print()
    if probleme:
        print("🟥 Nu se potrivesc:")
        for x in probleme:
            print(f"   · {x}")
        print()
        print("Se repară în bază (`subscription_plans`), nu în pagini: baza e cea")
        print("care opreşte omul la uşă. Şi se repară CREŞTEREA, nu scăderea —")
        print("nimeni nu primeşte mai puţin decât i s-a vândut.")
        return 1

    print("✅ Baza dă exact cât am vândut.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
