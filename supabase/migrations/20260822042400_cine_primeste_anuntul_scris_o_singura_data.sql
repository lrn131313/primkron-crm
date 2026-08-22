-- Cine primeşte un anunţ PRIMKRON — scris O SINGURĂ DATĂ.
--
-- Până acum lista de destinatari trăia doar înăuntrul lui `trimite_anunt`.
-- Ecranul din panou are nevoie să SPUNĂ, înainte de trimitere, la câţi oameni
-- ajunge — iar dacă numărătoarea şi-ar scrie propriul `where`, cele două ar
-- putea da răspunsuri diferite. E clasa de defect pe care proiectul ăsta a
-- prins-o de şase ori: două liste scrise de mână care se despart în timp.
--
-- Măsurat înainte de mutare (22 aug 2026): 6 oameni în 5 firme active.
-- ⚠️ Platinum Test SRL e firmă ACTIVĂ cu 0 oameni activi — un anunţ trimis
-- doar ei ajunge la nimeni. De asta numărătoarea trebuie să se poată face
-- ÎNAINTE.

create or replace function public.destinatarii_anuntului(p_dealership_id uuid default null)
returns table (user_id uuid, dealership_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.dealership_id
  from public.profiles p
  join public.dealerships d on d.id = p.dealership_id
  where p.is_active is true
    and d.is_active is true
    and (p_dealership_id is null or d.id = p_dealership_id)
    and not exists (
      select 1 from public.user_roles ur
      where ur.user_id = p.id and ur.role = 'saas_admin'
    );
$$;

comment on function public.destinatarii_anuntului(uuid) is
  'Cine primeşte un anunţ PRIMKRON: fiecare cont ACTIV al fiecărei firme ACTIVE, fără adminii de platformă. Singura definiţie — o folosesc şi trimiterea, şi numărătoarea dinainte.';

revoke all on function public.destinatarii_anuntului(uuid) from authenticated;

-- `trimite_anunt` nu-şi mai scrie lista; o cere de la funcţia de mai sus.
-- Restul (validarea titlului/mesajului, curăţarea linkului, numărul întors)
-- rămâne identic.
create or replace function public.trimite_anunt(
  p_titlu         text,
  p_mesaj         text,
  p_link          text default null,
  p_dealership_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cate integer;
begin
  if coalesce(btrim(p_titlu), '') = '' or coalesce(btrim(p_mesaj), '') = '' then
    raise exception 'Anunţul are nevoie şi de titlu, şi de mesaj.';
  end if;

  insert into public.notifications
    (user_id, dealership_id, type, title, message, action_url)
  select
    dest.user_id,
    dest.dealership_id,
    'anunt',
    btrim(p_titlu),
    btrim(p_mesaj),
    nullif(btrim(coalesce(p_link, '')), '')
  from public.destinatarii_anuntului(p_dealership_id) dest;

  get diagnostics v_cate = row_count;
  return v_cate;
end;
$$;

revoke all on function public.trimite_anunt(text, text, text, uuid) from authenticated;
