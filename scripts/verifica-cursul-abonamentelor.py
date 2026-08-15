"""Cât de mult a rămas în urmă prețul în lei față de cel în euro?

    python3 scripts/verifica-cursul-abonamentelor.py

Nu schimbă nimic. Ia cursul BNR de azi, se uită în Stripe la prețurile
abonamentelor și îți spune cât pierzi pe fiecare plan.

## De ce există

Owner-ul a hotărât pe 9 aug 2026: **fără conversie automată**. Prețul în lei
rămâne fix și se ajustează de mână, o dată la câteva luni.

E o decizie bună — un program care schimbă lunar suma de pe cardul omului e
zona cu cel mai mare risc din tot produsul, pentru ~3% pe an.

🟥 Dar „de mână, o dată la câteva luni" are un defect: nu te anunță nimeni când
au trecut câteva luni. Exact asta s-a întâmplat deja — prețul de 245 lei fusese
pus la cursul 5,00, iar când l-am măsurat cursul era 5,2554. Cine plătea în lei
dădea 46,62 € în loc de 49. Un discount de 5% pe care nu-l promisese nimeni,
crescut singur, în tăcere.

Scriptul ăsta e ceasul care îți spune cât e ora. Rulează-l când te întrebi.

## Ce înseamnă rezultatele

    ✅ sub 2%    — nu merită atins
    🟡 2–4%      — uită-te la el data viitoare
    🟥 peste 4%  — se simte în încasări, schimbă-l

Citește singur `.env.local`, deci nicio parolă nu trece prin linia de comandă.
"""

import json
import pathlib
import re
import urllib.error
import urllib.request

env = {}
for linie in pathlib.Path('.env.local').read_text().splitlines():
    if '=' in linie and not linie.strip().startswith('#'):
        cheie, _, valoare = linie.partition('=')
        env[cheie.strip()] = valoare.strip().strip('"').strip("'")

SK = env['STRIPE_SECRET_KEY_TEST']

# 🟥 `curs.bnr.ro`, NU `www.bnr.ro` — fișierul a fost mutat şi vechea adresă
# răspunde cu altceva.
BNR = 'https://curs.bnr.ro/nbrfxrates.xml'


def cere(url, antete=None, incercari=3):
    ultima = None
    for _ in range(incercari):
        try:
            req = urllib.request.Request(url, headers=antete or {})
            return urllib.request.urlopen(req, timeout=30).read()
        except (urllib.error.URLError, TimeoutError) as e:
            ultima = e
    raise SystemExit(f'Nu răspunde: {url}\n  {ultima}')


def cursul_de_azi():
    xml = cere(BNR, {'User-Agent': 'PrimKron/1.0 (verificare curs abonamente)'}).decode('utf-8')
    data = re.search(r'<Cube date="([\d-]+)"', xml)
    curs = re.search(r'currency="EUR"[^>]*>([\d.]+)<', xml)
    if not curs:
        # Fără cursul EUR nu are rost să continuăm cu o valoare inventată.
        raise SystemExit('BNR a răspuns, dar fără cursul EUR. Verifică formatul fişierului.')
    return data.group(1) if data else '?', float(curs.group(1))


def stripe(cale):
    date = cere('https://api.stripe.com/v1/' + cale, {'Authorization': f'Bearer {SK}'})
    return json.loads(date)


def planurile_din_baza():
    """Copia preţurilor din `subscription_plans`.

    Adevărul e în Stripe; asta e o oglindă. Oglinzile rămân în urmă — pe 11 aug
    2026 baza încă spunea 30/60/120 €, adică preţurile de la lansare, în timp ce
    Stripe încasa 49/79/99. Nimeni n-a plătit greşit (dealerul nu vede coloana
    asta), dar raportul de venituri al owner-ului aduna cifre false.

    🟥 Cheia de SERVICIU, nu cea publică. Măsurat: cu cheia publică cererea
    întoarce 401 — de la al doilea lacăt (7 aug 2026), `anon` nu mai atinge nicio
    masă, iar un script din linia de comandă n-are sesiune. Prima formă a
    funcţiei folosea cheia publică şi raporta senin „n-am putut citi", adică
    sărea peste verificare exact când era nevoie de ea.

    Aici nu se scrie nimic — doar se citeşte lista de planuri.
    """
    url = env.get('VITE_SUPABASE_URL', '').rstrip('/')
    cheie = env.get('SUPABASE_SERVICE_ROLE_KEY', '')
    if not url or not cheie:
        return None

    try:
        date = cere(
            f'{url}/rest/v1/subscription_plans?select=name,code,price_eur,price_ron&is_active=eq.true',
            {'apikey': cheie, 'Authorization': f'Bearer {cheie}'},
        )
    except SystemExit:
        return None
    return {p['name']: p for p in json.loads(date)}


def main():
    zi, curs = cursul_de_azi()
    print(f'Curs BNR {zi}:  1 € = {curs:.4f} lei\n')

    # Doar preţurile pe care le poate cumpăra cineva. Un preţ activ pe un
    # PRODUS arhivat e o fosilă: „Starter/Professional/Business" sunt numele
    # planurilor de dinaintea redenumirii în Silver/Gold/Platinum. Nu se mai
    # vând, dar preţurile au rămas active — şi umpleau raportul cu alarme
    # despre planuri care nu există.
    preturi = [p for p in stripe('prices?active=true&limit=100&expand[]=data.product')['data']
               if p.get('recurring')
               and (not isinstance(p['product'], dict) or p['product'].get('active'))]

    # Grupate pe produs. De pe 14 aug 2026 vindem DOAR în lei — preţurile în
    # euro din Stripe au fost arhivate ("operăm cu dealeri din România").
    pe_produs = {}
    for p in preturi:
        prod = p['product']
        nume = prod['name'] if isinstance(prod, dict) else str(prod)
        pe_produs.setdefault(nume, {})[p['currency']] = p

    baza = planurile_din_baza()
    oglinda_stramba = []

    ceva_de_facut = False
    for nume in sorted(pe_produs):
        val = pe_produs[nume]
        if 'ron' not in val:
            continue

        lei = val['ron']['unit_amount'] / 100

        # 🟥 Reperul în euro vine din BAZĂ, nu din Stripe.
        #
        # Până pe 14 aug 2026 se lua preţul în euro din Stripe. Când acela a
        # fost arhivat, verificarea a rămas ORBĂ: fără repere de comparat, ieşea
        # „nimic de făcut" oricât ar fi rămas leul în urmă. Adică exact tăcerea
        # pe care scriptul ăsta există ca s-o spargă.
        #
        # `subscription_plans.price_eur` NU e un preţ pe care-l încasăm. E
        # reperul faţă de care se măsoară derapajul, şi de asta rămâne acolo.
        euro = float(baza[nume]['price_eur'] or 0) if (baza and nume in baza) else 0.0
        if not euro:
            print(f'⚠️  {nume}: n-am reper în euro în `subscription_plans`.')
            print('     Fără el nu se poate spune dacă preţul în lei a rămas în urmă.\n')
            ceva_de_facut = True
            continue

        corect = euro * curs
        derapaj = (corect - lei) / corect * 100

        semn = '✅' if abs(derapaj) < 2 else ('🟡' if abs(derapaj) < 4 else '🟥')
        ceva_de_facut = ceva_de_facut or abs(derapaj) >= 4

        print(f'{semn} {nume}')
        print(f'     în euro     : {euro:.2f} €')
        print(f'     în lei ACUM : {lei:.2f} lei   (adică {lei / curs:.2f} €)')
        print(f'     ar trebui   : {corect:.2f} lei')
        print(f'     derapaj     : {derapaj:+.2f}%   ({corect - lei:+.2f} lei/lună de client)\n')

        if baza is not None and nume in baza:
            b_ron = float(baza[nume]['price_ron'] or 0)
            if abs(b_ron - lei) > 0.005:
                oglinda_stramba.append((nume, euro, b_ron, euro, lei))

    if baza is None:
        print('⚠️  N-am putut citi `subscription_plans` — lipsesc VITE_SUPABASE_URL')
        print('    sau SUPABASE_SERVICE_ROLE_KEY din .env.local. Comparaţia cu')
        print('    baza a fost SĂRITĂ; nu înseamnă că e în regulă.\n')
    elif oglinda_stramba:
        print('🟥 Baza nu spune ce încasează Stripe (raportul tău de venituri o citeşte):')
        for nume, b_eur, b_ron, s_eur, s_ron in oglinda_stramba:
            print(f'     {nume}: baza {b_eur:.2f} € / {b_ron:.2f} lei'
                  f'  ≠  Stripe {s_eur:.2f} € / {s_ron:.2f} lei')
        print('    Se repară cu o migrare pe `subscription_plans`.\n')
        ceva_de_facut = True
    else:
        print('✅ Baza spune acelaşi lucru cu Stripe.\n')

    if not pe_produs:
        print('Niciun preț recurent în Stripe.')
    elif ceva_de_facut:
        print('Ai cel puţin un plan peste 4%. Se schimbă din Stripe → Product catalog:')
        print('  preţul vechi se ARHIVEAZĂ, se face unul nou în lei cu suma de mai sus.')
        print('  🟥 Clienţii existenţi RĂMÂN pe preţul lor până îi muţi tu — şi e corect aşa,')
        print('     nu le-ai promis altceva. Mută-i doar cu anunţ înainte.')
    else:
        print('Nimic de făcut acum.')


if __name__ == '__main__':
    main()
