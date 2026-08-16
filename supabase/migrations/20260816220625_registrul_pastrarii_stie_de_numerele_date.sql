-- Masa nouă `numerele_date` intră în registrul de păstrare. Paznicul
-- (`scripts/verifica-registrul-pastrarii.py`) a prins-o imediat ce a apărut:
-- „masă nouă, neclasificată — spune cât o ţinem". Exact ce trebuie să facă.
--
-- E un contor, nu istorie: acelaşi fel de rând ca `invoice_series` şi
-- `document_series`. Ţine cât ţine firma, fără ceas propriu.

insert into public.registrul_pastrarii
  (masa, regula, clasa, termen_luni, coloana_data, conditie, ce_tine, de_ce, risc, nesigur)
values (
  'numerele_date',
  'implicita',
  'dealer',
  null,
  null,
  null,
  'Cel mai mare număr dat vreodată, pe firmă / fel de document / an. Azi ţine numerotarea comenzilor de service (`fel = ''comanda_service''`); e făcut general ca să preia şi alte numerotări.',
  'Nu e istorie, e ODOMETRUL numerotării — ca la maşină: arată cât s-a mers, nu unde. Aparţine firmei (`dealership_id` obligatoriu, cu ştergere în cascadă) şi intră singur în lista de ştergere a firmei, probat.',
  'Se şterge rândul ⇒ contorul se naşte din nou din maximul rândurilor vii ⇒ dacă între timp s-au şters comenzi, numerele lor se dau a doua oară. Adică exact bug-ul pentru care a fost făcută masa. Ca la `invoice_series`: aici greşeala nu pierde date, fabrică date false.',
  false
)
on conflict (masa, regula) do nothing;
