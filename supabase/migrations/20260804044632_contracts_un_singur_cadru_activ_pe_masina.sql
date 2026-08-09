-- O mașină nu poate avea două contracte cadru valabile în același timp.
--
-- Măsurat pe 4 aug 2026: 5 mașini aveau câte 2-3 contracte cadru semnate sau
-- generate, una avea TREI, iar prețurile difereau între ele (29.140 și 35.000
-- pe aceeași mașină). Rapoartele care adună `contracts.sale_price` peste
-- rândurile de contract numărau aceeași vânzare de două-trei ori, la prețuri
-- diferite. Nimic din bază nu împiedica asta.
--
-- Indexul e PARȚIAL, cu prag pe `created_at`: rândurile de dinainte rămân
-- neatinse (sunt date de probă adăugate haotic), dar de acum înainte a doua
-- încercare e refuzată. Datele vechi nu sunt criteriu de design; regula se
-- impune pentru intrările noi.
--
-- Ciornele NU intră: e normal să pregătești mai multe variante de contract
-- pentru aceeași mașină. Se blochează doar cele ieșite din ciornă, care sunt
-- și singurele numărate în rapoarte.
create unique index if not exists contracts_un_cadru_activ_pe_masina
  on public.contracts (car_id)
  where document_type = 'cvc_cadru'
    and status in ('signed', 'generated')
    and deleted_at is null
    and car_id is not null
    and created_at > '2026-08-04T00:00:00Z';

comment on index public.contracts_un_cadru_activ_pe_masina is
  'O mașină = un singur contract cadru ieșit din ciornă. Parțial pe created_at: '
  'cele 5 mașini cu 2-3 cadre semnate dinainte de 4 aug 2026 rămân neatinse.';
