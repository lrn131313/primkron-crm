// src/lib/routes.ts — Single source of truth for all application routes

export const ROUTES = {
  // Auth
  login: '/autentificare',
  resetPassword: '/resetare-parola',
  inviteAccept: '/acceptare-invitatie',
  setPassword: '/setare-parola',
  /** Rutele sunt româneşti. `/onboarding` rămâne ca alias, pentru linkurile
   *  vechi şi filele lăsate deschise — vezi DealerRoutes. */
  onboarding: '/configurare',

  // Main
  dashboard: '/dashboard',
  calendar: '/calendar',
  alerte: '/alerte',
  planuri: '/planuri',
  mesaje: '/mesaje',
  comparare: '/comparare',
  rapoarte: '/rapoarte',
  rapoarteVanzari: '/rapoarte-vanzari',

  // Customers
  clienti: '/clienti',
  clientiNou: '/clienti/nou',
  clientiDetail: (id: string) => `/clienti/${id}` as const,
  clientiEdit: (id: string) => `/clienti/${id}/editare` as const,

  // Cars
  masini: '/masini',
  masiniNou: '/masini/nou',
  masiniDetail: (id: string) => `/masini/${id}` as const,
  masiniEdit: (id: string) => `/masini/${id}/editare` as const,

  // Sales
  vanzari: '/vanzari',
  vanzariNou: '/vanzari/nou',
  vanzariDetail: (id: string) => `/vanzari/${id}` as const,
  vanzariEdit: (id: string) => `/vanzari/${id}/editare` as const,

  // Tasks
  sarcini: '/sarcini',
  sarciniNou: '/sarcini/nou',
  sarciniDetail: (id: string) => `/sarcini/${id}` as const,
  sarciniEdit: (id: string) => `/sarcini/${id}/editare` as const,

  // Test Drive
  testDrive: '/test-drive',
  testDriveNou: '/test-drive/nou',
  testDriveDetail: (id: string) => `/test-drive/${id}` as const,
  testDriveEdit: (id: string) => `/test-drive/${id}/editare` as const,

  // Service
  service: '/service',
  serviceNou: '/service/nou',
  serviceDetail: (id: string) => `/service/${id}` as const,
  serviceEdit: (id: string) => `/service/${id}/editare` as const,

  // Invoices
  facturi: '/facturi',
  facturiNou: '/facturi/nou',
  facturiDetail: (id: string) => `/facturi/${id}` as const,

  // Documents
  documente: '/documente',
  documenteLista: '/documente',
  documenteNou: '/documente/nou',
  documenteEdit: (id: string) => `/documente/${id}/editare` as const,
  documenteGenerator: '/documente/nou',
  documenteDetail: (id: string) => `/documente/${id}` as const,

  // Pipeline
  pipeline: '/pipeline',
  pipelineNou: '/pipeline/oportunitati/nou',
  pipelineDetail: (id: string) => `/pipeline/oportunitati/${id}` as const,
  pipelineEdit: (id: string) => `/pipeline/oportunitati/${id}/editare` as const,

  // Share
  partajareMasina: (token: string) => `/partajare/masina/${token}` as const,

  // Settings — flat 9-tab structure
  setari: '/setari',
  setariProfil: '/setari/profil',
  setariCont: '/setari/cont',
  setariFirma: '/setari/firma',
  setariFirmaEditeaza: '/setari/firma/editeaza',
  setariEchipa: '/setari/echipa',
  setariDocumente: '/setari/documente',
  setariIntegrari: '/setari/integrari',
  setariPlan: '/setari/plan',
  setariRecomanda: '/setari/recomanda',

  // Admin
  administrare: '/administrare',
  administrareDealeri: '/administrare/dealeri',
  administrareDealerDetail: (id: string) => `/administrare/dealeri/${id}` as const,
  administrareJurnalAudit: '/administrare/jurnal-audit',
  administrareRapoarte: '/administrare/rapoarte',
  administrareSetari: '/administrare/setari',

  // Profile / Account
  profil: '/profil',
  cont: '/cont',
} as const;
