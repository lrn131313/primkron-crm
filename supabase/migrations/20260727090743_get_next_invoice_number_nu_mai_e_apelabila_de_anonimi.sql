-- ── `get_next_invoice_number`: două găuri, ambele dovedite ──────────────────
--
-- Descoperite la auditul de după adăugarea `emite_factura`, verificând cine are
-- drept de execuție pe funcțiile noi.
--
-- ## 1. Era executabilă de PUBLIC și anon
--
-- Funcția a fost creată cândva fără `REVOKE`, iar `CREATE OR REPLACE` PĂSTREAZĂ
-- granturile — deci migrarea de acum o oră nu a schimbat nimic aici. `anon`
-- moștenește din PUBLIC; a revoca doar de la `anon` n-ar fi fost de ajuns.
--
-- ## 2. Garda de tenant nu se declanșa pentru anonimi
--
--     IF v_dealership_id != public.get_user_dealership_id(auth.uid()) THEN
--
-- Pentru un apelant anonim `auth.uid()` e NULL ⇒ `get_user_dealership_id(NULL)`
-- e NULL ⇒ `uuid != NULL` e **NULL**, iar `IF NULL THEN` nu e adevărat. Garda
-- trecea în tăcere și execuția mergea mai departe la increment.
--
-- Măsurat, în tranzacție anulată: cu `SET ROLE anon`, contorul unei serii a
-- trecut de la 1 la 2. Un anonim care ghicește un UUID de serie putea arde
-- numere de factură — adică produce GOLURI într-o secvență pe care legea o cere
-- fără goluri. Nu fura date; strica registrul.
--
-- Funcția e SECURITY DEFINER și MUTEAZĂ, ceea ce face combinația mai gravă
-- decât o simplă citire expusă.
--
-- `emite_factura` nu avea problema: acolo `REVOKE … FROM public, anon` e
-- explicit, iar `v_dealership_id IS NULL` se refuză din prima instrucțiune.
--
-- Verificat după reparație: toate celelalte funcții SECURITY DEFINER volatile
-- executabile de `anon` care folosesc `get_user_dealership_id` AU verificarea
-- explicită de NULL urmată de RAISE. Aceasta era singura fără ea.

create or replace function public.get_next_invoice_number(p_series_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
DECLARE
  v_dealership_id UUID;
  v_apelant       UUID;
BEGIN
  -- Întâi identitatea. Fără ea nu se compară nimic — exact pasul care lipsea.
  v_apelant := public.get_user_dealership_id(auth.uid());
  IF v_apelant IS NULL THEN
    RAISE EXCEPTION 'Utilizatorul nu aparține niciunui dealership.' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id
    FROM public.invoice_series WHERE id = p_series_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Seria de facturi nu există.' USING ERRCODE = 'no_data_found';
  END IF;

  -- `IS DISTINCT FROM`, nu `<>`: tratează NULL ca pe o valoare, deci nu mai
  -- există un caz în care comparația „nu e adevărată" și execuția continuă.
  IF v_dealership_id IS DISTINCT FROM v_apelant THEN
    RAISE EXCEPTION 'Seria de facturi aparține altui dealership.' USING ERRCODE = '42501';
  END IF;

  RETURN public._atribuie_numar_din_serie(p_series_id, CURRENT_DATE);
END;
$$;

-- `FROM PUBLIC` e partea esențială: `anon` și `authenticated` moștenesc de acolo.
revoke all on function public.get_next_invoice_number(uuid) from public, anon;
grant execute on function public.get_next_invoice_number(uuid) to authenticated;
