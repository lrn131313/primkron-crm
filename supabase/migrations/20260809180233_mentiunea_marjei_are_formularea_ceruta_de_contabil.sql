-- Menţiunea de pe factura la marjă capătă formularea cerută de contabil.
--
-- Owner, 9 aug 2026: „pe facturile cu TVA la marjă, în zona de câmp TVA trebuie
-- să apară scris «Regim special conform art. 312 regimul marjei - bunuri
-- second-hand»". Aceeaşi formulare apare pe factura reală HTM 0230, emisă de
-- programul lor de contabilitate.
--
-- Textul trăieşte în DOUĂ locuri — aici şi în `src/lib/fiscal/regimMarja.ts` —
-- fiindcă Postgres nu poate importa din TypeScript. Testul
-- `mentiuneaMarjeiEUnaSingura` le ţine legate; a şi prins această schimbare.
--
-- Probat pe validatorul public ANAF (9 aug 2026): textul nou → `ok`;
-- fără niciun motiv de scutire → respins `BR-E-10`.
--
-- Nicio factură existentă nu poartă textul vechi (măsurat: 0 rânduri), deci
-- nu se atinge nicio dată — se schimbă doar ce se scrie de acum înainte.
--
-- 🟥 De ce înlocuire pe definiţia vie, şi nu funcţia rescrisă de mână:
-- `auto_generate_deal_drafts` are ~150 de linii din care se schimbă UNA.
-- Recopiată de mână, restul ar fi putut deriva fără ca nimeni să observe.
-- Garda de mai jos opreşte migrarea dacă textul vechi nu mai e acolo — o
-- înlocuire care nu găseşte nimic ar reuşi în tăcere şi ar părea că a mers.

do $$
declare
  v_def text;
  v_vechi constant text := 'Regimul marjei - bunuri second-hand, conform art. 312 Cod fiscal';
  v_nou   constant text := 'Regim special conform art. 312 regimul marjei - bunuri second-hand';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'auto_generate_deal_drafts';

  if v_def is null then
    raise exception 'auto_generate_deal_drafts nu există — migrarea nu are ce repara';
  end if;

  if position(v_vechi in v_def) = 0 then
    raise exception 'Textul vechi nu mai e în funcţie. Verifică manual înainte să reaplici.';
  end if;

  execute replace(v_def, v_vechi, v_nou);
end $$;
