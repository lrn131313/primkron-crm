-- ┌────────────────────────────────────────────────────────────────────────┐
-- │ Legătura cu ANAF moare la un an, tăcut. Acum știm când s-a născut.     │
-- └────────────────────────────────────────────────────────────────────────┘
--
-- # Ce s-ar fi văzut
--
-- Într-o zi oarecare, la vreo unsprezece luni după conectare, dealerul apasă
-- „Trimite la ANAF" și primește o eroare tehnică. Fără avertisment, fără nimic
-- schimbat de el. Iar mesajul pe care aplicația i-l dădea era „SPV token not
-- configured" — adică „n-ai configurat nimic", exact pe dosul adevărului:
-- configurase, dar îi expirase dreptul.
--
-- # De ce
--
-- ANAF dă două chei. Cea de zi cu zi ține 90 de zile și se reînnoiește singură.
-- Cheia CU CARE se reînnoiește ține însă **365 de zile**, și pe aia n-o poate
-- reînnoi nimeni în locul omului: trebuie să vină cu certificatul și să apese
-- butonul din nou.
--
-- Aplicația ținea minte doar când expiră cheia mică — `spv_token_expires_at`,
-- rescrisă la fiecare reînnoire. Ziua în care se termină cheia mare nu era
-- scrisă nicăieri, deci nu putea fi anunțată.
--
-- Comparație: știam mereu cât mai e până se termină benzina din rezervor, dar
-- nu și când expiră permisul.
--
-- # Ce se schimbă
--
-- O coloană care reține **când s-a făcut legătura** — scrisă o dată, la
-- conectare, și NU la reînnoirile automate. De acolo se numără anul.
--
-- Nu punem o dată de expirare calculată de noi: ar fi o cifră inventată care
-- arată ca un fapt. Reținem faptul (când s-a conectat) și lăsăm socoteala în
-- interfață, unde se poate corecta dacă ANAF schimbă durata.
--
-- Rândurile vechi rămân `NULL` — nimeni nu ghicește când s-a conectat cineva
-- înainte ca întrebarea să existe. Un `NULL` se arată ca „nu știm", nu ca „azi".

ALTER TABLE public.dealership_settings
  ADD COLUMN IF NOT EXISTS anaf_conectat_la timestamptz;

COMMENT ON COLUMN public.dealership_settings.anaf_conectat_la IS
  'Când s-a făcut legătura OAuth cu ANAF. Se scrie O DATĂ, la conectare, nu la '
  'reînnoirile automate — de aici se numără cele 365 de zile ale dreptului de '
  'reînnoire, după care omul trebuie să revină cu certificatul. NULL = legătură '
  'făcută înainte ca data să fie reținută, sau deloc.';
