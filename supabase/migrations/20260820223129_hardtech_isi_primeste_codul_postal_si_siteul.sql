-- HardTech Motors: codul poştal şi site-ul, puse de echipa Primkron
-- ------------------------------------------------------------------
-- Firma s-a înregistrat pe vremea când configurarea nu cerea rubricile astea.
-- Amândouă sunt ÎNCUIATE de pe 20 august (se tipăresc pe facturi şi pe
-- contracte semnate), deci proprietarul nu şi le poate scrie singur — se pun
-- prin noi, exact aşa cum îi spune banda galbenă din Setări → Firmă.
--
-- Valorile vin de la owner (21 aug 2026), verificate în fişa oficială a firmei:
--   cod poştal : 500449   (Str. Buzeşti 11, Mun. Braşov, jud. Braşov)
--   site       : hardtech.ro
--
-- Restul antetului se potrivea deja cu actul: CUI RO49548767, J2024000398080,
-- adresa, oraşul, judeţul, capitalul de 200 lei.
--
-- Se ţinteşte după CUI, nu după un identificator generat — un `id` copiat în
-- migrare e o legătură care se rupe la prima repopulare a bazei.
--
-- Lacătul (`_antetul_firmei_se_incuie_odata_scris`) lasă migrarea să treacă:
-- se aprinde doar pentru `authenticated` şi `anon`, nu pentru rolul care
-- rulează migrările.

update public.dealerships
   set postal_code = '500449',
       website     = 'hardtech.ro'
 where cui in ('RO49548767', '49548767')
   and (postal_code is null or btrim(postal_code) = ''
     or website is null or btrim(website) = '');
