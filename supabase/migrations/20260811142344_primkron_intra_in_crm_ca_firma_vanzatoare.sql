-- PRIMKRON intră în propriul CRM, ca firmă vânzătoare.
--
-- ── De ce aşa şi nu un modul nou ────────────────────────────────────────────
--
-- Ca să facturăm abonamentele ne trebuie: serie fiscală cu numerotare fără
-- goluri, TVA pe linie, XML pentru e-Factura, trimitere la ANAF, PDF. Toate
-- există deja şi sunt probate — le foloseşte fiecare dealer pentru facturile
-- lui. Singurul motiv pentru care nu le puteam porni e că fiecare factură
-- atârnă de un dealer, iar PRIMKRON nu exista în bază.
--
-- Comparaţie: ai o brutărie cu cuptor, făină şi cântar, şi vrei să faci pâine
-- şi pentru tine acasă. Nu cumperi al doilea cuptor — te treci pe listă ca
-- oricare client.
--
-- Un modul separat de facturare ar fi însemnat numerotare nouă, RLS nou,
-- randare de PDF nouă şi drum nou spre ANAF. Săptămâni, ca să obţinem ce avem.
--
-- ── Preţul soluţiei, plătit aici ────────────────────────────────────────────
--
-- Rândul ăsta ar apărea ca al 12-lea dealer în listele şi rapoartele tale. De
-- aceea poartă un semn, `is_platform`, iar interogările din panoul de
-- administrare îl sar (`useAdminData.ts`, păzit de testul
-- `platformaNuSeNumaraSingura`). Indexul unic de mai jos face ca semnul să fie
-- purtat de CEL MULT UN rând — două „platforme" ar fi împărţit veniturile în
-- tăcere.
--
-- ── Datele firmei ──────────────────────────────────────────────────────────
--
-- Culese azi, 11 aug 2026, de la ANAF (interfaţa publică de verificare TVA) şi
-- de pe factura Anthropic către PRIMKRON — nu din memorie. Firma e înregistrată
-- în scopuri de TVA din 14.08.2025, deci datorează TVA pe vânzările din ţară.
--
-- 🟥 Lipsesc DOUĂ: capitalul social şi contul bancar. Nu sunt în interfaţa
-- publică ANAF şi nu se ghicesc. Se completează din Setări → Firmă. Până atunci
-- factura le tipăreşte ca spaţiu de completat, iar art. 74 din L31/1990 le cere
-- pe amândouă — deci prima factură adevărată nu se emite până nu intră.
--
-- ── Probat, în tranzacţie anulată (11 aug 2026) ─────────────────────────────
--
--   UNIC:   a doua platformă → oprită de index
--   ALARMA: un dealer obişnuit → 2 notificări „dealer nou" (alarma sună)
--           platforma reală   → 0 notificări (tace)

-- ── 1. Semnul ───────────────────────────────────────────────────────────────
alter table public.dealerships
  add column if not exists is_platform boolean not null default false;

comment on column public.dealerships.is_platform is
  'Adevărat DOAR pentru rândul PRIMKRON, firma care vinde abonamentele. Listele din panoul de administrare îl sar — altfel platforma s-ar număra pe ea însăşi ca al 12-lea client.';

create unique index if not exists idx_dealerships_o_singura_platforma
  on public.dealerships (is_platform) where is_platform;

-- ── 2. Notificarea „dealer nou" sare peste platformă ────────────────────────
do $$
declare
  v_def text;
  v_ancora constant text := $a$DECLARE
  admin_record RECORD;
BEGIN$a$;
  v_nou constant text := $n$DECLARE
  admin_record RECORD;
BEGIN
  -- Platforma nu e un client care s-a înscris. O notificare „Dealer nou:
  -- PRIMKRON" ar fi fost o minciună mică, dar exact felul care se ia drept
  -- adevăr peste şase luni.
  IF NEW.is_platform THEN
    RETURN NEW;
  END IF;
$n$;
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname='public' and p.proname='notify_new_dealer_signup';

  if v_def is null then
    raise exception 'notify_new_dealer_signup nu există';
  end if;
  if position(v_ancora in v_def) = 0 then
    raise exception 'Ancora nu s-a găsit în notify_new_dealer_signup. Opresc.';
  end if;
  if position('NEW.is_platform' in v_def) > 0 then
    raise exception 'Pare deja pusă. Opresc.';
  end if;

  execute replace(v_def, v_ancora, v_nou);
end $$;

-- ── 3. Rândul ───────────────────────────────────────────────────────────────
insert into public.dealerships (
  company_name, cui, reg_commerce, email, phone,
  address, city, county, country, postal_code,
  vat_payer, is_active, status, is_platform
)
select
  'PRIMKRON S.R.L.', 'RO52333300', 'J2025061007007',
  'st.loren13@gmail.com', '0722111116',
  'Str. Căliman nr. 25, Casa 2, Camera 1', 'Braşov', 'Braşov', 'România', '500483',
  true, true, 'active', true
where not exists (select 1 from public.dealerships where is_platform);

-- ── 4. Modulele de care are nevoie ca să factureze ──────────────────────────
--
-- Prin `dealership_features`, nu printr-un abonament inventat: `dealership_has_feature`
-- se uită ÎNTÂI la tabelul ăsta. Un abonament fals ar fi apărut ca venit.
insert into public.dealership_features (dealership_id, feature_code, enabled)
select d.id, f.cod, true
  from public.dealerships d
 cross join (values ('module.invoices'), ('module.integrations'), ('module.documents')) as f(cod)
 where d.is_platform
on conflict (dealership_id, feature_code) do update set enabled = true;

-- ── 5. Seria de facturi ─────────────────────────────────────────────────────
insert into public.invoice_series (dealership_id, prefix, description, current_number, is_active)
select d.id, 'PK', 'Abonamente PrimKron', 0, true
  from public.dealerships d
 where d.is_platform
   and not exists (select 1 from public.invoice_series s where s.dealership_id = d.id);
