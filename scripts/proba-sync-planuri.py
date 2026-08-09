"""Proba cap-coadă: site de prezentare -> Stripe -> CRM.

    python3 scripts/proba-sync-planuri.py

RULEAZĂ MANUAL, NU ÎN CI. Face un abonament REAL în contul de test Stripe
şi mişcă planul contului de probă Gold în baza LIVE. La final îl pune la
loc, dar dacă pică la mijloc, contul rămâne pe alt plan — se repară cu:

    plan gold, stare active, prin sync_subscription_from_site

Ce dovedeşte: că schimbarea planului pe site ajunge în tabelul de
abonamente al CRM-ului, de care atârnă ce module se deschid. Înainte de
7 aug 2026 nu ajungea decât la prima cumpărare — vezi migrarea
20260807014500 şi `web/src/lib/crm-sync.ts` din site.

Citeşte singur `.env.local`, deci nicio parolă nu trece prin linia de comandă.
"""

import json
import pathlib
import time
import urllib.error
import urllib.parse
import urllib.request

env = {}
for l in pathlib.Path('.env.local').read_text().splitlines():
    if '=' in l and not l.strip().startswith('#'):
        k, _, v = l.partition('=')
        env[k.strip()] = v.strip().strip('"').strip("'")

SK = env['STRIPE_SECRET_KEY_TEST']
URL = env['VITE_SUPABASE_URL'].rstrip('/')
SRV = env['SUPABASE_SERVICE_ROLE_KEY']
ANON = env.get('VITE_SUPABASE_ANON_KEY') or env.get('VITE_SUPABASE_PUBLISHABLE_KEY')

PRET = {
    'silver': 'price_1TSK5BDI89ULigW3UddEP5E7',
    'gold': 'price_1TSK5CDI89ULigW3JfaBeXlB',
    'platinum': 'price_1TSK5EDI89ULigW3iKTRUVVW',
}


def stripe(cale, date=None, metoda=None):
    corp = urllib.parse.urlencode(date, doseq=True).encode() if date is not None else None
    c = urllib.request.Request('https://api.stripe.com/v1/' + cale, data=corp,
                               method=metoda, headers={'Authorization': f'Bearer {SK}'})
    try:
        return json.load(urllib.request.urlopen(c, timeout=30))
    except urllib.error.HTTPError as e:
        return json.load(e)


def planul_din_crm(dealership_id):
    """Ce plan şi ce stare vede poarta CRM-ului chiar acum."""
    cale = (f'{URL}/rest/v1/subscriptions?dealership_id=eq.{dealership_id}'
            '&select=status,subscription_plans(code,name)&order=created_at.desc&limit=1')
    c = urllib.request.Request(cale, headers={'apikey': SRV, 'Authorization': f'Bearer {SRV}'})
    d = json.load(urllib.request.urlopen(c, timeout=25))
    if not d:
        return (None, None)
    return (d[0]['subscription_plans']['code'], d[0]['status'])


def asteapta(dealership_id, plan_asteptat=None, stare_asteptata=None, secunde=45):
    """Webhook-urile nu vin instant. Ne uităm repetat, până se schimbă sau expiră."""
    pana = time.time() + secunde
    ultim = None
    while time.time() < pana:
        ultim = planul_din_crm(dealership_id)
        plan_ok = plan_asteptat is None or ultim[0] == plan_asteptat
        stare_ok = stare_asteptata is None or ultim[1] == stare_asteptata
        if plan_ok and stare_ok:
            return True, ultim
        time.sleep(3)
    return False, ultim


# --- cine e cobaiul -------------------------------------------------------
c = urllib.request.Request(f'{URL}/auth/v1/token?grant_type=password',
    data=json.dumps({'email': env['TEST_GOLD_EMAIL'], 'password': env['TEST_GOLD_PASSWORD']}).encode(),
    headers={'Content-Type': 'application/json', 'apikey': ANON})
d = json.load(urllib.request.urlopen(c, timeout=25))
UID = d['user']['id']

c = urllib.request.Request(f'{URL}/rest/v1/profiles?id=eq.{UID}&select=dealership_id',
                           headers={'apikey': SRV, 'Authorization': f'Bearer {SRV}'})
DEALER = json.load(urllib.request.urlopen(c, timeout=25))[0]['dealership_id']

inainte = planul_din_crm(DEALER)
print(f'  cobai: contul de probă Gold — plan {inainte[0]}, stare {inainte[1]}')
print()

client = stripe('customers', {'name': 'PROBA SYNC - se sterge',
                              'metadata[supabase_user_id]': UID})
# Perioadă de probă: abonamentul porneşte fără card, deci nu plătim nimic
# ca să testăm. Schimbările de plan produc aceleaşi evenimente.

rezultate = []

# --- 1. abonament nou pe Silver ------------------------------------------
ab = stripe('subscriptions', {
    'customer': client['id'], 'items[0][price]': PRET['silver'],
    'metadata[supabase_user_id]': UID, 'metadata[plan]': 'silver',
    'trial_period_days': '15',
    'trial_settings[end_behavior][missing_payment_method]': 'cancel',
})
if 'error' in ab:
    print('  🟥 nu pot crea abonamentul:', ab['error'].get('message')); raise SystemExit(1)
ok, vazut = asteapta(DEALER, plan_asteptat='basic')
rezultate.append(('abonament nou pe Silver  -> CRM „basic"', ok, vazut))
print(f'  {"✅" if ok else "🟥"} abonament nou pe Silver   → CRM vede: {vazut}')

# --- 2. upgrade la Platinum ----------------------------------------------
articol = ab['items']['data'][0]['id']
stripe(f"subscriptions/{ab['id']}", {
    'items[0][id]': articol, 'items[0][price]': PRET['platinum'],
    'proration_behavior': 'none',
})
ok, vazut = asteapta(DEALER, plan_asteptat='enterprise')
rezultate.append(('upgrade la Platinum      -> CRM „enterprise"', ok, vazut))
print(f'  {"✅" if ok else "🟥"} upgrade la Platinum       → CRM vede: {vazut}')

# --- 3. downgrade la Gold ------------------------------------------------
ab2 = stripe(f"subscriptions/{ab['id']}")
articol = ab2['items']['data'][0]['id']
stripe(f"subscriptions/{ab['id']}", {
    'items[0][id]': articol, 'items[0][price]': PRET['gold'],
    'proration_behavior': 'none',
})
ok, vazut = asteapta(DEALER, plan_asteptat='premium')
rezultate.append(('downgrade la Gold        -> CRM „premium"', ok, vazut))
print(f'  {"✅" if ok else "🟥"} downgrade la Gold         → CRM vede: {vazut}')

# --- 4. anulare ----------------------------------------------------------
stripe(f"subscriptions/{ab['id']}", metoda='DELETE')
ok, vazut = asteapta(DEALER, stare_asteptata='cancelled')
rezultate.append(('anulare                  -> CRM „cancelled"', ok, vazut))
print(f'  {"✅" if ok else "🟥"} anulare                   → CRM vede: {vazut}')

# --- curăţenie -----------------------------------------------------------
print()
stripe(f"customers/{client['id']}", metoda='DELETE')
c = urllib.request.Request(f'{URL}/rest/v1/rpc/sync_subscription_from_site',
    data=json.dumps({'p_user_id': UID, 'p_plan': 'gold', 'p_stripe_status': 'active'}).encode(),
    headers={'Content-Type': 'application/json', 'apikey': SRV, 'Authorization': f'Bearer {SRV}'})
urllib.request.urlopen(c, timeout=25)
dupa = planul_din_crm(DEALER)
print(f'  contul de probă pus la loc: plan {dupa[0]}, stare {dupa[1]}   '
      f'{"✅" if dupa == inainte else "🟥 DIFERIT de cum era: " + str(inainte)}')

print()
picate = [r for r in rezultate if not r[1]]
print(f'  ==> {len(rezultate) - len(picate)}/{len(rezultate)} treceri reuşite')
