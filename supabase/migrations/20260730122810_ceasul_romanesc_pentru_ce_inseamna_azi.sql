-- „Azi" înseamnă azi în România, nu azi în Greenwich.
--
-- # Ce se vedea
--
-- Ceasul bazei de date e pe UTC (`show timezone` → UTC), iar România e cu 2 ore
-- înainte iarna și 3 vara. Deci pentru orice lucru făcut între miezul nopții și
-- ora 2–3 dimineața, baza de date credea că e încă ziua de ieri:
--
--   * o comandă de service deschisă pe 1 ianuarie la 00:30 primea numărul
--     `SR-2026-…` în loc de `SR-2027-…`;
--   * o factură fără dată de emitere, emisă în același interval, lua anul
--     trecut în numărul ei — iar numărul de factură e declarat la ANAF;
--   * o stornare făcută pe 1 ianuarie era RESPINSĂ cu „data stornării nu poate
--     fi în viitor", fiindcă pentru baza de date era încă 31 decembrie;
--   * o livrare confirmată la 00:30 se scria cu data de ieri. Asta nu e o dată
--     pe an, e în FIECARE noapte.
--
-- # Cum se repară fără să rescriem unsprezece funcții
--
-- `ALTER FUNCTION … SET timezone` pune ceasul DOAR pentru funcția aceea, cât
-- durează apelul. Corpul rămâne neatins, deci nu există risc de transcriere
-- greșită — iar sesiunea (și restul aplicației) rămâne pe UTC.
--
-- Dovedit înainte de a scrie migrația, pe o funcție de probă:
--   fără ALTER: „UTC | 2026-07-30 12:27:11+00"
--   cu ALTER:   „Europe/Bucharest | 2026-07-30 15:27:16+03", sesiunea tot UTC.
--
-- Control pozitiv după aplicare: o comandă de service inserată cu numărul gol,
-- într-o tranzacție anulată, a primit `SR-2026-0023` — deci funcția merge în
-- continuare.
--
-- ⚠️ Datele stocate NU se schimbă: `timestamptz` se ține în UTC oricum. Se
-- schimbă doar ce înseamnă „azi" ÎNĂUNTRUL acestor funcții.
--
-- `generate_contract_number` rezolvă același lucru scriind explicit
-- `now() AT TIME ZONE 'Europe/Bucharest'` (migrația 20260730110737) — a fost
-- reparată prima, când încă nu știam de unealta asta. Amândouă sunt corecte;
-- cine adaugă o funcție nouă cu „azi" în ea să folosească mecanismul de aici.

-- Numere de document: anul din număr trebuie să fie anul dealerului.
ALTER FUNCTION public.generate_service_order_number() SET timezone TO 'Europe/Bucharest';
ALTER FUNCTION public.get_next_invoice_number(uuid) SET timezone TO 'Europe/Bucharest';
ALTER FUNCTION public.emite_factura(uuid, uuid) SET timezone TO 'Europe/Bucharest';
ALTER FUNCTION public.create_storno_invoice(uuid, date, text, text) SET timezone TO 'Europe/Bucharest';

-- Date scrise în rânduri: livrarea, închiderea unei oportunități, nota de anulare.
ALTER FUNCTION public.fn_validate_delivery() SET timezone TO 'Europe/Bucharest';
ALTER FUNCTION public.apply_sold_car_cascade(uuid, uuid, uuid) SET timezone TO 'Europe/Bucharest';
ALTER FUNCTION public.pipeline_update_deal(uuid, jsonb, text, timestamptz) SET timezone TO 'Europe/Bucharest';
ALTER FUNCTION public.cancel_signed_contract(uuid, text, text, jsonb) SET timezone TO 'Europe/Bucharest';

-- Ceasurile care numără zile pentru notificări: „test drive-urile de azi",
-- „ITP expiră în N zile", „abonamentul expiră". Aici greșeala nu strică date,
-- dar face mesajul să mintă cu o zi.
ALTER FUNCTION public.notify_test_drives_today() SET timezone TO 'Europe/Bucharest';
ALTER FUNCTION public.check_itp_rca_expiring() SET timezone TO 'Europe/Bucharest';
ALTER FUNCTION public.send_subscription_expiry_notifications() SET timezone TO 'Europe/Bucharest';
