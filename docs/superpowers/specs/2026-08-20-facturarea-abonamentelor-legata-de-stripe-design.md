# Facturarea abonamentelor, legată de Stripe

**Data:** 20 august 2026 · **Hotărât cu ownerul** în sesiunea din 19–20 august.

## Regula, într-o propoziție

**Factura urmează ACCESUL, nu banii.** Dacă i-am dat luna, o facturăm — chiar
dacă n-a plătit-o. Dacă nu i-am dat-o, n-avem ce factura.

Verificat la sursă (Cod fiscal art. 281–282): la servicii care curg în timp,
faptul generator e **expirarea perioadei pentru care s-a convenit plata,
indiferent dacă beneficiarul a folosit sau nu serviciul**. Deci factura se naște
din perioada dată, nu din încasare.

## Cine e casa de bani

**Stripe.** El taie factura lui, încearcă plata, reîncearcă după orarul lui.
Noi nu construim niciun motor de încasare — două programe care încearcă să ia
aceiaşi bani de pe acelaşi card înseamnă două adevăruri despre cine a plătit.

Rolul nostru: **ascultăm ce spune Stripe şi oglindim pe factura fiscală
românească.**

## Tabelul de decizie (complet)

| Stripe spune | starea abonamentului | ce facem cu factura | acces |
|---|---|---|---|
| prima plată a mers | `active` | emitem, **achitată** | da |
| **prima plată a picat** | `expired` | **NIMIC** | nu |
| reînnoirea a mers | `active` | emitem, **achitată** | da |
| reînnoirea a picat | `suspended` | emitem **cu scadenţă +5 zile** | da, încă 5 zile |
| a reîncercat şi a mers | `active` | **notăm plata pe factura EXISTENTĂ** | da |
| scadenţa a trecut, tot nimic | `expired` | **STORNĂM factura** | nu |

Trei lucruri de reţinut din tabel:

1. **Prima plată picată nu produce factură.** Omul n-a intrat niciodată în CRM,
   nu i-am dat nicio zi de serviciu. Dacă am emite, am datora TVA pentru ceva ce
   nu s-a întâmplat. Codul face deja asta corect: `incomplete` → `expired`.
2. **Reînnoirea picată produce factură**, fiindcă omul RĂMÂNE înăuntru —
   `suspended` e printre stările care dau acces. Îi dăm serviciul, i-l facturăm.
3. **Plata târzie nu produce a doua factură.** Un act cu număr fiscal nu se
   rescrie; plata se NOTEAZĂ pe el.

## Cele două date sunt UNA singură

Owner, 20 aug: *„Accesul continuă cu +5 zile după expirarea abonamentului ca și
cum, scadența tot 5 zile."*

**Scadenţa = ziua în care se taie accesul.** Un singur număr, un singur înţeles:
cât timp ai de plătit, ai şi acces. Când expiră unul, expiră amândouă.

## Stornarea (hotărârea ownerului: varianta A)

Dacă n-a plătit până la scadenţă, **stornăm factura în acelaşi pas în care tăiem
accesul**.

De ce: i-am facturat o lună întreagă, dar i-am dat 5 zile. Fără stornare, actul
rămâne pentru un serviciu neprestat, iar **TVA-ul de pe el se datorează
oricum** — 87 lei din buzunar la un abonament de 414. Stornarea închide curat.

## ✅ Starea construcţiei (20 august 2026)

Toate cele opt bucăţi de mai jos sunt **construite şi probate pe bază**, în
tranzacţii anulate. Migrările, în ordine:

| migrare | ce face |
|---|---|
| `20260820034936` | `invoices.paid_at` — locul în care scrie că s-a plătit |
| `20260820035320` | graţia devine UN număr: `fereastra_de_gratie()` = 5 zile; cele două `7 days` din reconciliere dispar |
| `20260820040535` | scadenţa = ziua închiderii uşii (`accesul_se_inchide_la`), nu `current_date` |
| `20260820040715` | factura ACHITATĂ nu mai cere bani peste un an |
| `20260820040844` | previzualizarea nu mai are listă de câmpuri scrisă de mână (16 lipseau) |
| `20260820041134` | `stripe_invoice_id` + `stripe_hosted_invoice_url` + lacăt unic |
| `20260820041313` | stornarea automată la scadenţă depăşită, cu tăierea accesului în acelaşi pas |
| `20260820041402` | tura de noapte a stornării: 00:05, înaintea reconcilierii de la 00:10 |
| `20260820041650` | emiterea la semnal Stripe; miezul emiterii devine funcţie comună |
| `20260820043325` | lista de administrare arată scadenţa şi dacă s-a plătit |

În TypeScript: `src/lib/subscription/gratie.ts` (numărul, o dată),
`termenulDePlata` din şablon (citeşte `paid_at`), butonul „Plătește" în
`Setări → Plan`, blocul de factură neachitată pe `primkron.ro/cont`, şi
`oglindesteFacturaStripeInCrm` în vestitorul site-ului.

**Rămâne, ANUME netratat:** un eşec de emitere se vede doar în jurnalul
site-ului şi prin lipsa facturii din lista de administrare. Când clopoţelul
ownerului capătă expeditor, de acolo trebuie trimis anunţul.

## 🟥 Ceasul de 7 zile care există deja

`reconcile_dealership_active_status` (cron zilnic, 00:10) are **7 zile scrise de
mână**, de două ori:

```sql
AND s.current_period_end + INTERVAL '7 days' > now()
```

Lucrează pe `dealerships.is_active`, nu pe starea abonamentului — iar uşa CRM-ului
se uită la starea abonamentului. Deci sunt deja două ceasuri pe acelaşi drum.

**Cerinţă:** fereastra de graţie devine **UN singur număr, într-un singur loc**
(5 zile), iar cele două `7 days` se aliniază la el sau dispar. Nu se adaugă un
al treilea număr.

## Ce lipseşte (lista completă)

### În bază

1. **`invoices.paid_at`** (`timestamptz null`) — când s-a plătit. Fără ea,
   cuvântul „achitată" de pe hârtie n-are de unde fi citit; azi e scris fix în
   şablon (`SablonFacturaAbonament.tsx:129`).
2. **`invoices.stripe_hosted_invoice_url`** (`text null`) — adresa de plată pe
   care Stripe o dă pe factura lui. Ăsta e butonul Pay; nu construim pagină de
   plată proprie.
3. **Scadenţa calculată**, nu `current_date`. În
   `admin_genereaza_factura_abonament` scadenţa e azi, indiferent de caz.
4. **Fereastra de graţie ca o singură constantă**, folosită şi de emitere, şi de
   tăierea accesului, şi de reconciliere.
5. **Funcţia de stornare automată** — găseşte facturile neplătite cu scadenţa
   trecută, le stornează şi trece abonamentul pe `expired`, într-o singură
   tranzacţie.

### În legătura cu Stripe

6. **Emitere automată la semnal**, nu din buton. Azi singurul apelant e ecranul
   de administrare (`useFacturiAbonamente.ts:140`); **nicio sarcină programată
   nu emite facturi** — măsurat pe cele 11 din `cron.job`.
   Semnalele: `invoice.payment_succeeded` → factură achitată ·
   `invoice.payment_failed` → factură cu scadenţă.
   ⚠️ Ascultătorul lor trăieşte în depozitul **site-ului**
   (`web/src/app/api/stripe/webhook/route.ts`), nu în CRM.

### Pe ecran

7. **Butonul Pay**, în două locuri: fişa de cont din CRM şi `/cont` de pe
   primkron.ro, pe rândul facturii neplătite. Duce la adresa de la Stripe.
8. **Şablonul citeşte, nu afirmă** — „achitată" vs. data scadenţei, din
   `paid_at`.

## Ce e deja reparat (19–20 aug)

| | |
|---|---|
| `20260818195334` | dealerul cu plata picată dispărea din lista de facturat — filtrul cerea `grace`, o stare imposibilă, şi excludea `suspended` |
| `20260820014948` | banca ieşea GOALĂ pe actul emis: cheia se citea `bank`, numele adevărat e `bank_name` |
| — | antetul PRIMKRON completat în bază: 2 conturi, capital 200, telefon, e-mail |

## Rest de lămurit

- ~~Capitalul social şi sigla nu ajung pe factura de abonament.~~ ✅ rezolvat
  (`20260820030120`).
- ~~U.M. rămâne `BUC`.~~ ✅ `LUNA` (`20260820030120`).
- **ANAF e blocat pe o persoană, nu pe cod** — certificatul se emite unui
  reprezentant legal, iar ownerul încă nu e în firmă. Mediul de test NU e
  portiţă: cere acelaşi certificat.

## Ce NU face specul ăsta

- Nu construieşte motor de plată. Stripe încasează, noi oglindim.
- Nu atinge factura dealerului către cumpărătorul de maşină.
- Nu porneşte trimiterea la ANAF.
