-- Liniile unei facturi TRIMISE la ANAF nu se mai ating.
--
-- Cota de TVA devine editabilă în interfață (pe ciorne), iar o interfață care
-- ascunde butonul nu e o protecție: RLS lasă orice client autentificat al
-- dealership-ului să scrie direct în `invoice_lines`. Regula trebuie să stea
-- lângă date.
--
-- `draft` și `xml_generated` rămân editabile — XML-ul generat e doar un fișier
-- descărcat, nimic nu s-a raportat încă. Din `sent` în sus, documentul a plecat:
-- corectura se face prin STORNO, nu prin rescriere. (Retenție 10 ani; aceeași
-- logică pentru care `get_invoice_delete_blockers` refuză ștergerea.)

create or replace function public._invoice_lines_block_after_send()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
DECLARE
  v_invoice_id uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  v_status text;
  v_numar text;
BEGIN
  SELECT anaf_status, invoice_number INTO v_status, v_numar
  FROM public.invoices WHERE id = v_invoice_id;

  IF v_status IS NULL THEN
    RETURN COALESCE(NEW, OLD);  -- factura se creează chiar acum
  END IF;

  IF v_status NOT IN ('draft', 'xml_generated') THEN
    RAISE EXCEPTION
      'Factura % a fost deja trimisă la ANAF (status: %). Liniile nu se mai pot modifica — corectura se face prin stornare.',
      COALESCE(v_numar, v_invoice_id::text), v_status
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

drop trigger if exists trg_invoice_lines_block_after_send on public.invoice_lines;
create trigger trg_invoice_lines_block_after_send
  before insert or update or delete on public.invoice_lines
  for each row execute function public._invoice_lines_block_after_send();

revoke all on function public._invoice_lines_block_after_send() from public, anon, authenticated;
