-- 🟥 Factura PRIMITĂ nu se mai șterge. E temeiul deducerii TVA.
--
-- Măsurat 17 aug 2026: `public.received_invoices` are 9 rânduri în producție —
-- facturi descărcate din SPV prin `anaf-proxy` — și ZERO paznici: nicio coloană
-- `deleted_at`, nicio funcție de blocaje, o politică RLS de DELETE deschisă
-- pentru oricine trece de `can_manage_users`. E masa cu cea mai mare expunere
-- fiscală pe rând din tot proiectul, și singura complet nepăzită.
--
-- Comparație: e chitanța pe care ai primit-o de la furnizor. TVA-ul dedus stă pe
-- ea. Dacă o arunci, la control nu mai ai cu ce dovedi deducerea — se respinge,
-- cu accesorii.
--
-- De ce nu strică nimănui blocajul:
--   · sincronizarea din SPV e idempotentă — `UNIQUE (dealership_id, anaf_message_id)`,
--     deci o factură nu se dublează și nu trebuie ștearsă ca să fie reluată;
--   · pentru „nu mă interesează" există deja starea `ignored`, folosită azi;
--   · `deleteReceived` din `useReceivedInvoices.ts` NU era chemat de niciun ecran —
--     era doar o ușă lăsată deschisă, fără clanță pe dinăuntru.

-- Poarta comună a tuturor paznicilor de acte fiscale: ziua 90 din registrul de
-- păstrare, când pleacă TOATĂ firma la instrucțiunea scrisă a dealerului.
-- Scrisă o singură dată — altfel aceeași condiție ajunge copiată în patru
-- funcții și una din ele rămâne în urmă.
create or replace function public.pleaca_toata_firma()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('primkron.pleaca_toata_firma', true), '') = 'da';
$$;

comment on function public.pleaca_toata_firma() is
  'Semnalul de sesiune aprins de sterge_datele_firmei. Aprins = pleacă toată firma, paznicii de acte fiscale se dau la o parte.';


create or replace function public.numarul_fiscal_nu_dispare()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.pleaca_toata_firma() then
    return old;
  end if;

  if old.series_id is not null then
    raise exception
      'Factura % a luat numărul din seria fiscală. Un număr consumat nu se mai poate șterge — ar rămâne un gol în numerotare.',
      coalesce(nullif(old.invoice_number, ''), old.id::text)
      using errcode = '23514',
            hint = 'Dacă factura e greșită: anuleaz-o (rămâne în evidență, cu numărul ei) sau emite un storno.';
  end if;

  if coalesce(old.anaf_status, '') in ('sent', 'accepted') then
    raise exception
      'Factura % a plecat deja la ANAF (%). Nu se mai poate șterge.',
      coalesce(nullif(old.invoice_number, ''), old.id::text), old.anaf_status
      using errcode = '23514',
            hint = 'Corecția se face doar prin storno, cu serie și număr noi.';
  end if;

  return old;
end;
$$;


create or replace function public.factura_primita_nu_se_sterge()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.pleaca_toata_firma() then
    return old;
  end if;

  raise exception
    'Factura primită % nu se poate șterge — pe ea stă deducerea de TVA.',
    coalesce(nullif(old.invoice_number, ''), old.anaf_message_id, old.id::text)
    using errcode = '23514',
          hint = 'Dacă nu te interesează, treci-o pe „Ignorat" — rămâne în evidență, dar iese din lucru.';
end;
$$;

drop trigger if exists trg_factura_primita_nu_se_sterge on public.received_invoices;
create trigger trg_factura_primita_nu_se_sterge
  before delete on public.received_invoices
  for each row execute function public.factura_primita_nu_se_sterge();
