-- Anexa se numeşte după contractul ei: „CC-2026-0007/A1".
--
-- Owner, întrebarea 13: da. Aşa se face de obicei la acte cu anexe — din numărul
-- anexei se vede imediat de ce contract ţine. Până acum fiecare primea un număr
-- propriu („ANX-2026-0012"), iar legătura se vedea doar în aplicaţie: pe hârtia
-- clientului, anexa şi contractul ei păreau două acte fără nicio treabă unul cu
-- altul.
--
-- Comparaţie: capitolele unei cărţi nu se numerotează de la 1 în fiecare
-- volum — scrie „vol. II, cap. 3", ca să ştii din ce carte e pagina.
--
-- Numerele: A1 = specificaţia, A2 = acordul GDPR, A3 = PV predare-primire.
-- Aceeaşi ordine ca etichetele din aplicaţie („Anexa 1 — Specificaţie" ş.a.m.d.).
--
-- ── Două locuri, fiindcă sunt două momente ──────────────────────────────────
--
-- La CREARE numărul se ia de pe părinte. Dar legătura se poate SCHIMBA după
-- aceea (o anexă legată greşit se mută pe contractul bun), iar atunci numărul
-- vechi ar arăta spre contractul greşit — chiar pe hârtie. Deci se recalculează
-- şi la relegare, dar NUMAI cât timp documentul e ciornă: după generare numărul
-- e deja tipărit şi îngheţat în corpul documentului, iar o schimbare tăcută ar
-- face ca hârtia din mâna clientului să nu mai corespundă cu baza.
--
-- ── Numele ocupate ──────────────────────────────────────────────────────────
--
-- `idx_contracts_number` e UNIC pe (dealer, număr) şi cuprinde şi rândurile
-- şterse sau anulate. Dacă prima Anexă 2 a fost anulată, „/A2" rămâne ocupat, iar
-- a doua ar pica la inserare. Se caută primul liber: „/A2", apoi „/A2-2", „/A2-3".
-- Se citeşte cinstit — a doua Anexă 2 de pe contractul ăsta.
--
-- ── Ce NU se atinge ─────────────────────────────────────────────────────────
--
-- Cele 178 de anexe existente îşi păstrează numerele lor. Regula proiectului:
-- se impune pentru intrările NOI, fără migrări care rescriu trecutul. Un număr
-- deja tipărit pe o hârtie semnată nu se schimbă din bază.
--
-- ── Probat în tranzacţie anulată (9 aug 2026) ───────────────────────────────
--
--   CREARE:           părinte CC-2026-0011 → anexă CC-2026-0011/A2
--   TIPUL:            specificaţia pe acelaşi părinte → CC-2026-0011/A1
--   MUTARE (ciornă):  CC-2026-0011/A2 → CC-2026-000002/A2 — numărul urmează
--   MUTARE (generat): rămâne CC-2026-000002/A2 — neatins
--   NEATINS:          oferta → OFR-2026-0018, numerotarea veche
--   OCUPAT:           după anularea primei, a doua ia CC-2026-000002/A2-2

-- Numărul unei anexe, dedus din părintele ei. NULL dacă nu se poate deduce
-- (fără părinte, sau părinte fără număr) — atunci apelantul cade pe numerotarea
-- obişnuită, iar constrângerea `contracts_anexa_cere_parinte` respinge oricum
-- rândul fără părinte.
create or replace function public._numar_de_anexa(
  p_dealership_id uuid,
  p_parent_id     uuid,
  p_document_type text,
  p_exclude_id    uuid
) returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_parinte  text;
  v_sufix    text;
  v_candidat text;
  v_i        integer := 1;
begin
  if p_parent_id is null then
    return null;
  end if;

  v_sufix := case p_document_type
    when 'anexa_spec' then '/A1'
    when 'gdpr'       then '/A2'
    when 'pvr'        then '/A3'
    else null
  end;
  if v_sufix is null then
    return null;
  end if;

  select contract_number into v_parinte
    from public.contracts where id = p_parent_id;
  if v_parinte is null or v_parinte = '' then
    return null;
  end if;

  -- Lacăt pe părinte: două anexe inserate în aceeaşi clipă n-au voie să
  -- găsească amândouă acelaşi „/A2" liber.
  perform pg_advisory_xact_lock(hashtext(p_parent_id::text));

  v_candidat := v_parinte || v_sufix;
  while exists (
    select 1 from public.contracts
     where dealership_id = p_dealership_id
       and contract_number = v_candidat
       and (p_exclude_id is null or id <> p_exclude_id)
  ) loop
    v_i := v_i + 1;
    v_candidat := v_parinte || v_sufix || '-' || v_i::text;
  end loop;

  return v_candidat;
end;
$$;

comment on function public._numar_de_anexa(uuid, uuid, text, uuid) is
  'Numărul unei anexe dedus din contractul-părinte („CC-2026-0007/A1"). NULL dacă nu se poate deduce.';

-- ── La creare ───────────────────────────────────────────────────────────────
do $$
declare
  v_def text;
  v_ancora constant text := $a$  v_prefix := CASE NEW.document_type$a$;
  v_nou constant text :=
$n$  -- Anexa se numeşte după contractul ei (owner, întrebarea 13, 9 aug 2026).
  IF NEW.document_type IN ('anexa_spec', 'gdpr', 'pvr') THEN
    NEW.contract_number := public._numar_de_anexa(
      NEW.dealership_id, NEW.parent_contract_id, NEW.document_type, NULL
    );
    IF NEW.contract_number IS NOT NULL THEN
      RETURN NEW;
    END IF;
    -- Fără părinte nu se poate deduce nimic. Se cade pe numerotarea obişnuită,
    -- ca rândul să ajungă întreg la `contracts_anexa_cere_parinte`, care îl
    -- respinge cu mesajul potrivit. Un RAISE aici ar spune „numerotare", când
    -- problema e legătura.
  END IF;

  v_prefix := CASE NEW.document_type$n$;
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'generate_contract_number';

  if v_def is null then
    raise exception 'generate_contract_number nu există';
  end if;
  if position(v_ancora in v_def) = 0 then
    raise exception 'Ancora (începutul lui CASE) nu s-a găsit. Opresc.';
  end if;
  if position('_numar_de_anexa' in v_def) > 0 then
    raise exception 'Pare deja pusă. Opresc, ca să nu o dublez.';
  end if;

  execute replace(v_def, v_ancora, v_nou);
end $$;

-- ── La relegare, cât timp e ciornă ──────────────────────────────────────────
create or replace function public._anexa_isi_reface_numarul()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_nou text;
begin
  if NEW.document_type not in ('anexa_spec', 'gdpr', 'pvr') then
    return NEW;
  end if;
  if NEW.parent_contract_id is not distinct from OLD.parent_contract_id then
    return NEW;
  end if;
  -- Generat, trimis, semnat: numărul e deja pe hârtie şi îngheţat în corpul
  -- documentului. Nu se rescrie în tăcere.
  if COALESCE(NEW.status, 'draft') <> 'draft' then
    return NEW;
  end if;

  v_nou := public._numar_de_anexa(
    NEW.dealership_id, NEW.parent_contract_id, NEW.document_type, NEW.id
  );
  if v_nou is not null then
    NEW.contract_number := v_nou;
  end if;
  return NEW;
end;
$$;

comment on function public._anexa_isi_reface_numarul() is
  'La mutarea unei anexe-ciornă pe alt contract, numărul o urmează. Documentele generate nu se ating.';

drop trigger if exists trg_anexa_isi_reface_numarul on public.contracts;
create trigger trg_anexa_isi_reface_numarul
  before update of parent_contract_id on public.contracts
  for each row execute function public._anexa_isi_reface_numarul();
