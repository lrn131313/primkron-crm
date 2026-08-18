-- Cine hotărăşte cu ce TVA iese o factură. UN singur loc, pentru AMÂNDOUĂ căile.
--
-- ## Ce se vedea
--
-- 🟥 Măsurat pe 18 aug 2026: Test Dealership SRL are `vat_payer = false`, dar
-- 22 din 23 de facturi purtau TVA. Coloana `vat_payer` nu era citită NICĂIERI
-- în facturare — nici de `auto_generate_deal_drafts` (grep: 0 apariţii), nici
-- de `createInvoiceDataFromSale`. Singurul lucru la care se uita programul era
-- bifa de pe maşină.
--
-- Art. 310 alin. (10) lit. b) din Codul fiscal: cine e în regimul special de
-- scutire N-ARE VOIE să înscrie TVA pe factură. Nu e preferinţă, e interdicţie.
-- Un TVA încasat fără a fi înregistrat se datorează statului oricum.
--
-- Comparaţie: casa de marcat scrie „TVA 21%" pe bon deşi magazinul nu e
-- înregistrat pentru TVA. Bonul arată normal. Banii ăia îi datorezi oricum.
--
-- ## De ce în bază şi nu în TypeScript
--
-- Aceeaşi regulă e nevoie în două locuri: declanşatorul care face ciorna la
-- schimbarea stării vânzării, şi ecranul care o face din butonul „Factură
-- nouă". Un declanşator nu poate chema o funcţie TypeScript, deci singurul loc
-- din care pot bea amândoi e baza. Acelaşi tipar ca la
-- `descrierea_masinii_pe_factura`.
--
-- ## Cele trei feluri
--
--   `neplatitor` — firma nu e înregistrată. Zero TVA, cu menţiunea art. 310.
--   `marja`      — maşină second-hand fără TVA deductibil la cumpărare. Zero
--                  TVA pe factura clientului, cu menţiunea art. 312. Taxa pe
--                  marjă e socoteala dealerului cu statul, nu o linie aici.
--   `normal`     — cota standard, scrisă separat.
--
-- „Nicio bifă" nu e un fel aparte AICI: ciorna trebuie să iasă cumva, iar
-- oprirea se face la EMITERE, unde se taie numărul fiscal — vezi
-- `ce_lipseste_ca_sa_emiti_factura`. Ciorna nu e document fiscal.

create or replace function public.regimul_de_tva_al_facturii(
  p_dealership_id uuid,
  p_car_id uuid default null
)
returns table (fel text, cota numeric, regim_marja boolean, mentiune text)
language sql
stable
security invoker
set search_path to 'public', 'pg_catalog', 'pg_temp'
as $$
  select
    case
      when not coalesce(d.vat_payer, false)  then 'neplatitor'
      when coalesce(c.tva_la_marja, false)   then 'marja'
      else 'normal'
    end,
    case
      when not coalesce(d.vat_payer, false)  then 0::numeric
      when coalesce(c.tva_la_marja, false)   then 0::numeric
      else public.cota_tva_standard()
    end,
    (coalesce(d.vat_payer, false) and coalesce(c.tva_la_marja, false)),
    case
      when not coalesce(d.vat_payer, false)
        then 'Neplătitor de TVA conform art. 310 din Codul fiscal'
      when coalesce(c.tva_la_marja, false)
        then 'Regim special conform art. 312 regimul marjei - bunuri second-hand'
      else null
    end
  from public.dealerships d
  left join public.cars c on c.id = p_car_id
  where d.id = p_dealership_id;
$$;

comment on function public.regimul_de_tva_al_facturii(uuid, uuid) is
  'Cu ce TVA iese factura: neplatitor / marja / normal, plus cota şi menţiunea obligatorie. O cheamă ŞI declanşatorul de ciorne, ŞI ecranul — ca cele două căi să nu poată produce documente diferite pentru aceeaşi vânzare.';
