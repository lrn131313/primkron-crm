# Ce înseamnă „Șterge" în CRM Primkron

**Data:** 17 august 2026
**Sursa:** patru cercetări paralele — lege RO + GDPR, norma pieței (5 CRM-uri + 5 programe de
facturare), inventarul codului, și o critică adversarială peste toate trei.
**Rapoartele brute:** `wf_744d30b3-7eb` (legal / normă / inventar / critică).

---

## Punctul de plecare: nu decidem de la zero

Discuția „moale sau definitiv?" a fost deja tranșată în cod, în tăcere: **17 din 21 de entități
se șterg deja definitiv**. Iar baza are deja o opinie proprie, scrisă în 20+ chei străine
(„autorul unui document nu se șterge"), care e **opusul** a ce promit ecranele.

Deci întrebarea reală nu e *„ce înseamnă Șterge"*, ci **„ce n-are voie să dispară niciodată,
și cine are voie să apese"**.

---

## Regula, în trei clase

### Clasa A — Acte cu greutate fiscală. **Nu se șterg niciodată.**

Criteriul nu e „e factură". Criteriul e: **a consumat un număr dintr-un registru**, sau
**a plecat la ANAF**.

| Ce | Criteriul exact | De ce |
|---|---|---|
| Factură emisă | `series_id IS NOT NULL` (numărul a fost luat din seria fiscală) sau `anaf_status ∈ (sent, accepted)` | OMFP 2634/2015 Anexa 1 pct. 24 — numerotare **secvențială**; pct. 14+15 — documentul greșit **se anulează și se păstrează** |
| Factură primită | orice rând din `received_invoices` | e temeiul deducerii TVA; fără ea, TVA-ul dedus cade la control |
| Document/contract semnat | `status = 'signed'` | numărul e secvențial (`generate_contract_number` = `MAX+1`); ștergerea îl **refolosește** |
| Comandă service | orice comandă cu număr | `generate_service_order_number` = `MAX+1` → ștergerea **refolosește** numărul |

**Corecția nu e ștergerea.** Corecția e:
- **anulare** = marcaj de stare + rândul rămâne + numărul rămâne consumat;
- **storno** = rând nou, serie și număr noi, valori negative, cu referință la cel inițial
  (codurile 380 / 381 / 384 din e-Factura).

**Unde se impune: în BAZĂ, prin declanșator.** Nu în RPC, nu în ecran. Măsurat: există **53 de
politici RLS de DELETE** în `public`, iar toate regulile de blocaj trăiesc doar în RPC-uri —
un `.from('invoices').delete()` din client le ocolește pe toate.

**Singura poartă de ieșire:** ștergerea întregii firme la ziua 90 (registrul de păstrare). Acolo
pleacă tot, la instrucțiunea scrisă a dealerului, iar declanșatorul se dă la o parte printr-un
semnal de sesiune pus chiar de `sterge_datele_firmei`.

### Clasa B — Munca dealerului. **„Șterge" înseamnă șterge, definitiv, acum.**

Mașini, clienți, vânzări, sarcini, note, lead-uri, test drive-uri, mesaje, documente atașate.

Aici guvernează regula ownerului: *„noi înștiințăm clienții că orice ștergere nu poate fi
recuperată."* Fără coș, fără drum de întoarcere.

Asta nu e doar preferință — e și poziția corectă de **împuternicit** (GDPR art. 28 alin. (3)
lit. a): un procesator care ține un rând „pentru siguranță", fără instrucțiunea operatorului,
**stabilește el scopul** și devine operator, cu răspundere proprie (art. 28 alin. (10)).

Consecința directă: **cele 10 coloane `deleted_at` fără ceas trebuie ori pornite, ori scoase.**
Un coș fără mașină de gunoi și fără ușă nu e un coș, e o groapă. Azi are 8 rânduri în ea, din
martie și mai 2026, pe care nu le poate scoate nimeni și nu le curăță nimic.

Ștergerea rămâne **blocată** doar acolo unde rândul ține în spate un act din Clasa A — și
blocajul se arată în fereastră, cu numele actului, nu ca eroare brută.

### Clasa C — Cererea GDPR de ștergere. **Nu e butonul „Șterge".**

E un drum separat, care lucrează **pe felii**, nu pe tot dosarul (art. 17 alin. (3) spune
„**în măsura în care**"):

| Felie | Se șterge la cerere? |
|---|---|
| Marketing, consimțământ, newsletter, segmente | **DA, imediat** |
| Notițe comerciale, istoric test-drive, preferințe | **DA** |
| Lead-uri fără factură | **DA** |
| Factură emisă, contract, PV de predare | **NU** — art. 17(3)(b) + L. 82/1991 art. 25 |
| Documente KYC (numerar ≥ 10.000 EUR) | **NU**, 5 ani — L. 129/2019 art. 21 |

Pe ce rămâne, calea corectă e **anonimizarea** (omul dispare din rând, faptul contabil rămâne)
sau **restricționarea prelucrării** (art. 18) — nu ignorarea cererii.

⚠️ Anonimizarea **nu** merge pe factură și pe contract: acolo legea cere păstrarea *tocmai în
formă identificabilă*. O factură fără numele și CUI-ul cumpărătorului nu mai e factură validă.

**Nu se construiește acum.** E o funcție separată, cu ecran propriu. Aici se scrie doar ca să
nu fie confundată cu butonul „Șterge".

---

## Ceasul de păstrare

**Legea 82/1991 art. 25**, formă consolidată din 04.02.2025 (modificat prin Legea 36/2023):
5 ani **calculați de la 1 iulie a anului următor** exercițiului în care au fost întocmite.
Termenele de 10 ani și 50 de ani sunt **abrogate** (Ordinul MF 1447/2023 a scos pct. 38, 39 și
Anexa 4 din OMFP 2634/2015).

Un „5 ani de la data facturii" ar fi greșit cu până la 18 luni.

---

## Ce se strică dacă nu facem asta — măsurat, nu presupus

| # | Ce | Dovada |
|---|---|---|
| 1 | `PKR-2026-0002` (număr fiscal real) se șterge azi prin drumul aplicației. Lista de blocaje e **goală**. Contorul seriei rămâne la 2 → **gol permanent**, imposibil de explicat la control | probă rulată 17 aug, dată înapoi |
| 2 | `received_invoices` — 9 rânduri, zero paznici, zero `deleted_at`, zero funcție de blocaje | critica §1.10 |
| 3 | Numărul de comandă service se **refolosește** azi: `MAX+1` + ștergere definitivă | inventar §4 |
| 4 | Ștergi contractul semnat → cad blocajele pentru vânzare, mașină ȘI client. Poarta se deschide dinăuntru | inventar §5 |
| 5 | În fiecare loc unde rândul e moale, **fișierul e tare**: rândul rămâne, PDF-ul semnat / XML-ul pleacă din depozit. E o evidență care minte — mai rău decât o lipsă | critica §5 |
| 6 | Ecranele se contrazic: aceeași operație e „nu poate fi anulată" în listă și „rămâne în bază" în detaliu; un lead = „mutat în arhivă", zece lead-uri = „nu poate fi anulată" | inventar §🟥1, 🟥2, 🟥3 |

---

## Ordinea de lucru

1. ✅ **Numărul fiscal consumat nu mai poate dispărea** — `trg_numarul_fiscal_nu_dispare`.
2. ✅ **`received_invoices` nu se mai șterge** — `trg_factura_primita_nu_se_sterge`.
3. ✅ **Numărul de comandă service nu se mai refolosește** — `numerele_date` + `urmatorul_numar`.
4. ✅ **Contractul semnat nu mai deschide poarta** — se anulează, prin `cancel_signed_contract`.
5. ✅ **Ecranele spun ce face baza** — `src/lib/stergere/ceSeIntampla.ts`.
6. ✅ **Fișierul nu mai moare de sub rândul care rămâne** — la documentele de service.
7. ✅ **Blocajele se impun și pe ușa din spate** — `trg_paznicul_stergerii` pe 5 mese.
8. ✅ **Coșul: SCOS** — hotărârea ownerului, mai jos.

---

## ✅ Hotărârea ownerului (17 aug 2026): drumul A

> „Când ștergi o intrare, de orice tip din orice modul, se șterge complet din
> baza de date și backend. Nu are rost să se șteargă din UI și să rămână în bază,
> pentru că nu oferim posibilitate de restaurare."

Drumul A, fără ceas pe coș. Motivul e simplu și corect: un coș fără buton de
scoatere nu e un coș, e o groapă. Iar un rând pe care nu-l poate vedea nimeni și
nu-l poate scoate nimeni nu ne apără de nimic — ne face doar să dăm un răspuns
fals dacă un dealer își cere datele (GDPR art. 15).

### Ce s-a făcut, în ordinea care nu strică nimic

Ordinea contează: dacă scoți filtrele înainte să cureți, cele 4 mașini reînvie
în stoc, două dintre ele `sold`.

**Întâi numerele.** `generate_contract_number` lua `MAX+1` peste `public.contracts`
fără filtru pe `deleted_at` — cât timp documentul rămânea în bază, numărul lui
„era rezervat prin prezență". Trecut pe `public.numerele_date` (contorul care nu
merge înapoi, făcut la comenzile de service), sămânța luată o dată din MAX.
Migrarea `20260816231209_numerele_de_document_pe_contor`.

**Apoi ștergerea adevărată.** `delete_contract_with_cascade` face acum
`DELETE FROM public.contracts`, nu `set deleted_at`. Legătura părinte→anexă a
trecut de pe `SET NULL` pe `CASCADE`, pentru că baza însăși refuză o anexă fără
părinte (`contracts_anexa_cere_parinte`) — ștergerea adevărată pica fix acolo.
RPC-ul întoarce acum lista de fișiere (PDF-ul propriu + al anexelor +
atașamentele), iar ecranul le scoate din depozit.
Migrarea `20260816233113_documentul_sters_pleaca_de_tot`.
La fel oportunitățile din pipeline: `usePipelineMutations` face `.delete()`.

**Apoi coșul, golit.** Migrarea `20260816234818_golim_cosul_o_data_pentru_totdeauna`:

| Ce | Câte | Ce s-a făcut | De ce |
|---|---|---|---|
| Client „Test SRL Auto2555" | 1 | șters de tot | ZERO copii — nicio vânzare, niciun contract, nicio factură, nicio oportunitate, niciun test drive |
| Mesaje de echipă | 3 | șterse de tot | n-au copii prin definiție |
| Mașini `STK-2025-001/-004/-005/-009` | 4 | 🟥 **SCOASE DIN COȘ, nu șterse** | vezi mai jos |

**De ce mașinile nu s-au șters.** Sunt ale firmei „Test Dealership SRL"
(CUI RO12345678), care e **activă**, are 48 de mașini vii și 2 oameni. Iar
mașinile au copii **vii și vizibili pe ecran**: 8 comenzi de service, 3 vânzări,
7 test drive-uri, 4 oportunități, 8 rezervări, 1 imagine — **30 de înregistrări**.

Adică: cineva a apăsat „Șterge" în mai, mașina a dispărut din listă, dar vânzarea
ei a rămas pe ecran cu link către o mașină „care nu există". Ștergerea n-a fost
niciodată terminată. Dacă am termina-o acum, am arde 30 de înregistrări pe care
dealerul le vede azi — și, decisiv, `delete_car_cascade` (funcția prin care se
șterge o mașină AZI) **refuză exact mașinile astea**, fix pentru că au vânzări.
Am aplica o regulă pe care produsul a abandonat-o între timp.

Deci ies la lumină. Cele 30 de înregistrări își recapătă mașina, iar dealerul
poate apăsa „Șterge" din nou — și acum aplicația îi spune limpede ce-l oprește.
Verificat înainte: nicio mașină vie nu are același număr de stoc sau același VIN.

**La final, lacătul.** Migrarea `20260816234907_cosul_se_incuie_definitiv`:
`trg_cosul_e_incuiat` pe cele 8 mese refuză orice scriere de `deleted_at`, la
INSERT și la UPDATE. Rubrica NU s-a șters — ar fi însemnat rescrise ~100 de
funcții, 6 vederi și 30 de indecși dintr-o mișcare, exact felul de schimbare care
aduce regresii. Lacătul dă aceeași garanție (rubrica e **provabil** moartă, nu
doar „momentan nefolosită") și lasă curățenia să se facă pe îndelete.

Excepția, singura: `dealerships.deleted_at` — nu e coșul dealerului, e evidența
noastră despre o firmă închisă, pusă de `reconcile_dealership_active_status` la
90 de zile fără abonament. Măsurat: e **singura** funcție din toată baza care mai
scrie `deleted_at`.

**Probat**: 12 probe, 0 erori — refuză pe toate cele 8 mese, refuză și la INSERT,
lasă UPDATE-urile normale să treacă, se dă la o parte la ștergerea întregii firme,
și nu încuie `dealerships`. Paza permanentă: `scripts/verifica-ce-pierzi-la-stergere.py`
(a patra verificare) — se uită și dacă vreo masă nouă și-a deschis coș, și dacă a
ajuns vreun rând înăuntru. Control negativ: scoate `dealerships` din lista albă →
scriptul țipă și iese cu 1.

---

## Ce NU intră aici

- **Cererea GDPR pe felii + anonimizarea** (Clasa C) — funcție separată.
- **Copiile de siguranță.** Supabase Free = zero backup-uri. Asta e o problemă de art. 32
  alin. (1) lit. c) GDPR („capacitatea de a restabili disponibilitatea datelor") **independentă**
  de orice decizie despre butonul Șterge, și e singura din toată discuția care e deja o
  neconformitate azi, nu un risc viitor. Se rezolvă cu bani, nu cu cod.
- **DPA-ul.** Fereastra de ștergere fizică trebuie să fie *instrucțiunea documentată a
  dealerului*, scrisă în contract — nu decizia noastră unilaterală.
