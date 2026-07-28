-- Două straturi diferite, uşor de confundat:
--   RLS  = ce RÂNDURI vede rolul
--   GRANT = ce COLOANE poate citi
--
-- Fără nicio politică de SELECT, RLS ascunde toate rândurile — iar Postgres
-- aplică politicile de SELECT şi la `UPDATE ... WHERE`, fiindcă acela trebuie
-- să citească rândul ca să-l găsească. Rezultat măsurat: proprietarul îşi
-- modifica propriile credenţiale în 0 rânduri, tăcut. (Prima mea verificare
-- raportase „poate scrie" fiindcă nu numărase rândurile — o dovadă slabă.)
--
-- Politica de mai jos redă VIZIBILITATEA rândului. Secretele rămân la fel de
-- inaccesibile, fiindcă asta o decide grantul pe coloane, nu politica: un
-- `select spv_token` întoarce în continuare „permission denied for table".

create policy "Proprietarul isi vede randul de credentiale"
  on public.dealership_spv_credentials for select to authenticated
  using (
    dealership_id = public.get_user_dealership_id((select auth.uid()))
    and public.is_dealership_owner((select auth.uid()))
  );
