-- 💬🔓 Atașamentul de mesaj se poate și șterge.
--
-- ## Ce se vedea
--
-- Trimiți un mesaj cu o poză în chatul echipei. Poza se urcă, apoi salvarea
-- mesajului pică (net căzut, sesiune expirată). Aplicația face exact ce trebuie:
-- încearcă să scoată poza rămasă fără mesaj. **Și nu poate.**
--
-- Găleata `team-attachments` avea reguli de urcare și de citire, dar **nicio
-- regulă de ștergere**. Zero. Se putea pune, nu se putea scoate.
--
-- ## De ce n-a observat nimeni
--
-- Două tăceri suprapuse. Depozitul răspunde `200 success` când politica îl
-- oprește — nu ridică eroare, doar întoarce lista goală a celor șterse. Iar
-- codul care curăța avea deasupra un `catch {}` gol, cu un comentariu cinstit:
-- „best-effort cleanup". Deci chiar dacă ar fi ridicat eroare, tot n-o vedea
-- nimeni.
--
-- Un coș de gunoi cu fund fals, pus într-o cameră fără lumină.
--
-- Măsurat azi: 3 fișiere în găleată. Câte dintre ele sunt rămășițe de mesaje
-- nereușite nu se mai poate ști — legătura s-a pierdut odată cu mesajul.
--
-- ## Cât de largă e ușa
--
-- La fel ca la celelalte găleți de lucru: dosarul trebuie să fie al firmei tale.
-- Se potrivește cu felul în care se urcă — `MessageInput` scrie la
-- `<id-firmă>/<canal>/<nume>`, deci prima bucată din cale e chiar firma.
--
-- Cine poate CITI mesajele rămâne judecat separat, de politica de citire a
-- găleții și de cea de pe masa mesajelor. Migrarea asta schimbă doar cine poate
-- curăța un fișier rămas în urmă.

create policy "Dealership members can delete team attachments"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'team-attachments'
    and (storage.foldername(name))[1] = (
      select p.dealership_id::text from public.profiles p where p.id = auth.uid()
    )
  );
