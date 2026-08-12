-- Poarta cerea dovada si atunci cand usa nu se deschidea de fapt.
--
-- 🟥 Ce se intampla: un dealer vechi, cu abonament `expired` si fara dovada
-- scrisa (rand intrat prin seed, inainte ca regula sa existe), isi anuleaza
-- abonamentul la Stripe. Webhook-ul trimite starea `canceled`, care in CRM
-- devine `cancelled` — o stare din lista celor „cu acces". Poarta se uita DOAR
-- la cuvant, vede o stare cu acces fara dovada, si arunca:
--
--     23514: Abonament fara dovada platii: starea „cancelled" da acces…
--
-- Urmarea: RPC-ul crapa, webhook-ul ii raspunde lui Stripe cu 500, iar Stripe
-- REINCEARCA trei zile la rand. O anulare banala ar fi tinut o alarma aprinsa
-- trei zile.
--
-- De ce era gresit: `cancelled` da acces doar cat timp perioada platita nu s-a
-- terminat. Daca `current_period_end` e deja in trecut, usa e inchisa oricum —
-- cuvantul „cancelled" nu deschide nimic. Poarta cerea deci o dovada pentru un
-- acces care nu exista.
--
-- Comparatie: paznicul cerea legitimatie cuiva care nici macar nu intra pe usa,
-- ci trecea pe langa ea.
--
-- Reparatia: se intreaba `abonamentul_da_acces(stare, pana_cand)` — ACEEASI
-- functie pe care o foloseste si poarta CRM-ului si numaratoarea. Adica starea
-- SI ceasul, nu doar starea. Un singur loc unde scrie ce inseamna „are acces".
--
-- Defectul e de azi (12 aug 2026), din migrarea `accesul_cere_dovada_platii`.
-- N-a apucat sa faca rau: niciun dealer vechi n-a anulat intre timp.
--
-- Probat dupa reparatie, in tranzactii date inapoi:
--   ✅ anulare pe rand vechi expirat → trece, se noteaza anularea, acces = fals
--   🟥 abonament activ 365 de zile fara dovada → tot respins (poarta n-a slabit)

create or replace function public.abonamentul_cere_dovada_platii()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  /* 🟥 Aici se intreba doar `stare_cu_acces(new.status)` — adica numai
     cuvantul. Dar o stare „cu acces" pe o perioada deja incheiata nu deschide
     nicio usa. Se intreaba acum starea SI ceasul, cu aceeasi functie pe care o
     foloseste poarta CRM-ului. */
  if not public.abonamentul_da_acces(new.status, new.current_period_end) then
    return new;
  end if;

  -- Dovada 1: au intrat bani.
  if new.activated_at is not null then
    return new;
  end if;

  -- Dovada 2: e o probă anume, cu termen scris.
  if new.status = 'trial' and new.trial_ends_at is not null then
    return new;
  end if;

  /* Rândurile vechi rămân neatinse — sunt dealeri intraţi prin seed, înainte
     ca regula să existe. Le lăsăm în pace atâta timp cât nu li se deschide uşa
     mai departe: nu reparăm trecutul, dar nu-l lăsăm nici să crească. */
  if tg_op = 'UPDATE'
     and public.abonamentul_da_acces(old.status, old.current_period_end)
     and new.current_period_end <= old.current_period_end then
    return new;
  end if;

  /* Aici se deschide uşa ACUM, fără motiv scris. Dacă o deschide Primkron, e o
     decizie de om — o notăm, ca rândul să nu rămână fără explicaţie.
     Pe calea Stripe (`service_role`) `auth.uid()` e gol, deci asta nu se
     aplică: acolo dovada rămâne plata. */
  if public.has_role(auth.uid(), 'saas_admin'::public.app_role) then
    new.activated_at := now();
    return new;
  end if;

  raise exception
    'Abonament fără dovada plăţii: starea „%" dă acces până pe %, dar rândul nu are nici activated_at, nici o probă cu termen.',
    new.status, new.current_period_end
    using errcode = '23514',
          hint = 'Plata scrie activated_at. O probă scrie trial_ends_at. Altfel, starea trebuie să fie expired.';
end;
$function$;
