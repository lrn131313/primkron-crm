create or replace function public.ce_lipseste_ca_sa_emiti_factura(p_invoice_id uuid)
returns text
language plpgsql
stable
security invoker
set search_path to 'public', 'pg_catalog', 'pg_temp'
as $$
declare
  f record;
  m record;
  v_platitor boolean;
begin
  select i.id, i.invoice_type, i.sale_id,
         coalesce(i.vat_total, 0) as tva, i.currency, i.dealership_id
    into f
    from public.invoices i
   where i.id = p_invoice_id and i.deleted_at is null;

  if not found then
    return null;  -- nu e treaba porții ăsteia; `emite_factura` spune singur.
  end if;

  -- Proforma nu e document fiscal, iar stornul ANULEAZĂ o factură deja emisă:
  -- dacă originalul a ieșit greșit, stornul e exact unealta de reparat. O poartă
  -- pusă pe storno ar încuia dealerul înăuntru cu greșeala.
  if f.invoice_type in ('proforma', 'storno') then
    return null;
  end if;

  select d.vat_payer into v_platitor
    from public.dealerships d where d.id = f.dealership_id;

  -- ── 1. Firma neplătitoare de TVA nu are voie să scrie TVA pe factură ──────
  -- Art. 310 alin. (10) lit. b) din Codul fiscal. Nu e o preferință: e o
  -- interdicție. A încasa TVA fără a fi înregistrat înseamnă a-l datora
  -- statului oricum, plus accesorii.
  if coalesce(v_platitor, false) = false and f.tva > 0 then
    return format(
      'Firma ta e înregistrată ca NEPLĂTITOARE de TVA, dar factura are TVA de %s %s. '
      || 'Art. 310 alin. (10) lit. b) din Codul fiscal interzice înscrierea TVA pe factură '
      || 'în regimul special de scutire. Dacă firma e de fapt plătitoare de TVA, schimbă în '
      || 'Setări → Firma; altfel refă ciorna, fără TVA.',
      trim(to_char(f.tva, 'FM999G999G990D00')), f.currency
    );
  end if;

  -- ── 2. Firma plătitoare: regimul mașinii trebuie ALES, nu ghicit ──────────
  if coalesce(v_platitor, false) = true and f.sale_id is not null then
    select c.stock_number, c.make, c.model, c.tva_la_marja, c.vat_deductible
      into m
      from public.sales s join public.cars c on c.id = s.car_id
     where s.id = f.sale_id;

    if found then
      if m.tva_la_marja and m.vat_deductible then
        return format(
          'Mașina %s (%s %s) are bifate AMÂNDOUĂ regimurile de TVA: „TVA la marjă" și '
          || '„TVA deductibil". Se aplică unul singur. Lasă bifată doar varianta corectă pe '
          || 'fișa mașinii, la Prețuri.',
          m.stock_number, m.make, m.model
        );
      end if;

      if not m.tva_la_marja and not m.vat_deductible then
        return format(
          'Nu s-a ales regimul de TVA pentru mașina %s (%s %s). Bifează pe fișa mașinii, la '
          || 'Prețuri, ori „TVA la marjă" (mașină cumpărată fără TVA deductibil — pe factură nu '
          || 'se scrie TVA separat, dar apare mențiunea art. 312), ori „TVA deductibil" (regim '
          || 'normal, TVA se scrie separat). Legea nu are o a treia variantă.',
          m.stock_number, m.make, m.model
        );
      end if;
    end if;
  end if;

  return null;
end;
$$;

comment on function public.ce_lipseste_ca_sa_emiti_factura(uuid) is
  'Întoarce NULL dacă factura poate fi emisă, sau textul de arătat dealerului dacă nu. O cheamă ȘI ecranul (ca să explice înainte de apăsare), ȘI `emite_factura` (ca să nu se poată ocoli). Storno și proforma sunt scutite.';
