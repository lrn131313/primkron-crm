export interface EquipmentSelect {
  key: string;
  label: string;
  options: string[];
}

export interface EquipmentCategory {
  key: string;
  label: string;
  selects: EquipmentSelect[];
  checkboxes: string[];
}

export const EQUIPMENT_CATEGORIES: EquipmentCategory[] = [
  {
    key: 'audio',
    label: 'Audio și conectivitate',
    selects: [],
    checkboxes: [
      'Apple Carplay',
      'Android Auto',
      'Bluetooth',
      'Radio',
      'Sistem hands-free',
      'Port USB',
      'Wireless charging',
      'Sistem navigație',
      'Sistem audio',
      'Head up display',
      'Monitor cu touch screen',
      'Control vocal',
      'Conexiune Internet',
    ],
  },
  {
    key: 'comfort',
    label: 'Confort',
    selects: [
      {
        key: 'tip_aer_conditionat',
        label: 'Tip aer condiționat',
        options: [
          'Manual',
          'Automat',
          'Climatronic',
          'Climatronic 2 zone',
          'Climatronic 3 zone',
          'Climatronic 4 zone',
        ],
      },
      {
        key: 'tip_acoperis',
        label: 'Tip acoperiș',
        options: ['Normal', 'Decapotabil', 'Targa'],
      },
      {
        key: 'tip_parasolar',
        label: 'Tip parasolar',
        options: ['Manual', 'Electric'],
      },
      {
        key: 'trapa_plafon',
        label: 'Trapă/Plafon panoramic',
        options: ['Trapă', 'Plafon panoramic', 'Trapă + Plafon panoramic'],
      },
      {
        key: 'tapiterie',
        label: 'Tapițerie',
        options: ['Stofă', 'Piele', 'Piele parțială', 'Alcantara', 'Piele + Alcantara', 'Velur'],
      },
    ],
    checkboxes: [
      'Climatizare spate',
      'Scaun șofer ajustabil electric',
      'Scaun pasager ajustabil electric',
      'Încălzire scaun șofer',
      'Încălzire scaun pasager',
      'Suport lombar electric scaun șofer',
      'Suport lombar electric scaun pasager',
      'Scaune față ventilate',
      'Scaune față cu masaj',
      'Scaun cu memorie',
      'Scaune sport față',
      'Încălzire scaune spate',
      'Scaune spate ventilate',
      'Scaune spate cu masaj',
      'Cotieră (față)',
      'Cotieră (spate)',
      'Volan piele',
      'Volan reglabil electric',
      'Volan multifuncțional',
      'Încălzire volan',
      'Volan cu schimbător de viteze',
      'Schimbător viteze piele',
      'Cheie digitală',
      'Keyless entry',
      'Keyless go',
      'Pornire motor Keyless',
      'Încălzire auxiliară',
      'Încălzire cu reglare automată',
      'Senzor ploaie',
      'Parbriz cu încălzire',
      'Ștergătoare parbriz',
      'Geamuri electrice față',
      'Geamuri electrice spate',
      'Privacy glass',
      'Top electric',
      'Top cu telecomandă',
      'Cârlig remorcare',
    ],
  },
  {
    key: 'electric',
    label: 'Mașini electrice',
    selects: [],
    checkboxes: [
      'Sistem recuperare energie',
      'Funcție încărcare rapidă',
      'Cablu încărcare mașină electrică',
    ],
  },
  {
    key: 'electronics',
    label: 'Electronice și asistență șofer',
    selects: [
      {
        key: 'tip_pilot_automat',
        label: 'Tip pilot automat',
        options: ['Fără', 'Tempomat', 'Tempomat adaptiv', 'Tempomat predictiv'],
      },
      {
        key: 'tip_faruri',
        label: 'Tip faruri',
        options: ['Halogen', 'Xenon', 'LED', 'Laser', 'Matrix LED'],
      },
    ],
    checkboxes: [
      'Senzori parcare față',
      'Senzori parcare spate',
      'Asistență la parcare',
      'Sistem de parcare automat',
      'Cameră video 360°',
      'Cameră video spate',
      'Oglinzi exterioare cu reglare electrică',
      'Oglinzi exterioare încălzite',
      'Oglinzi exterioare rabatabile electric',
      'Oglinzi exterioare digitale',
      'Avertizare unghi mort',
      'Asistență schimbare bandă',
      'Lane assist',
      'Controlul distanței',
      'Limitator viteză',
      'Asistență la frânare',
      'Sistem asistență viraj',
      'Controlul tracțiunii',
      'Asistență în pantă',
      'Asistență în rampă',
      'Sistem recunoaștere indicatoare de viteză',
      'Sistem recunoaștere semne trafic',
      'Sistem asistență intersecție',
      'Conducere autonomă',
      'Asistență fază lungă',
      'Faruri direcționale',
      'Faruri autoadaptive',
      'Faruri direcționale dinamice',
      'Faruri cu temporizator',
      'Spălare faruri',
      'Lumini de zi',
      'Lumini de zi LED',
      'Faruri ceață',
      'Faruri ceață LED',
      'Stopuri LED',
      'Follow me home',
      'Iluminare interioară LED',
      'Sistem Start/Stop',
      'Senzori presiune roți',
      'Frână parcare electrică',
      'Servodirecție',
      'Diferențial blocabil',
      'Selector diferențial blocabil',
      'Asistență ambuteiaj',
    ],
  },
  {
    key: 'performance',
    label: 'Performanță și tuning',
    selects: [
      {
        key: 'jante_aliaj',
        label: 'Jante aliaj',
        options: ['15"', '16"', '17"', '18"', '19"', '20"', '21"', '22"'],
      },
      {
        key: 'tip_cauciucuri',
        label: 'Tip cauciucuri',
        options: ['Vară', 'Iarnă', 'All-season'],
      },
    ],
    checkboxes: [
      'Cauciucuri Run-flat',
      'Suspensie confort',
      'Suspensie controlată electronic',
      'Suspensie sport',
      'Suspensie reglabilă',
      'Suspensie pneumatică',
      'Suspensie hidropneumatică',
      'Frâne carbo-ceramice',
      'Filtru de particule',
    ],
  },
  {
    key: 'safety',
    label: 'Siguranță',
    selects: [],
    checkboxes: [
      'ABS',
      'ESP',
      'EBD',
      'Frânare asistată',
      'Sistem asistență frânare oraș',
      'Sistem frânare automată pietoni',
      'Sistem activ frânare urgență',
      'Sistem avertizare pre-coliziune',
      'Avertizare sonoră pre-coliziune',
      'Sistem pre-coliziune spate',
      'Sistem pre-coliziune lateral',
      'Sistem avertizare marșarier',
      'Sistem acustic avertizare pietoni',
      'Sistem monitorizare stare șofer',
      'Sistem activ recomandare pauză șofer',
      'Sistem activ monitorizare șofer cu asistență de urgență',
      'Active lane control assistant',
      'Asistență telefonică urgență',
      'Apelare automată 112',
      'Airbag șofer',
      'Airbag scaun pasager',
      'Airbag genunchi șofer',
      'Airbag genunchi pasager',
      'Airbag-uri cap față',
      'Airbag central șofer și pasager',
      'Airbag-uri frontale pasageri spate',
      'Airbag lateral șofer',
      'Airbag lateral șofer și pasager',
    ],
  },
];

// Build a lookup set of all known features (checkboxes + "Label: Option" for selects)
const _allKnownFeatures = new Set<string>();
EQUIPMENT_CATEGORIES.forEach((cat) => {
  cat.checkboxes.forEach((cb) => _allKnownFeatures.add(cb));
  cat.selects.forEach((sel) => {
    sel.options.forEach((opt) => _allKnownFeatures.add(`${sel.label}: ${opt}`));
  });
});

/**
 * Parse a features array into selected equipment and custom features.
 * Known features match checkboxes or "Label: Option" patterns from selects.
 * Everything else is considered custom.
 */
export function parseFeatures(features: string[]): {
  selectedEquipment: string[];
  customFeatures: string[];
} {
  const selectedEquipment: string[] = [];
  const customFeatures: string[] = [];

  for (const f of features) {
    if (_allKnownFeatures.has(f)) {
      selectedEquipment.push(f);
    } else {
      customFeatures.push(f);
    }
  }

  return { selectedEquipment, customFeatures };
}

/**
 * Merge selected equipment and custom features text into a single features array.
 */
export function mergeFeatures(selectedEquipment: string[], customFeaturesText: string): string[] {
  const custom = customFeaturesText
    .split(',')
    .map((f) => f.trim())
    .filter((f) => f.length > 0);
  return [...selectedEquipment, ...custom];
}
