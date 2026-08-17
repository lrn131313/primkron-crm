-- 🗑️ Golim coşul. O dată, pentru totdeauna.
--
-- Owner, 17 aug 2026: „când ştergi o intrare, de orice tip din orice modul, se
-- şterge complet din baza de date şi backend. Nu are rost să se şteargă din UI
-- şi să rămână în bază, pentru că nu oferim posibilitate de restaurare."
--
-- Ce se vedea: 8 rânduri care nu mai apar nicăieri în aplicaţie, dar ocupă loc
-- în bază de luni de zile. Nimeni nu le poate vedea, nimeni nu le poate scoate,
-- nimeni nu ştie că există. Un dealer care ne întreabă „ce date aveţi despre
-- mine?" (are dreptul, GDPR art. 15) ar primi un răspuns fals.
--
-- Comparaţie: e ca un sertar încuiat într-un birou pe care l-ai vândut. Nu poţi
-- să-l deschizi, nu poţi să-l goleşti, dar tot al tău e ce e înăuntru.
--
-- ## Cele trei feluri de rânduri, tratate diferit
--
-- **1. Clienţi (1 rând)** — „Test SRL Auto2555". Măsurat: ZERO copii. Nicio
--    vânzare, niciun contract, nicio factură, nicio oportunitate, niciun test
--    drive. Pleacă de tot; nu strică nimic.
--
-- **2. Mesaje de echipă (3 rânduri)** — mesaje şterse din chat. N-au copii prin
--    definiţie. Pleacă de tot.
--
-- **3. Maşini (4 rânduri)** — 🟥 ASTEA NU SE ŞTERG. Se scot din coş, adică
--    REDEVIN VIZIBILE.
--
--    De ce, măsurat: cele 4 maşini (STK-2025-001, -004, -005, -009) sunt ale
--    firmei „Test Dealership SRL" (CUI RO12345678), care e ACTIVĂ, are 48 de
--    maşini vii şi 2 oameni. Iar maşinile au copii VII şi VIZIBILI în aplicaţie:
--    8 comenzi de service, 3 vânzări, 7 test drive-uri, 4 oportunităţi, 8
--    rezervări şi o imagine.
--
--    Adică: cineva a apăsat „Şterge" în mai, maşina a dispărut din listă, dar
--    vânzarea ei a rămas pe ecran, comanda de service a rămas pe ecran, şi
--    fiecare dintre ele are un link către o maşină care „nu există". Ştergerea
--    n-a fost niciodată terminată.
--
--    Dacă am termina-o acum, am arde 30 de înregistrări pe care dealerul le
--    vede azi pe ecran. Şi nu doar că ar fi urât — `delete_car_cascade`, funcţia
--    prin care se şterge o maşină AZI, REFUZĂ exact maşinile astea, fix pentru
--    că au vânzări. Adică am aplica o regulă pe care produsul a abandonat-o
--    între timp.
--
--    Deci le scoatem la lumină. Cele 30 de înregistrări îşi recapătă maşina,
--    iar dealerul poate apăsa „Şterge" din nou — şi de data asta aplicaţia îi
--    va spune limpede ce-l opreşte.
--
--    Verificat înainte: nicio maşină vie nu are acelaşi număr de stoc sau
--    acelaşi VIN, deci nu se ciocnesc.

-- 1. Clientul fără copii — pleacă. Condiţiile „not exists" nu sunt paranoia:
--    dacă între măsurătoare şi rulare cineva îi ataşează ceva, rândul rămâne
--    şi migrarea nu crapă.
delete from public.customers
 where deleted_at is not null
   and not exists (select 1 from public.sales s           where s.customer_id  = customers.id)
   and not exists (select 1 from public.contracts ct      where ct.customer_id = customers.id)
   and not exists (select 1 from public.invoices i        where i.customer_id  = customers.id)
   and not exists (select 1 from public.sales_pipeline sp where sp.customer_id = customers.id)
   and not exists (select 1 from public.test_drives td    where td.customer_id = customers.id);

-- 2. Mesajele şterse din chat — pleacă.
delete from public.team_messages where deleted_at is not null;

-- 3. Maşinile — ies din coş, redevin vizibile împreună cu tot ce atârnă de ele.
update public.cars set deleted_at = null where deleted_at is not null;
