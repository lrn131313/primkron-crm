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
    #
    # 🟥 O LISTĂ per monedă, nu un singur preţ.
    #
    # Aici scria `pe_produs[nume][moneda] = p` — adică al doilea preţ în lei al
    # aceluiaşi produs îl ştergea tăcut pe primul, iar care rămâne depindea de
    # ordinea în care răspunde Stripe. Măsurat 22 aug 2026: fiecare din cele
    # trei planuri are DOUĂ preţuri active în lei (245/257, 395/414, 495/519) —
    # cel vechi n-a fost arhivat pe 14 aug, când s-a făcut cel nou. Scriptul
    # compara cu cel vechi şi striga 🟥 „baza nu spune ce încasează Stripe" la
    # fiecare rulare, deşi baza şi preţul NOU se potrivesc la bănuţ.
    #
    # Un paznic care strigă mereu nu mai e ascultat.
    pe_produs = {}
    for p in preturi:
        prod = p['product']
        nume = prod['name'] if isinstance(prod, dict) else str(prod)
        pe_produs.setdefault(nume, {}).setdefault(p['currency'], []).append(p)

    baza = planurile_din_baza()
    oglinda_stramba = []
    # 🟥 Câte planuri am chiar MĂSURAT. Fără cifra asta, un plan sărit (două
    # preţuri active, fără reper în euro) ieşea la final drept „✅ Baza spune
    # acelaşi lucru cu Stripe" — adică tăcerea era citită ca sănătate, exact
    # ce scriptul există ca să spargă.
    masurate = 0
    sarite = []

    ceva_de_facut = False
    for nume in sorted(pe_produs):
        val = pe_produs[nume]
        if 'ron' not in val:
            continue

        lista_ron = val['ron']
        if len(lista_ron) > 1:
            # Nu se poate ghici care se încasează: amândouă sunt ACTIVE, deci
            # amândouă se pot cumpăra. Cel care ajunge pe card e cel al cărui
            # `price_id` îl trimite pagina de plată — care stă în ALT depozit
            # (`web/src/lib/site.ts`), nu aici.
            #
            # ⚠️ Şi NU se arhivează pe nevăzute: dacă site-ul încă trimite
            # id-ul vechi, arhivarea rupe plata din clipa aia.
            print(f'🟥 {nume}: DOUĂ preţuri active în lei — nu pot spune care se încasează:')
            for q in sorted(lista_ron, key=lambda x: x['unit_amount']):
                print(f"     {q['id']}   {q['unit_amount'] / 100:.2f} lei")
            print('     Verifică ce `price_id` trimite pagina de plată (web/src/lib/site.ts).')
            print('     Cel nefolosit se arhivează DUPĂ ce ai confirmat asta — nu înainte.\n')
            ceva_de_facut = True
            sarite.append(nume)
            continue

        lei = lista_ron[0]['unit_amount'] / 100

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
            sarite.append(nume)
            continue

        masurate += 1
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
    elif masurate:
        print(f'✅ Baza spune acelaşi lucru cu Stripe, pe cele {masurate} planuri măsurate.\n')
    else:
        print('⚠️  N-am măsurat NICIUN plan — deci n-am ce compara cu baza.\n')

    if sarite:
        print(f"🟥 Sărite, necontrolate: {', '.join(sarite)}.")
        print('    „Fără alarmă" aici înseamnă „n-am putut întreba", nu „e în regulă".\n')

    if not pe_produs:
        print('Niciun preț recurent în Stripe.')
    elif sarite:
        print('Repară întâi ce e mai sus — până atunci, derapajul de curs pe planurile')
        print('alea nu se poate spune.')
    elif ceva_de_facut:
        print('Ai cel puţin un plan peste 4%. Se schimbă din Stripe → Product catalog:')
        print('  preţul vechi se ARHIVEAZĂ, se face unul nou în lei cu suma de mai sus.')
        print('  🟥 Clienţii existenţi RĂMÂN pe preţul lor până îi muţi tu — şi e corect aşa,')
        print('     nu le-ai promis altceva. Mută-i doar cu anunţ înainte.')
    else:
        print('Nimic de făcut acum.')


if __name__ == '__main__':
    main()
