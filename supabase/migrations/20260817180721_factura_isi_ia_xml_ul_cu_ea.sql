-- 🧾🗑️ Factura își ia XML-ul cu ea.
--
-- ## Ce se vedea
--
-- Ștergi o factură care are XML de e-Factura generat. Rândul dispare, fișierul
-- XML rămâne în depozit. Pe veci.
--
-- ## Cât de aproape era de a fi imposibil
--
-- O factură nu se poate șterge oricând — are blocaje: dacă a luat număr din
-- seria fiscală (`series_id`) sau dacă a plecat la ANAF (`anaf_status` e „sent"
-- ori „accepted"), ștergerea e oprită. Deci întrebarea reală era: **poate o
-- factură să aibă XML ȘI să fie totuși ștearsă?**
--
-- Da, pe drumul „ANAF a respins-o". În `useEfactura.ts`, când ANAF refuză
-- factura, aplicația scrie `anaf_status = 'rejected'` ȘI calea XML-ului. Iar
-- „rejected" NU e în lista de blocaje. Deci factura respinsă se poate șterge —
-- cu XML-ul ei rămas pe disc.
--
-- Al doilea drum: butonul „descarcă XML" scrie și el calea, fără să schimbe
-- vreun status.
--
-- ## De ce se repară deși azi sunt 0 rânduri
--
-- Din 22 de facturi, niciuna n-are `xml_storage_path` completat — nimeni n-a
-- apăsat încă butonul. Regula de proiect spune limpede: datele existente NU sunt
-- criteriu de design. Gaura se astupă pentru intrările NOI, nu pentru cele care
-- se întâmplă să existe azi. Prima factură trimisă la ANAF ar cădea în ea.
--
-- ## Ce se schimbă
--
-- Funcția întoarce acum lista fișierelor de scos, ca surorile ei
-- (`delete_car_cascade`, `delete_sale_cascade`, `delete_test_drive_cascade`).
-- Baza nu poate șterge din depozit — paznicul Supabase îi refuză orice ștergere
-- de fișier — deci adună căile ÎNAINTE și le dă ecranului.
--
-- Se șterge și se recreează, nu se înlocuiește: în Postgres nu poți schimba ce
-- ÎNTOARCE o funcție cu `CREATE OR REPLACE`. Cei doi apelanți din
-- `useInvoices.ts` citeau doar `error`, deci un răspuns în plus nu-i deranjează.

drop function if exists public.delete_invoice_cascade(uuid);

create or replace function public.delete_invoice_cascade(p_invoice_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_dealership_id UUID;
  v_invoice_dealership UUID;
  v_blockers JSONB;
  v_cai TEXT[];
  v_fisiere JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.invoices')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.invoices';
  END IF;

  SELECT dealership_id INTO v_invoice_dealership
  FROM public.invoices WHERE id = p_invoice_id;
  IF v_invoice_dealership IS NULL OR v_invoice_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'invoice not found' USING ERRCODE = '42501';
  END IF;

  v_blockers := public.get_invoice_delete_blockers(p_invoice_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'invoice has blockers — cannot delete' USING ERRCODE = '23503';
  END IF;

  -- 🟥 Calea se adună ACUM, cât rândul mai există.
  SELECT array_agg(i.xml_storage_path) INTO v_cai
    FROM public.invoices i
   WHERE i.id = p_invoice_id AND i.xml_storage_path IS NOT NULL;

  v_fisiere := public.caile_de_scos(v_cai);

  DELETE FROM public.invoices WHERE id = p_invoice_id;

  RETURN jsonb_build_object('fisiere', v_fisiere);
END;
$function$;

comment on function public.delete_invoice_cascade(uuid) is
  'Șterge o factură fără blocaje și întoarce fișierele de scos din depozit (XML-ul de e-Factura).';
