-- Acordul verbului: „3 înregistrări care ȚIN de rândul ăsta", nu „care ține".
-- Mesajul ăsta îl citeşte un om în momentul în care ceva nu-i merge; o
-- dezacordare acolo îl face să creadă că textul e generat de robot şi să nu-l
-- mai citească până la capăt — exact unde e scris ce are de făcut.

create or replace function public._paznicul_stergerii()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_blocaje jsonb;
  v_cate    integer;
  v_primul  text;
begin
  if public.pleaca_toata_firma() then
    return old;
  end if;

  if auth.uid() is null then
    return old;
  end if;

  execute format('select public.%I($1)', tg_argv[0]) into v_blocaje using old.id;

  v_cate := coalesce(jsonb_array_length(v_blocaje), 0);
  if v_cate = 0 then
    return old;
  end if;

  v_primul := v_blocaje -> 0 ->> 'label';

  raise exception
    'Nu se poate șterge: % care % de rândul ăsta (de exemplu %).',
    case when v_cate = 1 then 'o înregistrare'
         else v_cate::text || ' înregistrări' end,
    case when v_cate = 1 then 'ține' else 'țin' end,
    coalesce(v_primul, 'o înregistrare asociată')
    using errcode = '23503',
          hint = 'Deschide fereastra de ștergere din aplicație — îți arată lista întreagă, cu link către fiecare.';
end;
$$;
