-- 🔒 Coşul se încuie. Nimeni nu mai poate pune nimic în el.
--
-- Owner, 17 aug 2026: „când ştergi o intrare, se şterge complet din baza de date
-- şi backend. Nu are rost să se şteargă din UI şi să rămână în bază, pentru că
-- nu oferim posibilitate de restaurare."
--
-- Coşul e gol acum, pe toate mesele (vezi 20260816234818). Dar rubrica
-- `deleted_at` („data ştergerii") a rămas, iar codul filtrează pe ea în vreo
-- sută de locuri. Asta e o capcană: următorul om care o vede va crede că există
-- un coş şi va scrie `set deleted_at = now()` — şi suntem înapoi de unde am
-- plecat, cu rânduri ascunse pe care nu le scoate nimeni.
--
-- Comparaţie: e ca şi cum ai scos punga din coş, dar ai lăsat coşul sub
-- chiuvetă. Cineva o să arunce în el. Deci îi punem capacul cu lacăt.
--
-- Rubrica NU se şterge acum, dinadins: ar însemna rescrise ~100 de funcţii, 6
-- vederi şi 30 de indecşi, dintr-o singură mişcare — exact felul de schimbare
-- care aduce regresii. Lacătul dă aceeaşi garanţie (rubrica e PROVABIL moartă,
-- nu doar „momentan nefolosită") şi lasă curăţenia să se facă pe îndelete.
--
-- Excepţia, singura: `dealerships.deleted_at`. Acolo nu e un coş al dealerului,
-- e evidenţa NOASTRĂ despre o firmă închisă — o pune
-- `reconcile_dealership_active_status` la 90 de zile fără abonament. Ştergerea
-- adevărată a datelor firmei e alt lanţ (`sterge_datele_firmei`, cron 04:00).

create or replace function public._cosul_e_incuiat()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.deleted_at is null then
    return new;
  end if;

  -- Ştergerea întregii firme are voie orice; acolo pleacă tot, oricum.
  if public.pleaca_toata_firma() then
    return new;
  end if;

  raise exception
    'Nu mai există coş de gunoi pe „%". Ştergerea merge până în bază: rândul pleacă de tot, nu se ascunde.',
    tg_table_name
    using errcode = '23514',
          hint = 'Foloseşte ştergerea adevărată (DELETE sau funcţia delete_*_cascade). Dacă vrei doar să scoţi ceva din lucru fără să-l pierzi, ai nevoie de o stare proprie (ex. „arhivat", „ignorat"), nu de `deleted_at`.';
end;
$$;

comment on function public._cosul_e_incuiat() is
  'BEFORE INSERT/UPDATE. Refuză orice scriere de deleted_at. Coşul a fost golit pe 17 aug 2026 şi nu se mai deschide — nu există drum de recuperare în aplicaţie, deci un rând ascuns e doar un rând pierdut care ocupă loc.';

do $$
declare
  m text;
begin
  foreach m in array array[
    'cars', 'customers', 'team_messages', 'invoices', 'sales',
    'car_documents', 'contracts', 'sales_pipeline'
  ] loop
    execute format('drop trigger if exists trg_cosul_e_incuiat on public.%I', m);
    execute format(
      'create trigger trg_cosul_e_incuiat before insert or update of deleted_at on public.%I
         for each row execute function public._cosul_e_incuiat()', m);
  end loop;
end $$;
