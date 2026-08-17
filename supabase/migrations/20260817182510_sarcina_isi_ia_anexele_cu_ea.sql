-- 📎🗑️ Sarcina își ia anexele cu ea.
--
-- ## Ce se vedea
--
-- Ștergi o sarcină care are o poză atașată. Rândul dispare, rândul anexei
-- dispare, **fișierul rămâne în depozit. Pe veci.**
--
-- ## Dovada că s-a întâmplat deja
--
-- Nu e o teorie. În găleata `task-attachments` sunt **3 fișiere** și în bază doar
-- **2 rânduri** de anexă. Al treilea stă într-un dosar al cărui nume e id-ul unei
-- sarcini care **nu mai există**. Cineva a șters o sarcină cândva; rândul a
-- plecat, poza a rămas. Un fișier deja pierdut, pe care nu-l mai revendică
-- nimeni.
--
-- Sarcinile erau ultimul drum de ștergere fără nicio funcție în bază: ecranul
-- lovea masa direct, în DOUĂ locuri — ștergerea unei sarcini și ștergerea în
-- grup.
--
-- ## De ce funcția asta doar CITEȘTE
--
-- Aici e capcana. La sarcini, dreptul de ștergere nu e „firma ta", ca la mașini
-- sau clienți. Politica cere: aceeași firmă, firma activă, planul are modulul —
-- **și sarcina să fie făcută de TINE, sau tu să fii patronul.** Un agent nu
-- poate șterge sarcina colegului.
--
-- O funcție `SECURITY DEFINER` care ar face ștergerea ar rula ca proprietarul
-- bazei și ar **ocoli** regula asta. Ca să nu se lărgească ușa, ar trebui
-- rescrisă politica înăuntru — adică două locuri care spun aceeași regulă și
-- care într-o zi se vor contrazice. Exact clasa de bug reparată azi în altă
-- parte.
--
-- Așa că ștergerea rămâne unde e, în browser, sub RLS, care o judecă rând cu
-- rând. Funcția asta răspunde doar la o întrebare: **ce fișiere atârnă de
-- sarcinile astea?** Are nevoie de `SECURITY DEFINER` doar ca să se poată uita
-- în catalogul depozitului (`storage.objects`), unde un cont obișnuit n-are voie
-- — și pune ea însăși poarta de firmă.
--
-- ## Cum se folosește, în ordinea asta
--
--   1. ecranul întreabă ce fișiere atârnă (funcția de aici);
--   2. ecranul șterge rândurile cu `.delete().select('id')` — RLS decide care
--      pleacă de-adevărat și îi spune care;
--   3. ecranul scoate din depozit DOAR fișierele sarcinilor care chiar au plecat.
--
-- Pasul 3 e important: dacă un agent cere ștergerea a zece sarcini și RLS îi
-- lasă doar trei, fișierele celorlalte șapte trebuie să rămână. Fără cheia
-- `sarcina` din răspuns n-ar avea cum să le despartă.

create or replace function public.fisierele_sarcinilor(p_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select coalesce(
           jsonb_agg(distinct jsonb_build_object(
             'sarcina', a.task_id,
             'galeata', o.bucket_id,
             'cale',    o.name)),
           '[]'::jsonb)
    from public.task_attachments a
    join public.tasks t on t.id = a.task_id
    join storage.objects o on o.name = a.storage_path
   where a.task_id = any(coalesce(p_ids, '{}'::uuid[]))
     -- Poarta de firmă, pusă de mână fiindcă `SECURITY DEFINER` sare peste RLS.
     -- E singura regulă de care are nevoie: funcția nu şterge nimic, doar spune
     -- ce fişiere atârnă de nişte sarcini ale firmei tale.
     and (
       t.dealership_id = (select p.dealership_id from public.profiles p where p.id = auth.uid())
       or public.is_saas_admin(auth.uid())
     );
$$;

comment on function public.fisierele_sarcinilor(uuid[]) is
  'Ce fișiere atârnă de sarcinile date, ca perechi {sarcina, galeata, cale}. Doar citește; ștergerea rămâne sub RLS, în ecran.';
