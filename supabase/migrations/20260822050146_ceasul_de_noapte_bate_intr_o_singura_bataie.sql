-- Aceeaşi reparaţie, dar într-o singură bătaie.
--
-- Prima formă punea rolul cu o comandă şi chema funcţia cu alta:
--
--     select set_config('request.jwt.claims', '…', true);
--     select public.stornarea_facturilor_neplatite();
--
-- `set_config(…, true)` ţine doar cât ţine TRANZACŢIA. Dacă ceasul rulează cele
-- două comenzi în două tranzacţii, rolul se pierde între ele şi poarta refuză
-- din nou — iar asta s-ar fi aflat abia mâine dimineaţă, din jurnal.
--
-- Nu ne bizuim pe presupunerea că sunt în aceeaşi tranzacţie. Un bloc `do` e o
-- SINGURĂ comandă, deci o singură tranzacţie, prin definiţie.
--
-- În plus, scrie în jurnalul bazei ce a făcut. Un ceas care lucrează în tăcere
-- e greu de deosebit de unul oprit — chiar asta s-a şi întâmplat aici.
--
-- Probat: comanda de mai jos, rulată cuvânt cu cuvânt într-o tranzacţie dată
-- înapoi, merge şi întoarce `{"perechi": [], "stornate": 0, "accese_taiate": 0}`.

select cron.schedule(
  'stornarea-facturilor-neplatite',
  '5 0 * * *',
  $ceas$
  do $bataie$
  declare
    v_raport jsonb;
  begin
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
    v_raport := public.stornarea_facturilor_neplatite();
    raise log 'stornarea facturilor neplătite: %', v_raport;
  end
  $bataie$;
  $ceas$
);
