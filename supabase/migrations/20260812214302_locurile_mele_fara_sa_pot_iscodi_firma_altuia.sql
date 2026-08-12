-- Fereastra pentru interfaţă: „câte locuri am EU".
--
-- `mai_incape_un_agent(uuid)` primeşte id-ul firmei, deci oricine o poate chema
-- cu id-ul ALTEI firme şi află câţi agenţi are şi pe ce plan e. Acelaşi tipar
-- închis azi la `antetul_legal_lipsa`: o funcţie care citeşte cu drepturile
-- proprietarului nu are voie să primească „despre cine" de la cel care întreabă.
--
-- Aşa că interfaţa primeşte o uşă fără mâner de reglat: `locurile_mele()` nu ia
-- niciun argument, îşi ia firma din fişa celui logat. Nu se poate întreba despre
-- altcineva, fiindcă nu există unde să scrii „altcineva".
--
-- Comparaţie: în loc să-i dai portarului voie să-ţi citească orice dosar dacă îi
-- spui un număr, îi dai voie să-ţi citească dosarul TĂU, pe care îl ia singur.
--
-- Întoarce şi cifrele, şi fraza. Aşa butonul „Adaugă agent" şi poarta din bază
-- spun exact acelaşi lucru — nu două variante care derapează.

create or replace function public.locurile_mele()
returns table (planul text, maxim integer, folosite integer, de_ce text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_dealership uuid;
  v_plan       record;
begin
  if auth.uid() is null then
    return;  -- nelogat: niciun rând, nicio informaţie
  end if;

  select p.dealership_id into v_dealership
    from public.profiles p where p.id = auth.uid();

  if v_dealership is null then
    return;
  end if;

  select * into v_plan from public.plafoanele_firmei(v_dealership);

  return query
    select coalesce(v_plan.planul, null),
           v_plan.max_agenti,
           public.agentii_activi(v_dealership),
           public.mai_incape_un_agent(v_dealership);
end;
$$;

comment on function public.locurile_mele() is
  'Locurile de agent ale firmei CELUI LOGAT. Fără argument dinadins: nu se poate întreba despre altă firmă. `de_ce` NULL = mai încape.';

revoke all on function public.locurile_mele() from public;
revoke all on function public.locurile_mele() from anon;

-- Ajutoarele rămân interne: le cheamă declanşatoarele şi `locurile_mele()`,
-- toate cu drepturile proprietarului. Nimeni de afară n-are ce să le ceară.
revoke all on function public.mai_incape_un_agent(uuid) from authenticated;
revoke all on function public.plafoanele_firmei(uuid) from authenticated;
revoke all on function public.agentii_activi(uuid) from authenticated;
