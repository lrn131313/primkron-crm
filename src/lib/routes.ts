// src/lib/routes.ts — Single source of truth for all application routes

export const ROUTES = {
  // Auth
  login: '/autentificare',
  resetPassword: '/resetare-parola',
  inviteAccept: '/acceptare-invitatie',
  setPassword: '/setare-parola',
  onboarding: '/onboarding',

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

  // Settings
  setari: '/setari',
  setariProfil: '/setari/profil',
  setariPreferinte: '/setari/preferinte',
  setariNotificari: '/setari/notificari',
  setariSecuritate: '/setari/securitate',
  setariFirma: '/setari/firma',
  setariEchipa: '/setari/echipa',
  setariPuncteDeLucru: '/setari/puncte-de-lucru',
  setariSerii: '/setari/serii',
  setariAutomatizari: '/setari/automatizari',
  setariEfactura: '/setari/efactura',
  setariPlan: '/setari/plan',
  setariFacturare: '/setari/facturare',
  setariRecomanda: '/setari/recomanda',
  setariSecuritateOrg: '/setari/securitate-org',
  setariObiective: '/setari/obiective',
  setariPipeline: '/setari/pipeline',

  // Admin
  administrare: '/administrare',
  administrareDealeri: '/administrare/dealeri',
  administrareDealerDetail: (id: string) => `/administrare/dealeri/${id}` as const,
  administrareFunctionalitati: '/administrare/functionalitati',
  administrareJurnalAudit: '/administrare/jurnal-audit',
  administrareRapoarte: '/administrare/rapoarte',
  administrareSetari: '/administrare/setari',

  // Profile / Account
  profil: '/profil',
  cont: '/cont',
} as const;
