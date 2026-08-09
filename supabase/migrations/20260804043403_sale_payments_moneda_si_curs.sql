-- Fiecare încasare își poartă moneda și cursul, îngheţate la introducere.
--
-- De ce pe încasare și nu pe afacere: art. 282 Cod fiscal face TVA-ul exigibil
-- la DATA ÎNCASĂRII avansului, iar art. 290 leagă cursul de data exigibilității.
-- Un dosar cu avans în august și rest în septembrie are legal DOUĂ cursuri, nu
-- unul. Cursul nu aparține afacerii, ci fiecărei încasări în parte.
--
-- Înainte, `sale_payments.amount` era presupus EURO fără nicio coloană care s-o
-- spună, iar rapoartele îl converteau cu cursul de AZI — deci aceeași încasare
-- de acum șase luni raporta altă sumă în fiecare dimineață.

alter table public.sale_payments
  add column if not exists currency text not null default 'RON',
  add column if not exists exchange_rate numeric,
  add column if not exists rate_mode text,
  add column if not exists rate_date date;

alter table public.sale_payments
  drop constraint if exists sale_payments_currency_check;
alter table public.sale_payments
  add constraint sale_payments_currency_check check (currency in ('RON', 'EUR'));

alter table public.sale_payments
  drop constraint if exists sale_payments_rate_mode_check;
alter table public.sale_payments
  add constraint sale_payments_rate_mode_check
    check (rate_mode is null or rate_mode in ('bnr', 'bnr_plus1', 'manual'));

-- Curs pozitiv sau deloc. Un zero ar trece tăcut prin înmulțire și ar face o
-- încasare reală să valoreze nimic.
alter table public.sale_payments
  drop constraint if exists sale_payments_exchange_rate_check;
alter table public.sale_payments
  add constraint sale_payments_exchange_rate_check
    check (exchange_rate is null or exchange_rate > 0);

-- O încasare în euro fără curs n-are echivalent în lei. Se cere doar pentru
-- rândurile NOI: `NOT VALID` lasă neatinse cele 12 vechi, care n-au curs
-- fiindcă nici coloana nu exista. Datele vechi nu sunt criteriu de design.
alter table public.sale_payments
  drop constraint if exists sale_payments_euro_are_curs;
alter table public.sale_payments
  add constraint sale_payments_euro_are_curs
    check (currency <> 'EUR' or exchange_rate is not null) not valid;

comment on column public.sale_payments.currency is
  'Moneda în care a intrat suma. Implicit RON.';
comment on column public.sale_payments.exchange_rate is
  'Lei pentru un euro, îngheţat la data plății. Imutabil după prima scriere.';
comment on column public.sale_payments.rate_mode is
  'Cum a fost ales cursul: bnr | bnr_plus1 | manual. Se tipărește pe documente.';
comment on column public.sale_payments.rate_date is
  'Ziua căreia îi aparține cursul BNR folosit. Poate fi ANTERIOARĂ plății: '
  'weekendul n-are curs propriu, se ia ultimul publicat (art. 290 Cod fiscal).';

-- Îngheţarea e reală doar dacă nu se poate rescrie. Fără garda asta, „curs
-- îngheţat" ar fi doar o intenție, iar o marjă istorică s-ar putea schimba
-- printr-o editare obișnuită.
create or replace function public.prevent_payment_fx_overwrite()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if OLD.exchange_rate is not null
     and NEW.exchange_rate is distinct from OLD.exchange_rate then
    raise exception
      'Cursul unei încasări nu se mai poate schimba după ce a fost înregistrat (încasare: %)',
      OLD.id;
  end if;
  return NEW;
end
$$;

drop trigger if exists trg_prevent_payment_fx_overwrite on public.sale_payments;
create trigger trg_prevent_payment_fx_overwrite
  before update on public.sale_payments
  for each row execute function public.prevent_payment_fx_overwrite();
