-- Eşecul emiterii se SCRIE, şi se închide singur când factura iese
-- ------------------------------------------------------------------
-- Până acum, când emiterea pica, funcţia întorcea `{"actiune":"esec"}` şi atât.
-- Un eşec scris ca valoare de întoarcere nu e un eşec — cine nu se uită la el
-- nu află nimic. Acum se scrie şi în masă.
--
-- ⚠️ De ce merge scrisul din `exception when others`: în PL/pgSQL, blocul
-- `begin … exception …` e o subtranzacţie. Anularea şterge doar ce s-a
-- întâmplat ÎNĂUNTRU; ce scrie MÂNA care prinde eroarea rămâne. Probat, nu
-- presupus.
--
-- Şi partea a doua, care contează la fel de mult: **rândul se închide singur**
-- când factura chiar se emite (sau când se dovedeşte că exista deja). O alarmă
-- pe care trebuie s-o stingi de mână se transformă în zgomot, iar zgomotul se
-- ignoră.
--
-- ⚠️ `search_path` a rămas doar `'public'`, fără `'pg_temp'` (era acolo în
-- `20260820041650`). Nu e o scăpare: funcţia nu foloseşte niciun obiect
-- temporar, iar `pg_temp` în search_path e chiar calea prin care cineva poate
-- pune o masă falsă în faţa uneia reale. Aceeaşi formă ca la celelalte
-- funcţii scrise în august.

create or replace function public.factura_de_abonament_din_semnal_stripe(
  p_user_id uuid,
  p_stripe_invoice_id text,
  p_hosted_url text default null,
  p_platit_la timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_dealership uuid;
  v_sub        record;
  v_existenta  record;
  v_rezultat   jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'factura_de_abonament_din_semnal_stripe: doar service_role.'
      using errcode = '42501';
  end if;

  if p_stripe_invoice_id is null or trim(p_stripe_invoice_id) = '' then
    raise exception 'Semnalul Stripe fără id de factură nu poate fi oglindit.'
      using errcode = 'check_violation';
  end if;

  select dealership_id into v_dealership from public.profiles where id = p_user_id;
  if v_dealership is null then
    return jsonb_build_object('actiune', 'nimic', 'motiv', 'utilizatorul n-are încă firmă');
  end if;

  /* Actul care oglindeşte DEJA factura asta de la Stripe. Cheia e id-ul de la
     Stripe, nu luna: o plată întârziată vine în luna următoare. */
  select * into v_existenta
    from public.invoices
   where stripe_invoice_id = p_stripe_invoice_id and deleted_at is null;

  if found then
    -- Factura există ⇒ orice alarmă veche pe semnalul ăsta nu mai are obiect.
    update public.esecuri_facturare_abonament
       set rezolvat_la = now()
     where stripe_invoice_id = p_stripe_invoice_id and rezolvat_la is null;

    if p_platit_la is not null and v_existenta.paid_at is null then
      update public.invoices
         set paid_at = p_platit_la,
             payment_terms = 'Achitată',
             stripe_hosted_invoice_url = coalesce(p_hosted_url, stripe_hosted_invoice_url)
       where id = v_existenta.id;
      return jsonb_build_object('actiune', 'plata_notata',
                                'invoice_number', v_existenta.invoice_number);
    end if;
    return jsonb_build_object('actiune', 'deja_oglindita',
                              'invoice_number', v_existenta.invoice_number);
  end if;

  select s.* into v_sub
    from public.subscriptions s
   where s.dealership_id = v_dealership
   order by s.created_at desc limit 1;
  if not found then
    return jsonb_build_object('actiune', 'nimic', 'motiv', 'firma n-are rând de abonament');
  end if;

  /* Prima plată n-a reuşit NICIODATĂ: omul n-a intrat nicio zi în CRM, deci
     n-avem ce factura. Am datora TVA pentru un serviciu care nu s-a întâmplat. */
  if v_sub.status not in ('active', 'suspended') then
    return jsonb_build_object('actiune', 'nimic',
                              'motiv', 'abonamentul e „' || v_sub.status || '" — nu i s-a dat nicio zi de serviciu');
  end if;

  begin
    v_rezultat := public._emite_factura_abonament(
      v_sub.id, null, p_stripe_invoice_id, p_hosted_url);
  exception when others then
    -- Lipsa de antet, lipsa seriei, factura deja emisă luna asta: nimic din ce
    -- poate repara Stripe reîncercând. Spunem ce s-a întâmplat şi mergem mai
    -- departe, ca vestitorul să nu intre în buclă de trei zile.
    --
    -- 🟥 Dar ACUM lăsăm şi urmă. Un semnal repetat împrospătează rândul şi
    -- creşte numărătoarea; nu adaugă o linie nouă, ca alarma să nu devină
    -- zgomot.
    insert into public.esecuri_facturare_abonament
      (dealership_id, stripe_invoice_id, motiv, cod)
    values (v_dealership, p_stripe_invoice_id, sqlerrm, sqlstate)
    on conflict (stripe_invoice_id) do update
      set motiv       = excluded.motiv,
          cod         = excluded.cod,
          incercat_la = now(),
          incercari   = public.esecuri_facturare_abonament.incercari + 1,
          rezolvat_la = null;

    return jsonb_build_object('actiune', 'esec', 'motiv', sqlerrm, 'cod', sqlstate);
  end;

  -- A ieşit. Dacă exista o alarmă pe semnalul ăsta, se stinge singură.
  update public.esecuri_facturare_abonament
     set rezolvat_la = now()
   where stripe_invoice_id = p_stripe_invoice_id and rezolvat_la is null;

  /* Plata a intrat înainte să existe actul (calea obişnuită la reînnoirea
     reuşită): o notăm acum, peste ce a dedus compunerea din poza abonamentului. */
  if p_platit_la is not null then
    update public.invoices
       set paid_at = p_platit_la, payment_terms = 'Achitată'
     where id = (v_rezultat ->> 'invoice_id')::uuid;
  end if;

  return v_rezultat || jsonb_build_object('actiune', 'emisa');
end;
$function$;
