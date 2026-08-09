-- Corectură la `contractul_semnat_isi_face_vanzarea`: `contracts` NU are
-- coloană `branch_id`.
--
-- O presupusesem, prin analogie cu `sales` și `sales_pipeline`, care o au.
-- Postgres nu verifică numele de coloane din corpul unei funcții la creare,
-- deci greșeala a ieșit abia la prima semnare de probă:
-- `42703 record "new" has no field "branch_id"`.
--
-- 🟥 Lecția: o funcție plpgsql se compilă la PRIMA rulare, nu la scriere.
-- `apply_migration` care întoarce `success` nu spune nimic despre corpul ei.
-- Singura dovadă că o funcție merge e s-o pui să meargă.
--
-- Sucursala rămâne necompletată pe vânzarea născută din contract. E adevărul:
-- contractul nu știe la ce punct de lucru s-a semnat. Nu se ghicește.
--
-- ⚠️ Corpul de aici a fost înlocuit la rândul lui de `20260807114241`.
-- Se păstrează ca istoric.

CREATE OR REPLACE FUNCTION public.fn_contractul_semnat_isi_face_vanzarea()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN NEW;
END;
$function$;
