-- ============================================================
-- Seed: 30 test customers for development/testing
-- Mix: 21 individual (70%) + 9 business (30%)
-- Lead statuses: nou, activ, client, inactiv, de_recontactat, refuzat
-- ============================================================

DO $$
DECLARE
  v_dealership_id UUID;
BEGIN
  -- Get the dealership_id from an existing customer
  SELECT dealership_id INTO v_dealership_id FROM public.customers LIMIT 1;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'No existing customers found — cannot determine dealership_id';
  END IF;

  -- ========================
  -- INDIVIDUAL CUSTOMERS (21)
  -- ========================

  INSERT INTO public.customers (dealership_id, customer_type, first_name, last_name, phone, email, city, county, lead_status, lead_source, customer_category, notes) VALUES
  -- nou (4)
  (v_dealership_id, 'individual', 'Andrei', 'Popescu', '0721345678', 'andrei.popescu@gmail.com', 'București', 'București', 'nou', 'Online', 'retail', 'Interesat de SUV-uri second hand'),
  (v_dealership_id, 'individual', 'Maria', 'Ionescu', '0734567890', 'maria.ionescu@yahoo.com', 'Cluj-Napoca', 'Cluj', 'nou', 'Walk-in', 'retail', NULL),
  (v_dealership_id, 'individual', 'Florin', 'Dumitrescu', '0745678901', 'florin.dumitrescu@hotmail.com', 'Timișoara', 'Timiș', 'nou', 'Facebook', 'retail', 'A văzut anunțul pe Facebook'),
  (v_dealership_id, 'individual', 'Elena', 'Constantinescu', '0756789012', 'elena.const@gmail.com', 'Iași', 'Iași', 'nou', 'Referral', 'retail', 'Recomandată de Popescu Andrei'),

  -- activ (5)
  (v_dealership_id, 'individual', 'Mihai', 'Georgescu', '0767890123', 'mihai.georgescu@outlook.com', 'Brașov', 'Brașov', 'activ', 'Online', 'retail', 'Negociază pentru Dacia Duster 2024'),
  (v_dealership_id, 'individual', 'Ana', 'Stoica', '0778901234', 'ana.stoica@gmail.com', 'Constanța', 'Constanța', 'activ', 'Walk-in', 'retail', 'Caută mașină pentru soț'),
  (v_dealership_id, 'individual', 'Cristian', 'Radu', '0712345679', 'cristian.radu@yahoo.com', 'Oradea', 'Bihor', 'activ', 'Referral', 'retail', 'Vrea test drive'),
  (v_dealership_id, 'individual', 'Ioana', 'Marin', '0723456780', 'ioana.marin@gmail.com', 'Pitești', 'Argeș', 'activ', 'Facebook', 'retail', NULL),
  (v_dealership_id, 'individual', 'Alexandru', 'Popa', '0734567891', 'alex.popa@gmail.com', 'Sibiu', 'Sibiu', 'activ', 'Online', 'retail', 'Compară oferte cu alte dealership-uri'),

  -- client (5)
  (v_dealership_id, 'individual', 'Daniela', 'Vasile', '0745678902', 'daniela.vasile@yahoo.com', 'Ploiești', 'Prahova', 'client', 'Walk-in', 'retail', 'A cumpărat Renault Clio 2023'),
  (v_dealership_id, 'individual', 'Ion', 'Stanescu', '0756789013', 'ion.stanescu@gmail.com', 'Galați', 'Galați', 'client', 'Referral', 'retail', 'Client fidel, a doua achiziție'),
  (v_dealership_id, 'individual', 'Raluca', 'Toma', '0767890124', 'raluca.toma@outlook.com', 'Craiova', 'Dolj', 'client', 'Online', 'retail', 'Volkswagen Golf 8 — plată integrală'),
  (v_dealership_id, 'individual', 'Gheorghe', 'Rusu', '0778901235', 'gheorghe.rusu@yahoo.com', 'Bacău', 'Bacău', 'client', 'Walk-in', 'retail', NULL),
  (v_dealership_id, 'individual', 'Adriana', 'Moldovan', '0712345680', 'adriana.moldovan@gmail.com', 'Baia Mare', 'Maramureș', 'client', 'Facebook', 'retail', 'Skoda Octavia leasing'),

  -- inactiv (3)
  (v_dealership_id, 'individual', 'Vasile', 'Dumitru', '0723456781', 'vasile.dumitru@yahoo.com', 'Suceava', 'Suceava', 'inactiv', 'Online', 'retail', 'Nu mai răspunde la telefon'),
  (v_dealership_id, 'individual', 'Simona', 'Barbu', '0734567892', 'simona.barbu@gmail.com', 'Arad', 'Arad', 'inactiv', 'Walk-in', 'retail', NULL),
  (v_dealership_id, 'individual', 'Lucian', 'Ene', '0745678903', 'lucian.ene@hotmail.com', 'Târgu Mureș', 'Mureș', 'inactiv', 'Referral', 'retail', 'S-a mutat din țară'),

  -- de_recontactat (2)
  (v_dealership_id, 'individual', 'Carmen', 'Florea', '0756789014', 'carmen.florea@gmail.com', 'Buzău', 'Buzău', 'de_recontactat', 'Online', 'retail', 'De sunat în aprilie'),
  (v_dealership_id, 'individual', 'Bogdan', 'Ciobanu', '0767890125', 'bogdan.ciobanu@yahoo.com', 'Deva', 'Hunedoara', 'de_recontactat', 'Facebook', 'retail', 'Așteaptă bonus de la firmă'),

  -- refuzat (2)
  (v_dealership_id, 'individual', 'Tatiana', 'Oprea', '0778901236', 'tatiana.oprea@gmail.com', 'Bistrița', 'Bistrița-Năsăud', 'refuzat', 'Walk-in', 'retail', 'Prea scump, a cumpărat de la concurență'),
  (v_dealership_id, 'individual', 'Dragoș', 'Neagu', '0712345681', 'dragos.neagu@outlook.com', 'Piatra Neamț', 'Neamț', 'refuzat', 'Online', 'retail', 'Nu a obținut finanțare');

  -- ========================
  -- BUSINESS CUSTOMERS (9)
  -- ========================

  INSERT INTO public.customers (dealership_id, customer_type, company_name, first_name, last_name, phone, email, city, county, cui, vat_payer, lead_status, lead_source, customer_category, notes) VALUES
  -- nou (2)
  (v_dealership_id, 'business', 'AutoFleet Solutions SRL', 'Adrian', 'Lazăr', '0721100200', 'office@autofleet.ro', 'București', 'București', 'RO41523876', true, 'nou', 'Online', 'fleet', 'Caută 5 mașini pentru flotă'),
  (v_dealership_id, 'business', 'Construct Pro SA', 'Marius', 'Dinu', '0734200300', 'achizitii@constructpro.ro', 'Cluj-Napoca', 'Cluj', 'RO29184756', true, 'nou', 'Referral', 'commercial', 'Interesat de utilitare'),

  -- activ (2)
  (v_dealership_id, 'business', 'TechVision SRL', 'Cristina', 'Niță', '0745300400', 'cristina@techvision.ro', 'Timișoara', 'Timiș', 'RO35672918', true, 'activ', 'Walk-in', 'fleet', 'Negociază leasing operațional 3 mașini'),
  (v_dealership_id, 'business', 'Logistica Rapidă SRL', 'Daniel', 'Petre', '0756400500', 'daniel.petre@logistica-rapida.ro', 'Brașov', 'Brașov', 'RO18294567', true, 'activ', 'Online', 'commercial', 'Dube frigorifice — urgente'),

  -- client (2)
  (v_dealership_id, 'business', 'Agro Vest SA', 'Sorin', 'Matei', '0767500600', 'sorin.matei@agrovest.ro', 'Arad', 'Arad', 'RO52738194', true, 'client', 'Referral', 'fleet', 'Flotă de 12 vehicule achiziționate'),
  (v_dealership_id, 'business', 'Distribuzione Express SRL', 'Laura', 'Sandu', '0778600700', 'laura@distribuzione.ro', 'Constanța', 'Constanța', 'RO64819273', false, 'client', 'Facebook', 'commercial', 'Contract cadru pe 2 ani'),

  -- inactiv (1)
  (v_dealership_id, 'business', 'Imobiliare Invest SRL', 'Gabriel', 'Petrescu', '0712700800', 'gabriel@imobinvest.ro', 'Iași', 'Iași', 'RO73945182', true, 'inactiv', 'Walk-in', 'commercial', 'Buget amânat pentru Q3'),

  -- de_recontactat (1)
  (v_dealership_id, 'business', 'Farmacia Verde SRL', 'Monica', 'Dragomir', '0723800900', 'monica@farmaciaverde.ro', 'Sibiu', 'Sibiu', 'RO81627394', false, 'de_recontactat', 'Online', 'retail', 'Așteaptă aprobarea de la administrator'),

  -- refuzat (1)
  (v_dealership_id, 'business', 'Transport Mondial SRL', 'Rareș', 'Voicu', '0734900100', 'rares.voicu@transportmondial.ro', 'Oradea', 'Bihor', 'RO92736481', true, 'refuzat', 'Referral', 'fleet', 'Au ales alt furnizor — preț mai bun');

END;
$$;
