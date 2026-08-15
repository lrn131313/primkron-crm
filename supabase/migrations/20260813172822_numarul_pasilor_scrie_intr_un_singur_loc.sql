-- Câţi paşi are configurarea? Până acum răspunsul era scris în două locuri.
--
-- ## Ce s-a văzut
--
-- Migrarea de dinainte a scos pasul mort şi a pus declanşatorul să numere şase.
-- Proba a arătat însă că un rând PROASPĂT NĂSCUT scrie „0 din 7". Se îndrepta
-- singur la prima modificare, dar până atunci fişa dealerului nou arăta un
-- număr fals — iar pagina din admin îl afişează aşa cum îl găseşte.
--
-- ## De ce
--
-- Declanşatorul se aprindea doar la MODIFICARE (`tgtype = 19`: BEFORE UPDATE),
-- nu şi la naştere. Aşa că la INSERT numărul venea din valoarea implicită a
-- coloanei — pusă la 7 acum câteva luni şi uitată acolo.
--
-- Comparaţie: e ca un afiş cu programul magazinului lipit şi pe uşă, şi în
-- vitrină. Când schimbi ora, îl schimbi pe unul şi uiţi de celălalt — iar
-- clientul îl citeşte fix pe cel greşit.
--
-- ## Ce face migrarea
--
-- Numărul rămâne scris ÎNTR-UN SINGUR LOC: funcţia. Declanşatorul se aprinde
-- şi la naştere, deci umple el coloana; valoarea implicită se scoate, ca să nu
-- mai existe un al doilea adevăr care poate rămâne în urmă.
--
-- ## Probat, în tranzacţie dată înapoi
--
--   ✅ firmă nouă → rândul se naşte „0 din 6", nu „0 din 7"
--   ✅ cele 6 bife puse de aplicaţie → 6/6, poarta se deschide
--   🟥 control negativ: 5 din 6 → poarta rămâne închisă

drop trigger if exists trigger_update_onboarding_progress on public.onboarding_progress;

create trigger trigger_update_onboarding_progress
  before insert or update on public.onboarding_progress
  for each row execute function public.update_onboarding_progress();

alter table public.onboarding_progress alter column total_steps drop default;

comment on column public.onboarding_progress.total_steps is
  'Câţi paşi are configurarea. NU se scrie de mână — o umple `update_onboarding_progress()`, la naştere şi la fiecare modificare. Singurul loc unde trăieşte numărul.';
