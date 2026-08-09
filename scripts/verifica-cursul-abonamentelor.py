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


def main():
    zi, curs = cursul_de_azi()
    print(f'Curs BNR {zi}:  1 € = {curs:.4f} lei\n')

    preturi = [p for p in stripe('prices?active=true&limit=100&expand[]=data.product')['data']
               if p.get('recurring')]

    # Grupate pe produs: ne interesează doar planurile care au ŞI lei, ŞI euro.
    pe_produs = {}
    for p in preturi:
        prod = p['product']
        nume = prod['name'] if isinstance(prod, dict) else str(prod)
        pe_produs.setdefault(nume, {})[p['currency']] = p

    ceva_de_facut = False
    for nume in sorted(pe_produs):
        val = pe_produs[nume]
        if 'ron' not in val or 'eur' not in val:
            continue

        lei = val['ron']['unit_amount'] / 100
        euro = val['eur']['unit_amount'] / 100
        corect = euro * curs
        derapaj = (corect - lei) / corect * 100

        semn = '✅' if abs(derapaj) < 2 else ('🟡' if abs(derapaj) < 4 else '🟥')
        ceva_de_facut = ceva_de_facut or abs(derapaj) >= 4

        print(f'{semn} {nume}')
        print(f'     în euro     : {euro:.2f} €')
        print(f'     în lei ACUM : {lei:.2f} lei   (adică {lei / curs:.2f} €)')
        print(f'     ar trebui   : {corect:.2f} lei')
        print(f'     derapaj     : {derapaj:+.2f}%   ({corect - lei:+.2f} lei/lună de client)\n')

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
