-- 🔒 Documentul semnat nu mai iese pe ușa din spate.
--
-- ## Ce se vedea
--
-- Patronul unei firme putea șterge un contract SEMNAT direct din browser. Nu
-- prin butonul „Șterge" — ăla cheamă `delete_contract_with_cascade`, care
-- refuză corect — ci printr-o cerere `.from('contracts').delete()`, adică ușa
-- din spate. Rândul pleca de tot: contractul, anexele lui, atașamentele.
--
-- Dovedit azi, 17 aug 2026, pe `CC-2026-000008`, dându-mă drept patronul real
-- al firmei (`3eaa327d…`), cu totul dat înapoi la final:
--
--     RPC: a refuzat: 23514
--     DELETE direct: rânduri şterse = 1  🟥 UŞA DIN SPATE E DESCHISĂ
--
-- ## De ce era deschisă
--
-- Politica RLS `Owners can delete contracts` întreabă trei lucruri: ești
-- patron? e firma ta? ai modulul în abonament? Nu întreabă NIMIC despre starea
-- documentului. Iar `contracts` n-avea niciun declanșator `BEFORE DELETE` —
-- singura masă importantă fără paznic, în timp ce `cars`, `customers`,
-- `invoices`, `sales` și `service_orders` îl au de ieri.
--
-- RLS și regula de ștergere răspund la întrebări DIFERITE: RLS zice „ai voie
-- să te atingi de rândul ăsta?", regula zice „are voie rândul să plece?".
-- Prima nu o poate ține pe a doua.
--
-- ## Cum se repară — o singură copie a regulii
--
-- Regula stătea scrisă o dată, în corpul RPC-ului. Dacă o mai scriam o dată în
-- declanșator, aveam două copii care într-o zi ar fi spus altceva — clasa de
-- bug care a produs deja aici liste de câmpuri scrise de mână.
--
-- Deci regula se mută într-o funcție singură, `de_ce_ramane_documentul`, iar
-- amândoi o cheamă: RPC-ul (ca să dea eroarea frumoasă, înainte să apuce să
-- adune fișierele) și declanșatorul (ca ușa din spate să dea de același zid).
-- Întoarce `null` când nimic nu-l ține, sau `{mesaj, indiciu}` când îl ține.
--
-- Cele două motive sunt exact cele de dinainte, cuvânt cu cuvânt:
--   1. `status = 'signed'` — semnat înseamnă că a produs efecte;
--   2. a fost semnat și apoi anulat/reziliat (urma e în `activity_log`) — el E
--      dovada corecției (OMFP 2634/2015, Anexa 1, pct. 15).
--
-- ## Un câștig pe deasupra, nu o surpriză
--
-- `contracts.parent_contract_id` e `ON DELETE CASCADE`, iar declanșatoarele de
-- rând se aprind și pentru ștergerile în cascadă. Deci de acum o ANEXĂ semnată
-- oprește ștergerea părintelui ei. Până azi, RPC-ul se uita doar la starea
-- părintelui: ștergeai o ciornă și anexa semnată de sub ea dispărea în tăcere.
--
-- ## Cine trece totuși
--
-- `pleaca_toata_firma()` — ștergerea întregii firme la 90 de zile — și
-- contextele fără utilizator (`auth.uid() is null`), exact ca la
-- `_paznicul_stergerii`. Consecvență, nu excepție.

-- ── 1. Regula, într-un singur loc ────────────────────────────────────────────
-- Nu e o funcție pentru ecran: e unealta de impunere. De-aia i se ia dreptul de
-- chemare la `anon` și la `authenticated` — o cheamă doar cine rulează ca
-- proprietarul bazei (RPC-ul și declanșatorul, amândouă `security definer`).
create or replace function public.de_ce_ramane_documentul(p_contract_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_numar   text;
  v_stare   text;
  v_anulat  boolean;
begin
  select coalesce(nullif(c.contract_number, ''), c.id::text), c.status
    into v_numar, v_stare
    from public.contracts c
   where c.id = p_contract_id;

  -- Nu există. Nu noi îl oprim.
  if v_numar is null then
    return null;
  end if;

  if v_stare = 'signed' then
    return jsonb_build_object(
      'mesaj', format(
        'Documentul %s este semnat. Un contract semnat nu se aruncă — se anulează sau se reziliază, cu motiv scris.',
        v_numar),
      'indiciu',
        'Deschide documentul și apasă „Anulează contractul". Rândul rămâne, cu numărul lui, iar tu spui explicit ce se întâmplă cu mașina, cu vânzarea și cu clientul.'
    );
  end if;

  select exists (
    select 1
      from public.activity_log a
     where a.entity_id = p_contract_id
       and a.action_type in ('contract_cancelled', 'contract_reziliat')
  ) into v_anulat;

  if v_anulat then
    return jsonb_build_object(
      'mesaj', format(
        'Documentul %s a fost semnat și apoi anulat. Rămâne în evidență — el e dovada că vânzarea a fost desfăcută.',
        v_numar),
      'indiciu',
        'Un document greșit se anulează și se păstrează (OMFP 2634/2015, Anexa 1, pct. 15). Dacă ai nevoie de altul, fă un document nou.'
    );
  end if;

  return null;
end;
$$;

revoke all on function public.de_ce_ramane_documentul(uuid) from public, anon, authenticated;

comment on function public.de_ce_ramane_documentul(uuid) is
  'Singura copie a regulii „ce document nu se aruncă". null = poate pleca. Chemată de delete_contract_with_cascade ȘI de trg_documentul_iesit_nu_se_arunca.';


-- ── 2. Paznicul de pe ușa din spate ──────────────────────────────────────────
create or replace function public._documentul_iesit_nu_se_arunca()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motiv jsonb;
begin
  -- Pleacă toată firma: nu mai are ce apăra.
  if public.pleaca_toata_firma() then
    return old;
  end if;

  -- Fără utilizator = nu e cererea nimănui din aplicație (seed, întreținere).
  -- Aceeași portiță ca la `_paznicul_stergerii`, ca să nu avem două purtări.
  if auth.uid() is null then
    return old;
  end if;

  v_motiv := public.de_ce_ramane_documentul(old.id);
  if v_motiv is null then
    return old;
  end if;

  raise exception '%', v_motiv ->> 'mesaj'
    using errcode = '23514',
          hint    = v_motiv ->> 'indiciu';
end;
$$;

-- O funcție de declanșator nu se poate chema din afară (întoarce `trigger`, iar
-- PostgREST refuză), dar dreptul de chemare tot nu i se cuvine nimănui de pe
-- internet. `_cosul_e_incuiat` e deja curat aşa; `_paznicul_stergerii` NU e —
-- rămâne semnalat de sfătuitorul de securitate, de curăţat separat.
revoke all on function public._documentul_iesit_nu_se_arunca() from public, anon, authenticated;

drop trigger if exists trg_documentul_iesit_nu_se_arunca on public.contracts;
create trigger trg_documentul_iesit_nu_se_arunca
  before delete on public.contracts
  for each row
  execute function public._documentul_iesit_nu_se_arunca();


-- ── 3. RPC-ul cheamă aceeași funcție, nu-și mai ține copia lui ───────────────
-- Restul corpului e neatins: aceleași porți de abonament și de firmă, aceeași
-- adunare a fișierelor, același răspuns. S-a scos doar regula duplicată.
create or replace function public.delete_contract_with_cascade(p_contract_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_contract record;
  v_motiv jsonb;
  v_cai text[];
  v_anexe integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești autentificat' USING ERRCODE = '42501';
  END IF;

  -- INV-54: tenant gate via profiles.
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles
   WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești asociat unui dealership' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.documents')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.documents';
  END IF;

  SELECT id, contract_number, customer_id, car_id, document_type, status, original_pdf_path
    INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  -- 🟥 Regula nu mai stă scrisă aici. Stă în `de_ce_ramane_documentul`, chemată
  -- și de declanșatorul de pe masă — ca ușa din față și ușa din spate să nu
  -- poată spune vreodată lucruri diferite.
  v_motiv := public.de_ce_ramane_documentul(p_contract_id);
  IF v_motiv IS NOT NULL THEN
    RAISE EXCEPTION '%', v_motiv ->> 'mesaj'
      USING ERRCODE = '23514', HINT = v_motiv ->> 'indiciu';
  END IF;

  -- Fişierele, adunate ÎNAINTE de ştergere: ale documentului, ale anexelor lui,
  -- şi toate ataşamentele. Rândurile cad în cascadă; fişierele nu.
  SELECT array_agg(DISTINCT cale) INTO v_cai
  FROM (
    SELECT c.original_pdf_path AS cale
      FROM public.contracts c
     WHERE (c.id = p_contract_id OR c.parent_contract_id = p_contract_id)
       AND c.dealership_id = v_dealership_id
       AND c.original_pdf_path IS NOT NULL
    UNION ALL
    SELECT a.storage_path
      FROM public.contract_attachments a
      JOIN public.contracts c ON c.id = a.contract_id
     WHERE (c.id = p_contract_id OR c.parent_contract_id = p_contract_id)
       AND c.dealership_id = v_dealership_id
       AND a.storage_path IS NOT NULL
  ) t;

  SELECT count(*) INTO v_anexe
    FROM public.contracts
   WHERE parent_contract_id = p_contract_id
     AND dealership_id = v_dealership_id;

  DELETE FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id;

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'contract_number', v_contract.contract_number,
    'customer_id', v_contract.customer_id,
    'car_id', v_contract.car_id,
    'document_type', v_contract.document_type,
    'annexes_deleted', v_anexe,
    'storage_paths', COALESCE(v_cai, ARRAY[]::text[])
  );
END;
$$;
