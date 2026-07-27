-- Prețul de listă de pe document devine corectabil CÂT TIMP documentul e ciornă.
--
-- Până acum `list_price_at_signing` se punea automat la INSERT din `cars.list_price`
-- și era imutabil din secunda aceea — deci un preț de listă greșit nu putea fi
-- îndreptat pe document NICIODATĂ, nici pe o ciornă. Formularul de document
-- capătă acum câmpul „Preț listă" (moștenit de pe mașină, editabil), din care se
-- calculează prețul final = listă − reducere.
--
-- De ce nu scriem înapoi în `cars.list_price`: aceeași mașină are documente
-- pentru clienți diferiți (măsurat: 8 mașini, până la 4 clienți distincți), iar
-- prețul de listă al mașinii alimentează rapoartele de inventar — valoare stoc,
-- marjă medie, pierdere din vechime, scor de risc — plus filtrul de preț și
-- pagina publică. Un preț negociat pentru un client n-are voie să devină prețul
-- mașinii pentru toți.
--
-- `cost_at_signing` rămâne STRICT imutabil: e baza de cost a dealerului, nu are
-- nicio legătură cu ce se negociază, iar marja raportată se calculează din el.
--
-- Probe rulate pe baza reală după aplicare:
--   list_price_at_signing pe „draft"     → ACCEPTAT (15500 → 15501, restaurat)
--   list_price_at_signing pe „generated" → RESPINS
--   list_price_at_signing pe „trimis"    → RESPINS
--   cost_at_signing pe „draft"           → RESPINS (imutabil, ca înainte)
--   cost_at_signing pe „generated"       → RESPINS
create or replace function prevent_snapshot_overwrite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if OLD.cost_at_signing is not null
     and NEW.cost_at_signing is distinct from OLD.cost_at_signing then
    raise exception 'cost_at_signing is immutable once set';
  end if;

  -- Prețul de listă: liber cât documentul ERA ciornă, înghețat după.
  -- Testăm OLD.status, nu NEW: aceeași instrucțiune care generează documentul
  -- poate purta și ultima corecție de preț, iar după generare orice UPDATE
  -- pleacă de la un status non-draft și e respins.
  if OLD.list_price_at_signing is not null
     and NEW.list_price_at_signing is distinct from OLD.list_price_at_signing
     and OLD.status <> 'draft' then
    raise exception 'list_price_at_signing nu se mai poate schimba după generarea documentului (status: %)', OLD.status;
  end if;

  return NEW;
end;
$$;

comment on column public.contracts.list_price_at_signing is
  'Prețul de listă tipărit pe ACEST document (chip car.list_price). Moștenit din cars.list_price la creare, corectabil cât documentul e ciornă, înghețat la generare.';
