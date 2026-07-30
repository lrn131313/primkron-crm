-- ============================================================================
-- SECURITY: galeata PUBLICĂ `dealership_assets` nu mai primește PDF-uri
--
-- CE S-A GĂSIT (2026-07-30, dovedit, nu presupus)
-- Trei documente generate zăceau în galeata PUBLICĂ: o ofertă și un contract
-- cadru de vânzare-cumpărare, din 12–13 iunie 2026. Descărcate cu
--   curl "$URL/storage/v1/object/public/dealership_assets/<cale>"
-- FĂRĂ nicio cheie, fără cont, ca oricine de pe internet: HTTP 200, 168 KB,
-- contract întreg, cu 5 șiruri de 13 cifre în el (forma unui CNP). Erau ale
-- unui dealer de test („Gold Test SRL"), deci datele expuse erau de test — dar
-- mecanismul era real: orice PDF ajuns acolo rămâne descărcabil de oricine,
-- pentru totdeauna, iar calea e ghicibilă (id dealer + numărul documentului).
--
-- DE UNDE VENEAU
-- `api/generate-pdf.ts` încărca acolo până pe 2026-07-02, când a fost mutat în
-- galeata PRIVATĂ `contract-files`. Cele trei erau rămășițe de dinainte —
-- orfane, niciun `contracts.pdf_url` nu le pomenea. Au fost MUTATE în
-- `contract-files` (copiate, verificate la octet, apoi șterse din cea publică),
-- nu aruncate.
--
-- DE CE ERA PERMIS PDF-UL AICI
-- `20260406200000_allow_pdf_in_dealership_assets.sql`, cu motivul scris în ea:
-- „for server-side PDF generation". Motivul a murit pe 2026-07-02, permisiunea
-- a rămas. Atâta timp cât rămâne, un singur `upload()` greșit scurge iar.
--
-- DE CE E SIGUR SĂ-L SCOATEM
-- Galeata ține DOAR imagini: sigla dealerului (`useDealershipSettings`),
-- pozele de profil (`useProfile`, `useTeamManagement`) și brandingul din admin
-- (`useAdminDealerDetail`, care verifică și octeții de început ai fișierului).
-- Niciun `<input accept=...>` din setări sau din admin nu primește PDF.
-- Semnăturile stau separat, în `dealership_signatures` (privată).
--
-- Galeata rămâne publică — sigla trebuie citită fără cheie, și din pagina web
-- și din PDF-ul tipărit. Se închide doar felul de fișier care n-avea ce căuta.
-- ============================================================================

UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
WHERE id = 'dealership_assets';
