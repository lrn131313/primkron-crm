# Comms dealeri — lansare plan-tier gating (2026-05-26)

Draft-uri pentru anunțul către dealerii activi că modulele sunt acum împărțite pe planurile Silver / Gold / Platinum.

## Audiență

- Dealeri pe **plan Silver** (basic): vor vedea padlock pe 8 module → comm-ul e CRITIC pentru ei
- Dealeri pe **plan Gold** (premium): vor vedea padlock pe 3 module (Facturi, Automatizări, Integrări) → comm-ul e nice-to-have
- Dealeri pe **plan Platinum** (enterprise): nu vor vedea nimic schimbat → nu trimitem comm

## Opțiunea A — Email

### Subiect
`Modulele tale au fost organizate pe planuri • CRM Primkron`

### Conținut

```
Bună!

De azi, CRM-ul Primkron împarte modulele pe trei planuri (Silver / Gold / Platinum), ca să avem prețuri corecte și flexibile pentru orice tip de dealership.

Ce se schimbă pentru tine pe planul {{plan_name}}:

{{#if plan_silver}}
Următoarele module vor apărea cu un lacăt și vor cere upgrade:
• Test Drive & programări
• Emitere documente (CVCS, ofertă, PVR)
• Sarcini pentru echipă
• Mesaje interne
• Service & comenzi de lucru
• Facturare & e-Factura ANAF
• Automatizări
• Integrări
{{/if}}

{{#if plan_gold}}
Următoarele module vor apărea cu un lacăt și vor cere upgrade la Platinum:
• Facturare & e-Factura ANAF + e-Transport
• Alerte automate RCA & ITP
• Manager de cont dedicat + suport 24/7
{{/if}}

Ce rămâne neschimbat: clienții, stocul, lead-urile, rapoartele și echipa ta — toate funcționează la fel.

Vezi toate planurile și diferențele:
👉 https://app.primkron.ro/planuri

Dacă ai întrebări, răspunde la acest email — suntem aici.

Mulțumim,
Echipa Primkron
```

### Cum trimiți

Mergi la Supabase Studio → SQL editor și rulează (înlocuiește `<sender>` cu adresa din Resend domain verified):

```sql
-- Listează dealerii pe planul Silver care primesc email
SELECT d.id, d.company_name, d.email, sp.code AS plan_code
FROM public.dealerships d
JOIN public.subscriptions s ON s.dealership_id = d.id
JOIN public.subscription_plans sp ON sp.id = s.plan_id
WHERE s.status IN ('active','trial','grace')
  AND sp.code = 'basic'
  AND d.email_status = 'valid'
  AND d.cui NOT LIKE 'RO9900000%';  -- exclude test accounts
```

Apoi pentru fiecare row, trimite manual prin **Resend dashboard** (https://resend.com/emails → New email) sau scriptat prin edge function dacă vrei automatizare.

## Opțiunea B — Banner in-app

Banner one-time afișat la următorul login pentru utilizatorii pe planul Silver. Se închide cu X și nu mai apare.

Implementare propusă (NU e implementată — necesită ~30 min cod):

1. Migration nouă: `dealerships.plan_launch_banner_seen_at timestamptz`
2. Component nou: `<PlanLaunchBanner />` în `App.tsx` care:
   - Citește `useSubscriptionStatus()` + dealership flag
   - Afișează banner amber doar dacă `planCode === 'basic'` + `plan_launch_banner_seen_at IS NULL`
   - La X → setează `plan_launch_banner_seen_at = now()`
3. Banner content (RO):
   ```
   📦 Modulele sunt acum organizate pe planuri
   Pe planul Silver, 8 module sunt disponibile cu upgrade.
   [Vezi planuri →]  [X]
   ```

Cere-mi explicit dacă vrei să implementez varianta asta — e o feature mică, ~30 min + 1 migration.

## Recomandare

**Email-ul (Opțiunea A) e suficient pentru ~5 dealeri.** Banner-ul ar fi util la 50+ dealeri sau dacă ai un trial-to-paid funnel. La scara curentă, email-ul individualizat e mai personal și nu necesită cod nou.
