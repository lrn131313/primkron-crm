-- 📎🔓 Anexa sarcinii se șterge de firmă, nu doar de cine a urcat-o.
--
-- ## Ce se vedea
--
-- Ștergi o sarcină care are o poză atașată. Sarcina dispare. Fișierul rămâne.
-- Chiar și după ce am pus, azi, tot lanțul care ar fi trebuit să-l scoată.
--
-- ## Ce am descoperit apăsând butonul
--
-- Cererea către depozit a plecat, iar depozitul a răspuns **`200 success`**.
-- Fișierul a rămas acolo. Supabase nu se plânge când politica îl oprește: îți
-- întoarce lista celor șterse, iar lista e goală.
--
-- Un coș de gunoi cu fund fals: arunci hârtia, capacul se închide frumos, dar
-- hârtia n-a plecat nicăieri. Dacă te uiți doar la capac, juri că merge.
--
-- (Ajutorul din ecran numără acum câte au plecat de-adevărat și raportează
-- diferența — vezi `scoateFisiereleDinDepozit`. Fără el, reparația de azi ar fi
-- părut că merge la nesfârșit.)
--
-- ## De ce oprea politica
--
-- Regula pe găleata `task-attachments` cerea trei lucruri deodată: găleata bună,
-- dosarul firmei tale, **și `auth.uid() = owner`** — adică ștergătorul să fie
-- chiar omul care a urcat fișierul.
--
-- Urmarea, în curtea dealerului: un agent atașează poza mașinii la o sarcină.
-- Patronul închide sarcina și o șterge. Poza rămâne pe disc pe veci, fiindcă
-- patronul n-a urcat-o el. Practic, fișierul se putea șterge doar dacă aceeași
-- persoană făcea și urcarea, și ștergerea.
--
-- ## De ce se schimbă, și cât
--
-- Nicio altă găleată cu acte de lucru nu cere asta. `customer-files` — unde stau
-- scanurile de buletin — `sale-files`, `service-files`, `service-photos`,
-- `test-drive-documents`: toate cer doar ca dosarul să fie al firmei tale.
-- `task-attachments` era singura ieșită din rând, iar prețul era un fișier
-- pierdut la fiecare ștergere.
--
-- Deci se scoate DOAR condiția `auth.uid() = owner`. Poarta de firmă rămâne
-- neatinsă: un om de la altă firmă tot nu poate atinge nimic. Ușa nu se deschide
-- mai mult decât la actele clientului, care sunt mai sensibile decât o poză
-- lipită de o sarcină.
--
-- ⚠️ Cine POATE șterge sarcina rămâne judecat separat, de politica de pe masa
-- `tasks`: un agent își poate șterge doar sarcinile lui. Migrarea asta nu atinge
-- regula aia — schimbă doar cine poate curăța fișierul rămas în urma ei.
--
-- `support-attachments` are aceeași formă și rămâne cum e: acolo fișierele merg
-- către NOI, nu circulă în firma dealerului.

drop policy if exists "Dealership members can delete task attachments" on storage.objects;

create policy "Dealership members can delete task attachments"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'task-attachments'
    and (storage.foldername(name))[1] = (
      select p.dealership_id::text from public.profiles p where p.id = auth.uid()
    )
  );
