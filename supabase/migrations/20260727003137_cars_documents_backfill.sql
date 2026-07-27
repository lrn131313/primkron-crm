-- Backfill: mașinile existente primesc exact cele patru acte pe care șablonul
-- contractului cadru le scria HARDCODAT pentru orice mașină până acum (art. 3.3).
--
-- Nu e o afirmație nouă despre inventar — e afirmația pe care contractele o fac
-- deja astăzi, mutată din șablon în date, unde devine vizibilă și debifabilă per
-- mașină. Fără backfill, toate mașinile din stoc ar tipări „—" la art. 3.3 în
-- ziua în care șablonul trece pe chip.
--
-- Lista e o copie unică, la zi cu `DEFAULT_CAR_DOCUMENTS` din
-- `src/constants/carDocuments.ts`. Nu poate „drifta": rulează o singură dată,
-- pe rândurile care n-au încă nimic.
update public.cars
set documents = array[
  'Cartea de identitate a vehiculului (C.I.V.)',
  'Certificatul de înmatriculare',
  'Fișa de înmatriculare completată și semnată de Vânzător',
  'Dovada inspecției tehnice periodice (I.T.P.)'
]
where documents is null;
