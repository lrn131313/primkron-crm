-- 🧾🔓 XML-ul de e-Factura se poate și șterge.
--
-- ## Ce lipsea
--
-- Găleata `efactura-xml` avea reguli de urcare și de citire, dar **nicio regulă
-- de ștergere**. Zero. Un cont obișnuit putea pune fișiere acolo și nu le mai
-- putea scoate niciodată.
--
-- ## De ce se vede abia acum
--
-- Fiindcă abia acum are cine să ceară ștergerea. Astăzi am reparat
-- `delete_invoice_cascade` să întoarcă și calea XML-ului, ca ecranul să-l scoată
-- din depozit. Fără regula asta, cererea ar fi plecat, depozitul ar fi răspuns
-- `200 success`, și fișierul ar fi rămas — exact capcana găsită la anexele
-- sarcinilor cu o oră înainte.
--
-- Găleata are 0 fișiere azi, fiindcă nimeni n-a apăsat încă „descarcă XML". Dar
-- regula de proiect e limpede: datele existente NU sunt criteriu de design.
-- Prima factură trimisă la ANAF ar fi lăsat un fișier de neșters.
--
-- ## Cât de largă e ușa
--
-- Exact ca la celelalte găleți de acte de lucru (`customer-files`, `sale-files`,
-- `service-files`, `test-drive-documents`): dosarul trebuie să fie al firmei
-- tale. Un om de la altă firmă nu atinge nimic.
--
-- Se potrivește cu felul în care se urcă: `uploadXmlToStorage` scrie la
-- `<id-firmă>/<număr-factură>_<ora>.xml`, deci prima bucată din cale e chiar
-- firma.

create policy "Dealership members can delete efactura xml"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'efactura-xml'
    and (storage.foldername(name))[1] = (
      select p.dealership_id::text from public.profiles p where p.id = auth.uid()
    )
  );
