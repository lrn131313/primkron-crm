-- Poza părţilor de la semnare pleacă odată cu contractul.
--
-- ## Ce e „poza părţilor"
--
-- Când semnezi un contract, aplicaţia face pe loc o fotocopie a fişei
-- clientului şi o capsează de contract: nume, CNP, seria şi numărul
-- buletinului, adresa, IBAN-ul, iar la firme CUI şi reprezentant. Masa se
-- cheamă `contract_party_snapshots`.
--
-- Există dintr-un motiv bun: dacă Ion se mută mâine şi îi schimbi adresa în
-- CRM, contractul semnat luna trecută trebuie să arate în continuare adresa DE
-- LA SEMNARE. Exact ca fotocopia buletinului pe care ţi-o capsează notarul.
--
-- ## Ce se strica
--
-- Pe fotocopie mai e lipit şi un bileţel: „ăsta e clientul nr. 4127"
-- (`customer_id`, pe NO ACTION). Bileţelul ăla nu lasă fişa clientului să fie
-- ştearsă.
--
-- În mod normal nu-l simte nimeni, fiindcă CONTRACTUL însuşi opreşte primul,
-- frumos, cu link. Dar ştergerea unui contract nu şterge rândul — îi pune doar
-- `deleted_at` (îl aruncă la coş). Contractul aruncat nu mai apare în lista de
-- blocaje. Poza rămâne, cu bileţelul ei. Atunci „Şterge clientul" pică cu o
-- eroare brută de cheie străină, din care omul nu înţelege nimic.
--
-- Probat pe 16 aug 2026, înainte de migrarea asta: după aruncarea contractului
-- la coş, poza rămânea pe loc.
--
-- ## Ce se hotărăşte aici
--
-- Owner, 16 aug 2026: **„noi înştiinţăm clienţii că orice ştergere nu poate fi
-- recuperată"** — şi alege ca poza să plece cu contractul.
--
-- Se potriveşte cu ce face aplicaţia oricum: nu există niciun drum prin care un
-- dealer să scoată un contract înapoi din coş. Pentru el ştergerea E definitivă;
-- rândul rămânea în bază doar pentru că nimeni nu-l ştergea.
--
-- Aşa că poza se duce în clipa în care contractul e aruncat. Cheia străină spre
-- contract era deja pe CASCADE, dar CASCADE se aprinde doar la o ştergere
-- adevărată, care nu se întâmplă niciodată. Declanşatorul ăsta acoperă drumul
-- pe care chiar merge lumea.
--
-- ## Ce NU strică
--
-- Niciun ecran nu citeşte poza unui contract aruncat: toate interogările de
-- contracte filtrează `deleted_at is null`, iar `useContractSnapshot` întoarce
-- oricum `null` fără să crape. Contractele nearuncate îşi păstrează poza
-- neatinsă.

create or replace function public.poza_pleaca_cu_contractul()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.contract_party_snapshots where contract_id = new.id;
  return null;
end;
$$;

comment on function public.poza_pleaca_cu_contractul() is
  'Şterge poza părţilor când contractul e aruncat la coş (deleted_at). Regula ownerului, 16 aug 2026: ştergerea nu se poate recupera, deci nu ţinem CNP-ul şi buletinul clientului agăţate de un contract pe care dealerul l-a şters.';

drop trigger if exists trg_poza_pleaca_cu_contractul on public.contracts;

create trigger trg_poza_pleaca_cu_contractul
  after update of deleted_at on public.contracts
  for each row
  when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.poza_pleaca_cu_contractul();
