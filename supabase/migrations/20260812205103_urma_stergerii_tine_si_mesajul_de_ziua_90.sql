alter table public.stergeri_firme
  add column if not exists mesaj_90 text;

comment on column public.stergeri_firme.mesaj_90 is
  'Ce s-a intamplat cu mesajul „datele s-au sters": id-ul de la Resend sau motivul esecului. Nu se noteaza in `emailuri_inactivitate` fiindca acolo randurile firmei tocmai au fost sterse — ar ramane o urma orfana.';
