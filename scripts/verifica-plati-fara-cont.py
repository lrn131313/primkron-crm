"""Cine a plătit în Stripe, dar n-are cont în CRM?

    python3 scripts/verifica-plati-fara-cont.py

Se poate rula oricând. Nu scrie nimic — doar se uită şi raportează.

## De ce există

Când cineva plăteşte, contul din CRM se face pe DOUĂ căi, ca să nu se piardă:

  1. pagina de după plată (`/inregistrare/activ`), imediat
  2. webhook-ul Stripe, care reîncearcă până la 3 zile dacă pică

Amândouă sunt idempotente, deci pot rula şi în paralel fără să strice ceva.
Ca să rămâi fără cont după ce ai plătit, trebuie să pice **amândouă**.

Puţin probabil — dar nu imposibil. Iar problema adevărată nu era că se poate
întâmpla, ci că **nimeni n-ar afla**. Omul ar vedea „Ai nevoie de un abonament
activ" şi ar crede că plata n-a mers. Tu ai vedea încasarea în Stripe şi ai
crede că totul e în regulă. Nicio parte n-ar şti că lipseşte veriga din mijloc.

Scriptul ăsta e veriga care se uită.

## Ce înseamnă rezultatele

  ✅ toate plăţile au cont          — nimic de făcut
  🟥 X plăţi FĂRĂ cont             — vezi mai jos, se repară în 1 minut

## Cum repari un cont lipsă

Nu se repară de mână în bază. Se cheamă aceeaşi funcţie pe care ar fi
chemat-o webhook-ul, cu cheia de server:

    provision_self_serve_dealership(p_user_id, p_email, p_plan)

apoi

    sync_subscription_from_site(p_user_id, plan, 'active', cus_…, sub_…, …)

Ordinea contează: prima face firma, a doua îi dă abonamentul.

Citeşte singur `.env.local`, deci nicio parolă nu trece prin linia de comandă.
"""

import json
import pathlib
import urllib.error
import urllib.request

env = {}
for linie in pathlib.Path('.env.local').read_text().splitlines():
    if '=' in linie and not linie.strip().startswith('#'):
        cheie, _, valoare = linie.partition('=')
        env[cheie.strip()] = valoare.strip().strip('"').strip("'")

SK = env['STRIPE_SECRET_KEY_TEST']
URL = env['VITE_SUPABASE_URL'].rstrip('/')
SRV = env['SUPABASE_SERVICE_ROLE_KEY']

# Stările în care omul a dat bani şi se aşteaptă să intre. `past_due` intră şi
# ea: a plătit cândva, doar reînnoirea a eşuat — contul trebuie să existe.
PLATITOARE = {'active', 'trialing', 'past_due'}


def cere(url, antete, incercari=3):
    """Reţeaua mai cade. O singură eroare de reţea n-are voie să raporteze
    fals «plată fără cont» — ar trimite pe cineva să repare ce nu e stricat."""
    ultima = None
    for _ in range(incercari):
        try:
            return json.load(urllib.request.urlopen(
                urllib.request.Request(url, headers=antete), timeout=30))
        except (urllib.error.URLError, TimeoutError) as e:
            ultima = e
    raise SystemExit(f'Nu răspunde: {url}\n  {ultima}')


def stripe(cale):
    return cere('https://api.stripe.com/v1/' + cale, {'Authorization': f'Bearer {SK}'})


def crm(cale):
    return cere(f'{URL}/rest/v1/{cale}', {'apikey': SRV, 'Authorization': f'Bearer {SRV}'})


def main():
    abonamente = stripe('subscriptions?status=all&limit=100')['data']
    vii = [s for s in abonamente if s['status'] in PLATITOARE]

    print(f'Abonamente în Stripe: {len(abonamente)} · dintre care plătitoare: {len(vii)}')
    if not vii:
        print('\nNimic de verificat — niciun abonament plătitor.')
        return

    fara_cont = []
    fara_marcaj = []

    for s in vii:
        uid = (s.get('metadata') or {}).get('supabase_user_id')
        if not uid:
            # Fără marcajul ăsta, webhook-ul nu ştie cui să facă contul.
            fara_marcaj.append(s)
            continue

        profil = crm(f'profiles?id=eq.{uid}&select=dealership_id')
        if not profil or not profil[0].get('dealership_id'):
            # Utilizatorul şters intenţionat nu e o plată pierdută.
            exista = crm(f'profiles?id=eq.{uid}&select=id')
            fara_cont.append((s, uid, 'utilizator inexistent' if not exista else 'fără firmă'))

    print()
    if not fara_cont and not fara_marcaj:
        print('✅ Toate plăţile au cont în CRM.')
        return

    for s in fara_marcaj:
        print(f'🟥 {s["id"]} · {s["status"]} · fără `supabase_user_id` în metadata —'
              ' webhook-ul n-are cui să facă contul')
    for s, uid, motiv in fara_cont:
        print(f'🟥 {s["id"]} · {s["status"]} · user {uid} · {motiv}')

    print(f'\n{len(fara_cont) + len(fara_marcaj)} de reparat. Vezi antetul fişierului.')


if __name__ == '__main__':
    main()
