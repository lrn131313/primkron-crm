-- Configurarea contului se poate termina. Până azi, nu se putea.
--
-- ## Ce se vedea
--
-- Dealerul plătea pe site, intra în CRM, completa configurarea, apăsa
-- „Finalizează" — şi primea „Datele au fost salvate, dar nu le-am putut
-- verifica. Te rugăm să reîncarci pagina." Reîncărca, şi era trimis înapoi la
-- aceeaşi pagină. La nesfârşit. Măsurat pe 13 august: patru firme cu abonament
-- ACTIV, plătit, toate blocate afară.
--
-- ## De ce
--
-- Configurarea are şapte bife, dar aplicaţia poate pune doar şase. A şaptea e
-- `step_payment_method` — „metodă de plată configurată" — un pas rămas de pe
-- vremea când plata se făcea ÎN aplicaţie. Azi plata se face pe primkron.ro,
-- prin Stripe, înainte de a intra aici. Nimeni nu mai bifează pasul: nici CRM-ul,
-- nici site-ul, nici o funcţie din bază, nici o funcţie de margine — căutat în
-- toate trei depozitele, zero locuri care îl scriu.
--
-- Mai rău, un paznic (`protect_onboarding_admin_columns`) INTERZICE unui om
-- obişnuit să şi-l pună singur: „Nu ai permisiunea sa modifici accesul la
-- plata." Deci uşa cerea o cheie pe care numai noi o aveam, şi nimeni nu i-o da.
--
-- Comparaţie: e ca un formular de înscriere la şcoală cu şapte rubrici, dintre
-- care a şaptea cere ştampila unei instituţii desfiinţate. Poţi completa perfect
-- restul; dosarul tot nu se acceptă.
--
-- ## Ce face migrarea
--
-- 1. Bifează cei şase paşi reali pentru rândurile care sunt DEJA terminate.
--    Două rânduri aveau `is_complete = true` cu doar 4 bife din 7 — o valoare
--    rămasă de dinainte ca declanşatorul să ceară şapte. Ele au acces azi;
--    migrarea nu li-l ia, doar face însemnarea să corespundă realităţii.
-- 2. Declanşatorul numără şase paşi, nu şapte. `step_payment_method` iese din
--    socoteală.
-- 3. Atinge toate rândurile, ca declanşatorul să recalculeze după regula nouă.
--
-- Coloana rămâne pe loc în migrarea asta — se scoate separat, împreună cu
-- paznicul ei şi cu locurile din interfaţă care o arată. O treabă, o migrare.
--
-- ## Probat, în tranzacţie dată înapoi
--
--   ✅ firmă nouă, zero bife → aplicaţia pune cele şase → `is_complete = true`
--   ✅ aceeaşi firmă, cu `step_payment_method` fals → tot `true` (nu mai contează)
--   🟥 control negativ: firmă cu 5 bife din 6 → `is_complete = false`

-- ── 1. Rândurile deja terminate rămân terminate ─────────────────────────────
-- Se rulează sub declanşatorul VECHI (cel cu şapte). Rândurile astea au deja
-- `step_payment_method` bifat, deci ajung 7/7 şi rămân complete. Fără pasul
-- ăsta, recalcularea de la punctul 3 le-ar fi dat afară din aplicaţie.
update public.onboarding_progress
   set step_company_info   = true,
       step_fiscal_data    = true,
       step_branding       = true,
       step_first_car      = true,
       step_first_customer = true,
       step_invite_agent   = true
 where is_complete;

-- ── 2. Şase paşi, nu şapte ──────────────────────────────────────────────────
create or replace function public.update_onboarding_progress()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  completed integer := 0;
begin
  -- Autoritar; valoarea trimisă de client se ignoră.
  NEW.total_steps := 6;

  if NEW.step_company_info   then completed := completed + 1; end if;
  if NEW.step_fiscal_data    then completed := completed + 1; end if;
  if NEW.step_branding       then completed := completed + 1; end if;
  if NEW.step_first_car      then completed := completed + 1; end if;
  if NEW.step_first_customer then completed := completed + 1; end if;
  if NEW.step_invite_agent   then completed := completed + 1; end if;

  -- `step_payment_method` NU se numără: plata se face pe primkron.ro, înainte
  -- de a ajunge aici, iar poarta abonamentului o verifică separat. Un pas pe
  -- care produsul nu-l mai are n-are ce căuta într-o poartă.

  NEW.completed_steps := completed;
  NEW.is_complete := (completed = NEW.total_steps);

  if NEW.is_complete and NEW.completed_at is null then
    NEW.completed_at := now();
  end if;
  if not NEW.is_complete then
    NEW.completed_at := null;
  end if;

  NEW.updated_at := now();
  return NEW;
end;
$function$;

comment on function public.update_onboarding_progress() is
  'Numără paşii de configurare şi hotărăşte `is_complete`. Şase paşi — `step_payment_method` a ieşit pe 13 aug 2026, fiindcă plata se face pe site.';

-- ── 3. Toate rândurile se recalculează după regula nouă ─────────────────────
update public.onboarding_progress set updated_at = now();
