-- 🗣️ Un singur cuvânt pe ecran: „lead".
--
-- ## Ce se vedea
--
-- În meniul din stânga scrie **„Lead-uri"**. Peste tot altundeva — mesaje,
-- ferestre de ștergere, jurnal — scria **„Oportunitate"**. Același lucru, două
-- nume. Ownerul a întrebat direct, în timpul lucrului: *„ce înseamnă
-- oportunitate?"* — dacă proprietarul produsului nu recunoaște cuvântul, un
-- agent nou n-are nicio șansă.
--
-- ## Ce se schimbă
--
-- Doar VORBELE de pe ecran. Numele din cod (`Deal`, `sales_pipeline`,
-- `deal_name`) rămân: ar fi ~300 de apariții mutate, fără niciun câștig pentru
-- dealer. Ruta `/pipeline/oportunitati/...` rămâne și ea — o rută redenumită nu
-- își ia mailurile trimise cu ea.
--
-- Măsurat: 12 propoziții, în 5 funcții.
--
-- ## De ce se face prin înlocuire de text, nu rescriind funcțiile
--
-- Cele 5 funcții au împreună ~18.000 de caractere, iar schimbarea e curat de
-- vorbe: niciun rând de logică nu se mișcă. Recopiate de mână, riscul e să pierd
-- o linie pe drum — mi s-a întâmplat deja o dată azi. Așa că sursa se citește
-- din bază (`pg_get_functiondef`, care o dă ÎNTREAGĂ), se schimbă doar
-- propozițiile, și se pune la loc.
--
-- Perechile sunt scrise cap-coadă, nu ghicite dintr-un tipar: româna cere acord,
-- iar „oportunitatea" (feminin) devine „lead-ul" (masculin), deci se schimbă și
-- articolele, și participiile din jur.
--
-- Rulat a doua oară nu face nimic — nu mai găsește ce înlocui.
--
-- ## Ce NU se atinge
--
-- Rândurile deja scrise în jurnal („Oportunitate creată: …"). Ele s-au scris
-- atunci, cu vorbele de atunci. A le rescrie ar însemna să schimb istoria.

do $$
declare
  r          record;
  sursa      text;
  noua       text;
  v_schimbate integer := 0;
begin
  for r in
    select p.oid, p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and pg_get_functiondef(p.oid) ~ '[Oo]portunit'
     order by p.proname
  loop
    sursa := pg_get_functiondef(r.oid);
    noua  := sursa;

    -- Propoziţii întregi, în ordinea de la cea mai lungă la cea mai scurtă, ca
    -- una scurtă să nu ciupească dintr-una lungă înainte să-i vină rândul.
    noua := replace(noua,
      'Vânzarea a fost păstrată — oportunitatea rămâne pe stadiul "câștigat" și trebuie tratată manual.',
      'Vânzarea a fost păstrată — lead-ul rămâne pe stadiul "câștigat" și trebuie tratat manual.');
    noua := replace(noua,
      'Nu a fost găsită nicio oportunitate câștigată asociată — nimic de revertit pe pipeline.',
      'Nu a fost găsit niciun lead câștigat asociat — nimic de revertit.');
    noua := replace(noua,
      'Există o vânzare pe această oportunitate — alegeți ce se întâmplă cu ea',
      'Există o vânzare pe acest lead — alege ce se întâmplă cu ea');
    noua := replace(noua,
      'Această oportunitate are o vânzare înregistrată. Ștergeți vânzarea înainte de a schimba etapa.',
      'Acest lead are o vânzare înregistrată. Șterge vânzarea înainte de a schimba etapa.');
    noua := replace(noua,
      'Această oportunitate are un contract semnat. Anulați contractul înainte de a schimba etapa.',
      'Acest lead are un contract semnat. Anulează contractul înainte de a schimba etapa.');
    noua := replace(noua,
      'Oportunitatea a fost modificată de altcineva. Te rugăm să reîncarci pagina.',
      'Lead-ul a fost modificat de altcineva. Te rugăm să reîncarci pagina.');
    noua := replace(noua,
      'Oportunitatea nu a fost găsită sau nu mai este disponibilă.',
      'Lead-ul nu a fost găsit sau nu mai este disponibil.');
    noua := replace(noua,
      'Nu poți muta o oportunitate între dealershipuri.',
      'Nu poți muta un lead între dealershipuri.');
    noua := replace(noua, 'Oportunitate creată: ',     'Lead creat: ');
    noua := replace(noua, 'Oportunitate ștearsă: ',    'Lead șters: ');
    noua := replace(noua, 'Oportunitate actualizată: ','Lead actualizat: ');

    if noua <> sursa then
      execute noua;
      v_schimbate := v_schimbate + 1;
    end if;
  end loop;

  -- Poarta: dacă a rămas fie şi o propoziţie neînlocuită, migrarea PICĂ. Mai
  -- bine se opreşte aici decât să lase ecranul cu două nume pentru acelaşi
  -- lucru — exact ce repară migrarea asta.
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and pg_get_functiondef(p.oid) ~ '[Oo]portunit'
  ) then
    raise exception 'Au rămas funcţii care spun „oportunitate": %',
      (select string_agg(p.proname, ', ')
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and pg_get_functiondef(p.oid) ~ '[Oo]portunit');
  end if;

  raise notice 'funcţii aliniate: %', v_schimbate;
end $$;
