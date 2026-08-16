-- Vechimea unei maşini în stoc: o singură socoteală, în bază, pe ora României.
--
-- ## Ce era stricat
--
-- Filtrul „În stoc de" din Stoc se aplica în BROWSER, peste maşinile deja
-- aduse (25 din 48) — aceeaşi clasă ca filtrul de acte, reparat mai devreme
-- azi. Bifai „0-30 zile" şi vedeai doar maşinile care se nimeriseră în prima
-- pagină.
--
-- Şi se socotea în cel puţin trei feluri diferite:
--   1. lista din Stoc: `floor((Date.now() - new Date(data))/86400000)` —
--      miezul nopţii GREENWICH, deci până la ora 3 dimineaţa o maşină de zece
--      zile arăta „9 zile";
--   2. cardul de pe tabloul de bord: zile de calendar pe fusul laptopului,
--      cu negativul turtit la 0;
--   3. filtrul: iar altfel.
--
-- Aceeaşi maşină, trei numere. Acum: unul singur, de aici.
--
-- ⚠️ Factură cu dată în VIITOR (greşeală de tastare): vechimea se turteşte la
-- 0, nu se ascunde rândul. Maşina chiar e în curte azi, deci cea mai mică
-- vârstă adevărată e zero. Măsurat azi: 0 maşini din 101 au data în viitor.

create or replace function public.vechime_zile(c public.cars)
returns integer
language sql
stable
set search_path = ''
as $$
  select case
    when c.invoice_date is null then null
    else greatest(0, public.ziua_din_romania() - c.invoice_date)
  end
$$;

comment on function public.vechime_zile(public.cars) is
  'Câte zile stă maşina în stoc, pe ora României. null dacă n-are factură.';

-- Grupele din filtru şi din graficul de pe tabloul de bord. Aceleaşi hotare,
-- scrise o singură dată. Valorile se potrivesc cu bifele din interfaţă.
create or replace function public.vechime_grupa(c public.cars)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when public.vechime_zile(c) is null then null
    when public.vechime_zile(c) <= 30  then '0-30'
    when public.vechime_zile(c) <= 60  then '31-60'
    when public.vechime_zile(c) <= 90  then '61-90'
    when public.vechime_zile(c) <= 120 then '91-120'
    else '121+'
  end
$$;

comment on function public.vechime_grupa(public.cars) is
  'Grupa de vechime: 0-30 | 31-60 | 61-90 | 91-120 | 121+. null fără factură.';
