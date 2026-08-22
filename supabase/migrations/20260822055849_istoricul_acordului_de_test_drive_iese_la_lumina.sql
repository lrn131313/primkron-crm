-- Istoricul acordului de test drive era scris într-o limbă pe care n-o citea nimeni.
--
-- ## Ce se vedea
--
-- Fișa acordului TD-2026-0007 (Test Dealership SRL), fila „Activitate", măsurat
-- în browser pe 22 aug 2026:
--
--     „Nicio activitate înregistrată."
--
-- Deși în bază exista rândul care spune când s-a făcut acordul și cine l-a
-- făcut.
--
-- ## De ce
--
-- Jurnalul are o rubrică `entity_type` — „despre ce fel de lucru e rândul ăsta".
-- Cine scria și cine citea foloseau cuvinte DIFERITE:
--
--     scria   `useContractMutations`  → 'test_drives'  (plural)
--     citea   fișa documentului       → 'contracts'
--     citea   fișa programării        → 'test_drive'   (singular), pe id-ul PROGRAMĂRII
--
-- Cuvântul 'test_drives' nu-l citea NIMENI. Comparație: pui eticheta pe dosar
-- într-un alfabet pe care niciun sertar nu-l are — dosarul există, dar nu-l
-- găsește nimeni.
--
-- În plus, id-ul de pe rând era al ACORDULUI (un contract), nu al programării.
-- Măsurat: din 65 de rânduri cu 'test_drives', **65 poartă id de contract și 0
-- id de programare** — deci relabelarea e o corectare de fapt, nu o ghiceală.
--
-- ## Ce se schimbă
--
-- Doar cuvântul. Rândurile rămân aceleași, cu același id, aceeași descriere,
-- același `action_type` (`test_drive_created` / `_updated` / `_completed`), care
-- e cel ce spune ce s-a întâmplat. Din clipa asta fișa acordului își arată
-- istoricul, iar fila „Documente" din activitatea clientului le adună cu
-- celelalte acte — acolo unde le caută omul.
--
-- Cele 21 de rânduri al căror contract a fost între timp șters se mută și ele:
-- erau invizibile oricum, iar cuvântul corect nu strică nimic.
--
-- ## De ce contează
--
-- Acordul de test drive e hârtia cu care pleacă cineva pe stradă cu o mașină a
-- dealerului. Când se întâmplă ceva, prima întrebare e „cine l-a făcut și
-- când?". Răspunsul exista în bază, dar ecranul spunea că nu există.
--
-- ## Măsurat după
--
--   · 0 rânduri mai poartă 'test_drives' (erau 65)
--   · fișa TD-2026-0007 arată „Activitate 1" și rândul
--     „Test drive programat: TD-2026-0007 · 22 aug 2026, 05:36 · Andrei Popescu"
--
-- Pază în cod: `src/hooks/__tests__/istoriculAcorduluiSeVede.test.ts` — citește
-- sursa scriitorului și a celor patru cititori și cere ca fiecare cuvânt scris
-- să fie unul pe care chiar îl citește cineva.

do $$
declare
  v_inainte int;
  v_mutate  int;
  v_ramase  int;
begin
  select count(*) into v_inainte from public.activity_log where entity_type = 'test_drives';

  -- Gardă: dacă vreun rând poartă totuși id de PROGRAMARE, presupunerea de mai
  -- sus e falsă și nu se mută nimic.
  if exists (
    select 1 from public.activity_log a
     where a.entity_type = 'test_drives'
       and exists (select 1 from public.test_drives t where t.id = a.entity_id)
  ) then
    raise exception
      'Există rânduri „test_drives" cu id de PROGRAMARE. Relabelarea ar rupe legătura — se opreşte.';
  end if;

  update public.activity_log
     set entity_type = 'contracts'
   where entity_type = 'test_drives';
  get diagnostics v_mutate = row_count;

  select count(*) into v_ramase from public.activity_log where entity_type = 'test_drives';
  if v_ramase <> 0 then
    raise exception 'Au rămas % rânduri cu cuvântul vechi.', v_ramase;
  end if;

  raise notice 'Mutate din „test_drives" în „contracts": % (erau %).', v_mutate, v_inainte;
end $$;
