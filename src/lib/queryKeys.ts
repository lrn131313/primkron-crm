/**
 * O cheie care se scurtează singură când nu-i dai valoarea.
 *
 * ## Ce se vedea
 *
 * Apeși comutatorul „Trimite facturile pe bune". Apare notificarea verde „ai
 * trecut pe mediul real". Comutatorul rămâne stins, iar textul de sub el spune
 * în continuare „ești pe probă". Dai refresh — abia atunci se mută.
 *
 * ## De ce
 *
 * Interogarea se înregistrează cu `['spv-settings', '<id-dealer>']`. Invalidarea
 * chema `queryKeys.spvSettings()`, adică fără id, care dădea
 * `['spv-settings', undefined]`.
 *
 * TanStack compară cheile element cu element. La al doilea element pune
 * `undefined` lângă `'<id-dealer>'`, vede că nu-s la fel, și renunță. Deci
 * invalidarea nu nimerea NIMIC — tăcut, fără nicio eroare.
 *
 * E ca și cum ai striga într-o clasă „Popescu, cel fără prenume!". Există un
 * Popescu Ion, dar nu se ridică nimeni: n-ai strigat numele lui.
 *
 * Probat (6 aug 2026), cu un `QueryClient` adevărat:
 *   `['spv-settings', undefined]` → interogarea cu id NU se invalidează
 *   `['spv-settings']`            → se invalidează
 *
 * ## Regula
 *
 * Fără argument înseamnă **toate**, deci cheia se scurtează la prefix. Cu
 * argument înseamnă **una anume**, deci rămâne întreagă.
 *
 * 🟥 Se aplică doar cheilor chemate şi fără argument undeva în cod. Testul
 * `__tests__/queryKeys.test.ts` scanează codul și cere ca ORICE cheie chemată
 * fără argument să treacă pe aici — altfel bug-ul se naşte din nou, la fel de
 * tăcut. Semnul că cineva a lovit-o deja înainte: cheile `...Prefix` de mai
 * jos, adăugate ca ocolire.
 */
const prefixSauIntreaga = <const P extends string>(prefix: P, valoare?: string | null) =>
  (valoare === undefined || valoare === null ? [prefix] : [prefix, valoare]) as
    | readonly [P]
    | readonly [P, string];

export const queryKeys = {
  // Cars
  cars: ['cars'] as const,
  car: (id: string) => ['car', id] as const,
  carActivityLog: (carId?: string) => prefixSauIntreaga('car-activity-log', carId),
  carActivityLogPrefix: ['car-activity-log'] as const,
  alerts: ['alerts'] as const,
  alertsKpi: (dealershipId?: string) => ['alerts-kpi', 'v2', dealershipId] as const,
  carImages: (carId?: string) => ['car-images', carId] as const,
  carDocuments: (carId?: string) => ['car-documents', carId] as const,
  carShares: (carId?: string) => ['car-shares', carId] as const,
  carNotes: (carId?: string) => ['car-notes', carId] as const,
  carReservations: ['car-reservations'] as const,
  carReservationsByCar: (carId?: string) => ['car-reservations-by-car', carId] as const,
  carReservationsByCarPrefix: ['car-reservations-by-car'] as const,
  carReservationsByCustomer: (customerId?: string) => ['car-reservations', customerId] as const,
  carPriceHistory: (carId: string) => ['car-price-history', carId] as const,
  carSale: (carId: string) => ['car-sale', carId] as const,
  carSales: (carId?: string) => ['car-sales', carId] as const,
  carInvoices: (carId?: string) => ['car-invoices', carId] as const,
  carPipelineDeals: (carId: string) => ['car-pipeline-deals', carId] as const,

  // Customers
  customers: ['customers'] as const,
  customer: (id: string) => ['customer', id] as const,
  customerActivityLog: (customerId?: string) =>
    prefixSauIntreaga('customer-activity-log', customerId),
  customerNotes: (customerId?: string) => ['customer-notes', customerId] as const,
  customerSales: (customerId: string) => ['customer-sales', customerId] as const,
  saleNotes: (saleId?: string | null) => ['sale-notes', saleId] as const,
  customerServiceTotal: (customerId: string) => ['customer-service-total', customerId] as const,
  customerCarsUnified: (customerId: string) => ['customer-cars-unified', customerId] as const,
  cerereaGdpr: (customerId?: string) => ['cererea-gdpr', customerId] as const,

  // Pipeline / Deals
  pipeline: ['pipeline'] as const,
  deal: (id: string) => ['deal', id] as const,
  dealNotes: (dealId?: string) => ['deal-notes', dealId] as const,
  dealActivityLog: (dealId?: string) => ['deal-activity-log', dealId] as const,
  stagnationThresholds: (dealershipId?: string) => ['stagnation-thresholds', dealershipId] as const,

  // Contracts / Documents
  contracts: ['contracts'] as const,
  contract: (id: string) => ['contract', id] as const,
  contractSnapshot: (contractId?: string) => ['contract-snapshot', contractId] as const,
  contractAttachments: (contractId?: string) => ['contract-attachments', contractId] as const,
  contractAttachmentsPrefix: ['contract-attachments'] as const,
  contractAnnexes: (contractId?: string) => ['contract-annexes', contractId] as const,
  contractAnnexesPrefix: ['contract-annexes'] as const,
  contractParent: (parentContractId?: string | null) =>
    ['contract-parent', parentContractId] as const,
  contractParentPrefix: ['contract-parent'] as const,
  deCeRamaneDocumentul: (contractId?: string | null) =>
    ['de-ce-ramane-documentul', contractId] as const,
  deCeRamaneDocumentulPrefix: ['de-ce-ramane-documentul'] as const,
  contractNotes: (contractId?: string | null) => ['contract-notes', contractId] as const,
  contractClauses: (contractId?: string | null) => ['contract-clauses', contractId] as const,
  documentActivityLog: (docId?: string) => ['document-activity-log', docId] as const,
  documentSeries: ['document-series'] as const,
  invoiceSeries: (dealershipId?: string) => ['invoice-series', dealershipId] as const,
  documentRelatedSales: (customerId?: string) => ['document-related-sales', customerId] as const,

  // Tasks
  tasks: ['tasks'] as const,
  task: (id: string) => ['task', id] as const,
  taskAttachments: (taskId?: string) => ['task-attachments', taskId] as const,
  taskComments: (taskId?: string) => ['task-comments', taskId] as const,
  taskDepsBlockedBy: (taskId?: string) => ['task-deps-blocked-by', taskId] as const,
  taskDepsBlocks: (taskId?: string) => ['task-deps-blocks', taskId] as const,
  taskHistory: (taskId?: string) => ['task-history', taskId] as const,
  taskNotes: (taskId?: string) => ['task-notes', taskId] as const,

  // Test Drives
  testDrives: ['test-drives'] as const,
  allTestDrives: ['all-test-drives'] as const,
  allTestDrivesPaginated: (dealershipId?: string, filters?: unknown) =>
    ['all-test-drives', 'paginated', dealershipId, filters] as const,
  testDrive: (id?: string, dealershipId?: string) => ['test-drive', id, dealershipId] as const,
  testDriveNotes: (id?: string) => ['test-drive-notes', id] as const,
  testDriveKpis: (dealershipId?: string) => prefixSauIntreaga('test-drive-kpis', dealershipId),
  testDriveActivity: (testDriveId?: string) => ['test-drive-activity', testDriveId] as const,
  testDriveActivityPrefix: ['test-drive-activity'] as const,
  testDrivesByCar: (carId?: string, dealershipId?: string) =>
    ['test-drives-by-car', carId, dealershipId] as const,
  testDrivesByCarPrefix: ['test-drives-by-car'] as const,
  upcomingTestDrives: (dealershipId?: string) =>
    prefixSauIntreaga('upcoming-test-drives', dealershipId),
  upcomingTestDrivesPrefix: ['upcoming-test-drives'] as const,
  activeTestDriveForCar: (carId?: string, dealershipId?: string) =>
    ['active-test-drive-for-car', carId, dealershipId] as const,
  activeTestDriveForCarPrefix: (carId?: string) => ['active-test-drive-for-car', carId] as const,
  tdConversionStats: (dealershipId?: string) => ['td-conversion-stats', dealershipId] as const,
  tdLinkedSale: (customerId?: string, carId?: string) =>
    ['td-linked-sale', customerId, carId] as const,

  // Sales
  sales: ['sales'] as const,
  sale: (id?: string, dealershipId?: string) => ['sale', id, dealershipId] as const,
  salePrefix: ['sale'] as const,
  salePayments: (dealershipId?: string, saleId?: string) =>
    ['sale-payments', dealershipId, saleId] as const,
  salePaymentsPrefix: ['sale-payments'] as const,
  saleActivityLog: (saleId?: string) => ['sale-activity-log', saleId] as const,
  saleTasks: (saleId?: string) => ['sale-tasks', saleId] as const,
  saleServiceOrders: (carId?: string) => ['sale-service-orders', carId] as const,
  saleTestDrives: (customerId?: string, carId?: string) =>
    ['sale-test-drives', customerId, carId] as const,
  saleContracts: (customerId?: string, carId?: string) =>
    ['sale-contracts', customerId, carId] as const,
  salesReportRaw: (dealershipId?: string, role?: string, profileId?: string) =>
    ['sales-report-raw', dealershipId, role, profileId] as const,
  salesKpis: (dealershipId?: string, role?: string, profileId?: string) =>
    ['sales-kpis', dealershipId, role, profileId] as const,
  salesKpisPrefix: ['sales-kpis'] as const,

  // Invoices
  invoices: (dealershipId?: string) => prefixSauIntreaga('invoices', dealershipId),
  invoice: (id?: string) => prefixSauIntreaga('invoice', id),
  invoicesByCustomer: (customerId?: string, dealershipId?: string) =>
    ['invoices-by-customer', customerId, dealershipId] as const,
  invoiceNotes: (invoiceId?: string | null) => ['invoice-notes', invoiceId] as const,
  avansurileVanzarii: (saleId?: string | null) => ['avansurile-vanzarii', saleId] as const,
  ceLipsesteLaEmitere: (invoiceId?: string | null) =>
    ['ce-lipseste-la-emitere', invoiceId] as const,
  receivedInvoices: ['received-invoices'] as const,

  // Branches

  // Calendar
  calendarEvents: ['calendar-events'] as const,

  // Settings
  spvSettings: (dealershipId?: string) => prefixSauIntreaga('spv-settings', dealershipId),
  spvSyncInfo: (dealershipId?: string) => ['spv-sync-info', dealershipId] as const,
  dealershipSettings: (dealershipId?: string) =>
    prefixSauIntreaga('dealership-settings', dealershipId),
  dealership: (dealershipId?: string) => ['dealership', dealershipId] as const,
  fullDealershipData: (dealershipId?: string) => ['full-dealership-data', dealershipId] as const,
  signatureUrl: (signaturePath?: string, dealershipId?: string) =>
    ['signature-url', signaturePath, dealershipId] as const,
  cronStatus: (dealershipId?: string) => ['cron-status', dealershipId] as const,
  sharedLinks: (dealershipId?: string) => ['shared-links', dealershipId] as const,

  // Communication
  communicationLogs: ['communication-logs'] as const,

  // Service
  serviceOrders: ['service_orders'] as const,
  serviceOrder: (id?: string) => ['service_order', id] as const,
  serviceNotes: (serviceOrderId?: string) => ['service-notes', serviceOrderId] as const,
  servicePhotos: (serviceOrderId?: string) => ['service-photos', serviceOrderId] as const,

  // Notifications
  notifications: (profileId?: string) => ['notifications', profileId] as const,

  // Team
  teamMembers: ['team-members'] as const,
  locurileDeAgent: (dealershipId?: string) => ['locurile-de-agent', dealershipId] as const,

  // Admin
  admin: ['admin'] as const,
  adminStats: ['admin', 'stats'] as const,
  adminDealers: ['admin', 'dealers'] as const,
  adminFeatures: ['admin', 'features'] as const,
  adminDealershipFeatures: ['admin', 'dealership-features'] as const,
  adminDealershipsBasic: ['admin', 'dealerships-basic'] as const,
  adminAuditLog: ['admin', 'audit-log'] as const,
  /* 🟥 Fișa unui dealer stă SUB prefixul „admin", ca invalidarea de după orice
     acțiune de administrare s-o prindă.

     Măsurat în browser pe 25 aug 2026: cheia era `['admin-dealer-detail', id]`
     — un șir de sine stătător. `invalidateQueries({ queryKey: ['admin'] })` nu-l
     atinge, fiindcă potrivirea e pe bucăți, nu pe litere: „admin-dealer-detail"
     nu e „admin". Am schimbat calea plății, baza a scris „transfer", iar fișa a
     rămas pe ecran cu „Nu se știe". Aceeași capcană e descrisă în
     `useAllAdminDealers` — de-aia tabelul de dealeri a fost mutat sub prefix.

     Comparație: „Popescu" și „Popescu-Ionescu" încep la fel, dar sunt doi
     oameni; strigi unul, vine altul — sau niciunul. */
  adminDealerDetail: (dealerId?: string) => ['admin', 'dealer-detail', dealerId] as const,
  adminFacturiAbonamente: ['admin', 'facturi-abonamente'] as const,
  adminFacturaAbonament: (invoiceId?: string) => ['admin', 'factura-abonament', invoiceId] as const,
  /* Perioada face parte din întrebare, nu doar din răspuns: aceeași firmă
     previzualizată pe septembrie și pe octombrie sunt două hârtii diferite.
     Fără ea în cheie, a doua ar fi venit din cache-ul primei. */
  /* 🟥 Cheia poartă TOT ce schimbă hârtia: perioada ȘI suma. Dacă ar purta
     doar id-ul, a doua previzualizare — cu alt preț negociat — ar primi poza
     celei dintâi din cache și omul ar tăia un număr uitându-se la altă sumă. */
  adminPrevizualizareFacturaAbonament: (
    subscriptionId?: string,
    deLa?: string | null,
    panaLa?: string | null,
    baza?: number | null,
    tva?: number | null
  ) =>
    [
      'admin',
      'previzualizare-factura-abonament',
      subscriptionId,
      deLa ?? null,
      panaLa ?? null,
      baza ?? null,
      tva ?? null,
    ] as const,
  /* Facturile de abonament ale PROPRIEI firme — ce vede dealerul pe
     Setări → Plan. Altă cheie decât cele de admin de mai sus: altă întrebare,
     alt răspuns, alt drept de a o pune. */
  facturileMeleDeAbonament: (dealershipId?: string) =>
    ['facturile-mele-de-abonament', dealershipId] as const,
  facturaMeaDeAbonament: (invoiceId?: string) => ['factura-mea-de-abonament', invoiceId] as const,
  adminLeaduriFaraPlata: ['admin', 'leaduri-fara-plata'] as const,
  adminAnunturiTrimise: ['admin', 'anunturi-trimise'] as const,
  adminCatiPrimescAnuntul: (dealershipId?: string | null) =>
    ['admin', 'cati-primesc-anuntul', dealershipId ?? 'toti'] as const,
  adminReports: ['admin', 'reports'] as const,
  adminSystemSettings: ['admin', 'system-settings'] as const,
  adminSaasTeam: ['admin', 'saas-team'] as const,
  // Support — dealer key is its own namespace; admin keys ride the 'admin' prefix
  // so the admin mutations' invalidateQueries({ queryKey: queryKeys.admin }) reaches them.
  supportMyTickets: ['support', 'my-tickets'] as const,
  adminSupportTickets: ['admin', 'support-tickets'] as const,
  adminSupportTicket: (ticketId?: string) => ['admin', 'support-ticket', ticketId] as const,
  featureDefinitions: ['feature-definitions'] as const,
  dealershipFeature: (dealershipId?: string, featureCode?: string) =>
    ['dealership-feature', dealershipId, featureCode] as const,
  dealershipAllFeatures: (dealershipId?: string) => ['dealership-features', dealershipId] as const,
  systemSettingsMaintenance: ['system-settings', 'maintenance_mode'] as const,

  // Dashboard
  dashboardKpis: (dealershipId?: string, profileId?: string, role?: string) =>
    ['dashboard-kpis', dealershipId, profileId, role] as const,
  dashboardRecentSales: (dealershipId?: string) =>
    ['dashboard-recent-sales', dealershipId] as const,
  dashboardTasks: (dealershipId?: string, profileId?: string, role?: string) =>
    ['dashboard-tasks', dealershipId, profileId, role] as const,
  recentActivity: (dealershipId?: string) => ['recent-activity', dealershipId] as const,
  monthlySales: (dealershipId?: string) => ['monthly-sales', dealershipId] as const,
  topBrands: (dealershipId?: string) => ['top-brands', dealershipId] as const,
  stockStatus: (dealershipId?: string) => ['stock-status', dealershipId] as const,
  itpRcaAlerts: (dealershipId?: string) => ['itp-rca-alerts', dealershipId] as const,
  upcomingTasks: (dealershipId?: string, profileId?: string, role?: string) =>
    ['upcoming-tasks', dealershipId, profileId, role] as const,
  dealershipName: (dealershipId?: string) => ['dealership-name', dealershipId] as const,
  carsSelect: (dealershipId?: string) => ['cars_select', dealershipId] as const,
  reservedCarsLookup: (dealershipId?: string) => ['reserved-cars-lookup', dealershipId] as const,
  saleForCar: (carId?: string) => ['sale-for-car', carId] as const,

  // Reports
  reportCars: (dealershipId?: string) => prefixSauIntreaga('report-cars', dealershipId),
  reportContracts: (dealershipId?: string) => prefixSauIntreaga('report-contracts', dealershipId),
  reportCustomerActivity: (dealershipId?: string) =>
    ['report-customer-activity', dealershipId] as const,
  reportCustomers: (dealershipId?: string) => ['report-customers', dealershipId] as const,
  reportMonthlySalesRpc: (dealershipId?: string) =>
    ['report-monthly-sales-rpc', dealershipId] as const,
  reportPipeline: (dealershipId?: string) => ['report-pipeline', dealershipId] as const,
  reportProfiles: (dealershipId?: string) => ['report-profiles', dealershipId] as const,
  reportServiceOrders: (dealershipId?: string) => ['report-service-orders', dealershipId] as const,
  reportStageTransitions: (dealershipId?: string) =>
    ['report-stage-transitions', dealershipId] as const,
  reportTopBrandsRpc: (dealershipId?: string) => ['report-top-brands-rpc', dealershipId] as const,
  intrastatReports: (dealershipId?: string) => ['intrastat-reports', dealershipId] as const,

  // Automation
  automationRules: (dealershipId?: string) => ['automation-rules', dealershipId] as const,
  automationHistory: (dealershipId?: string) => ['automation-history', dealershipId] as const,

  // Security
  mySessions: ['my-sessions'] as const,
  myLoginHistory: ['my-login-history'] as const,

  // Team Chat
  teamChannels: (dealershipId: string) => ['team-channels', dealershipId] as const,
  teamMessages: (channelId: string) => ['team-messages', channelId] as const,
  teamUnread: (dealershipId: string) => ['team-unread', dealershipId] as const,

  // Subscription
  subscriptionStatus: (dealershipId?: string) => ['subscription-status', dealershipId] as const,
  /**
   * Ce ştie Stripe despre firmă: facturi, card, abonament.
   *
   * Stă aici, nu scrisă de mână în cârlig, fiindcă santinela de timp real de
   * pe rândul de abonament trebuie s-o poată şterge din cache — vezi
   * `useSubscriptionStatus`.
   */
  billingOverview: (dealershipId?: string) => ['billing-overview', dealershipId] as const,
} as const;
