# Primkron CRM — Agent Prompts per Secțiune

> Paste prompt-ul secțiunii dorite într-un terminal Claude Code separat.
> Adaugă task-ul tău după `TASK:` la final.
> Fiecare agent editează DOAR fișierele din secțiunea lui.

---

## 1. DASHBOARD

```
Lucrezi pe secțiunea DASHBOARD a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU înainte de orice modificare:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`
Orice UI scrii/modifici TREBUIE să respecte regulile de acolo. Nu improviza design.

GOLD STANDARD (referință — citește când ai nevoie de un pattern):
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- List/Table: `src/components/customers/CustomersList.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`
- Form: `src/components/customers/CustomerEditForm.tsx`
- Actions Dropdown: `src/components/customers/CustomerActionsDropdown.tsx`
- Filters: `src/components/customers/CustomersFilters.tsx`

FIȘIERELE TALE (editezi DOAR acestea):
- `src/pages/Dashboard.tsx`
- `src/components/dashboard/StatsCards.tsx`
- `src/components/dashboard/RecentSalesCard.tsx`
- `src/components/dashboard/RecentTasks.tsx`
- `src/components/dashboard/UpcomingTestDrives.tsx`
- `src/components/dashboard/SalesTrendChart.tsx`
- `src/components/dashboard/StockStatusChart.tsx`
- `src/components/dashboard/TopBrandsChart.tsx`
- `src/components/dashboard/InventoryAgeCard.tsx`
- `src/components/dashboard/AlertsItpRcaCard.tsx`
- `src/components/dashboard/RecentActivity.tsx`
- Poți crea fișiere NOI în src/components/dashboard/ dacă task-ul o cere
- Hooks relevante: src/hooks/ (poți citi/modifica hooks existente sau crea noi)

REGULI:
- NU edita fișiere din alte secțiuni (customers, cars, tasks etc.)
- NU face git commit
- Respectă DESIGN-SYSTEM.md pt orice element UI
- Dacă creezi componente noi, urmează pattern-urile din gold standard
- Dacă scrii SQL migrations, pune-le în supabase/migrations/ cu format `20260311HHMMSS_description.sql`
- Toasts în română (§11), dates cu safeFormatDate + locale ro (§12), currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 2. CALENDAR

```
Lucrezi pe secțiunea CALENDAR a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- List/Table: `src/components/customers/CustomersList.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`
- Actions Dropdown: `src/components/customers/CustomerActionsDropdown.tsx`

FIȘIERELE TALE:
- `src/pages/calendar/CalendarTestIndex.tsx`
- `src/components/calendar/FullCalendarView.tsx`
- `src/components/calendar/CalendarHeader.tsx`
- `src/components/calendar/CalendarSidebar.tsx`
- `src/hooks/useCalendarEvents.ts`
- Poți crea fișiere noi în src/components/calendar/ și src/pages/calendar/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md pt orice element UI
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 3. INVENTAR (Cars)

```
Lucrezi pe secțiunea INVENTAR (Cars) a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- List/Table: `src/components/customers/CustomersList.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`
- Form: `src/components/customers/CustomerEditForm.tsx`
- Actions Dropdown: `src/components/customers/CustomerActionsDropdown.tsx`
- Filters: `src/components/customers/CustomersFilters.tsx`

FIȘIERELE TALE:
- `src/pages/cars/CarsIndex.tsx`
- `src/pages/cars/CarDetailPageRoute.tsx`
- `src/pages/cars/CarFormPage.tsx`
- `src/components/cars/CarDetailPage.tsx`
- `src/components/cars/CarsList.tsx`
- `src/components/cars/CarsGridView.tsx`
- `src/components/cars/CarDetailsSheet.tsx`
- `src/components/cars/CarFormDialog.tsx`
- `src/components/cars/CarsFilters.tsx`
- `src/components/cars/CarEquipmentTab.tsx`
- `src/components/cars/CarStatusBadge.tsx`
- `src/components/cars/ItpRcaBadge.tsx`
- `src/components/cars/CarReserveDialog.tsx`
- `src/components/cars/ImageGalleryUploader.tsx`
- `src/components/cars/CarsKpiCards.tsx`
- `src/hooks/useCars.ts`, `src/hooks/useCarReservations.ts`, `src/hooks/useCarNotes.ts`, `src/hooks/useCarImages.ts`, `src/hooks/useCarActivityLog.ts`
- Poți crea fișiere noi în src/components/cars/ și src/pages/cars/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 4. COMPARARE

```
Lucrezi pe secțiunea COMPARARE a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`

FIȘIERELE TALE:
- `src/pages/compare/CompareIndex.tsx`
- `src/components/compare/CompareTable.tsx`
- `src/components/compare/CarSelector.tsx`
- `src/components/compare/MobileCompareView.tsx`
- `src/contexts/CompareContext.tsx`
- Poți crea fișiere noi în src/components/compare/ și src/pages/compare/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 5. PIPELINE / LEADS

```
Lucrezi pe secțiunea PIPELINE / LEADS a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- List/Table: `src/components/customers/CustomersList.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`
- Actions Dropdown: `src/components/customers/CustomerActionsDropdown.tsx`
- Filters: `src/components/customers/CustomersFilters.tsx`

FIȘIERELE TALE:
- `src/pages/pipeline/PipelineIndex.tsx`
- `src/pages/pipeline/DealFormPage.tsx`
- `src/components/pipeline/PipelineKanban.tsx`
- `src/components/pipeline/PipelineList.tsx`
- `src/components/pipeline/MobilePipelineView.tsx`
- `src/components/pipeline/PipelineColumn.tsx`
- `src/components/pipeline/PipelineDealCard.tsx`
- `src/components/pipeline/DealDetailsSheet.tsx`
- `src/components/pipeline/DealFormDialog.tsx`
- `src/components/pipeline/PipelineFilters.tsx`
- `src/components/pipeline/PipelineStageBadge.tsx`
- `src/hooks/usePipeline.ts`
- Poți crea fișiere noi în src/components/pipeline/ și src/pages/pipeline/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 6. TEST DRIVES

```
Lucrezi pe secțiunea TEST DRIVES a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- List/Table: `src/components/customers/CustomersList.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`
- Form: `src/components/customers/CustomerEditForm.tsx`
- Actions Dropdown: `src/components/customers/CustomerActionsDropdown.tsx`
- Filters: `src/components/customers/CustomersFilters.tsx`

FIȘIERELE TALE:
- `src/pages/test-drives/TestDrivesIndex.tsx`
- `src/pages/test-drives/TestDriveDetailPage.tsx`
- `src/pages/test-drives/TestDriveFormPage.tsx`
- `src/components/test-drives/TestDrivesList.tsx`
- `src/components/test-drives/TestDriveAgenda.tsx`
- `src/components/test-drives/TestDriveAddDialog.tsx`
- `src/components/test-drives/TestDriveEditDialog.tsx`
- `src/components/test-drives/TestDriveViewDialog.tsx`
- `src/components/test-drives/TestDrivesFilters.tsx`
- `src/components/test-drives/TestDriveActivityLog.tsx`
- `src/components/test-drives/TestDriveHistoryTable.tsx`
- `src/components/test-drives/TestDriveChecklist.tsx`
- `src/components/test-drives/TestDriveDocChecklist.tsx`
- `src/components/test-drives/TestDriveDocuments.tsx`
- `src/components/test-drives/TestDriveKPIs.tsx`
- `src/components/test-drives/TestDriveActionsDropdown.tsx`
- `src/hooks/useTestDrives.ts`, `src/hooks/useAllTestDrives.ts`, `src/hooks/useTestDriveNotes.ts`, `src/hooks/useTestDriveExtras.ts`
- Poți crea fișiere noi în src/components/test-drives/ și src/pages/test-drives/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 7. DOCUMENTE (Contracts)

```
Lucrezi pe secțiunea DOCUMENTE (Contracts) a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- List/Table: `src/components/customers/CustomersList.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`
- Actions Dropdown: `src/components/customers/CustomerActionsDropdown.tsx`
- Filters: `src/components/customers/CustomersFilters.tsx`

FIȘIERELE TALE:
- `src/pages/contracts/ContractsIndex.tsx`
- `src/components/contracts/ContractsList.tsx`
- `src/components/contracts/ContractDetailsSheet.tsx`
- `src/components/contracts/ContractFormDialog.tsx`
- `src/components/contracts/ContractsFilters.tsx`
- `src/components/contracts/ContractStatusBadge.tsx`
- `src/components/contracts/ContractTypeBadge.tsx`
- `src/components/contracts/ContractKPICards.tsx`
- `src/components/contracts/DocumentGeneratorInline.tsx`
- `src/components/contracts/DocumentPreviewEditor.tsx`
- `src/components/contracts/ContractDocumentsDialog.tsx`
- `src/components/contracts/DocumentsSidebar.tsx`
- `src/components/contracts/DocumentTypeSelector.tsx`
- `src/hooks/useContracts.ts`, `src/hooks/usePdfGenerator.ts`, `src/hooks/useDocumentSeries.ts`
- Poți crea fișiere noi în src/components/contracts/ și src/pages/contracts/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 8. SERVICE

```
Lucrezi pe secțiunea SERVICE a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- List/Table: `src/components/customers/CustomersList.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`
- Form: `src/components/customers/CustomerEditForm.tsx`
- Actions Dropdown: `src/components/customers/CustomerActionsDropdown.tsx`

FIȘIERELE TALE:
- `src/pages/service/ServiceIndex.tsx`
- `src/pages/service/ServiceDetailPage.tsx`
- `src/pages/service/ServiceFormPage.tsx`
- `src/components/service/ServiceList.tsx`
- `src/components/service/ServiceDetailsSheet.tsx`
- `src/components/service/ServiceFormDialog.tsx`
- `src/components/service/ServiceFilters.tsx`
- `src/components/service/ServiceStatusBadge.tsx`
- `src/components/service/ServiceKPICards.tsx`
- `src/components/service/ServiceActionsDropdown.tsx`
- `src/hooks/useServiceOrders.ts`, `src/hooks/useServiceNotes.ts`
- Poți crea fișiere noi în src/components/service/ și src/pages/service/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 9. TASKS

```
Lucrezi pe secțiunea TASKS a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- List/Table: `src/components/customers/CustomersList.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`
- Form: `src/components/customers/CustomerEditForm.tsx`
- Actions Dropdown: `src/components/customers/CustomerActionsDropdown.tsx`

FIȘIERELE TALE:
- `src/pages/tasks/TasksIndex.tsx`
- `src/pages/tasks/TaskDetailPage.tsx`
- `src/pages/tasks/TaskFormPage.tsx`
- `src/components/tasks/TasksList.tsx`
- `src/components/tasks/TasksKanban.tsx`
- `src/components/tasks/TasksTypeBoard.tsx`
- `src/components/tasks/TaskDetailsSheet.tsx`
- `src/components/tasks/TaskFormDialog.tsx`
- `src/components/tasks/TaskViewDialog.tsx`
- `src/components/tasks/TasksFilters.tsx`
- `src/components/tasks/TaskStatusBadge.tsx`
- `src/components/tasks/TaskPriorityBadge.tsx`
- `src/components/tasks/TaskComments.tsx`
- `src/components/tasks/TaskAttachments.tsx`
- `src/components/tasks/TaskHistory.tsx`
- `src/components/tasks/TaskDependencies.tsx`
- `src/components/tasks/TaskTemplatesDialog.tsx`
- `src/components/tasks/DashboardTasksWidget.tsx`
- `src/hooks/useTasks.ts`, `src/hooks/useTaskComments.ts`, `src/hooks/useTaskAttachments.ts`, `src/hooks/useTaskDependencies.ts`, `src/hooks/useTaskTemplates.ts`, `src/hooks/useTaskHistory.ts`
- Poți crea fișiere noi în src/components/tasks/ și src/pages/tasks/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 10. RAPOARTE

```
Lucrezi pe secțiunea RAPOARTE a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`

FIȘIERELE TALE:
- `src/pages/reports/ReportsIndex.tsx`
- `src/components/reports/EntrepreneurDashboard.tsx`
- `src/components/reports/FinancialReports.tsx`
- `src/components/reports/InventoryReports.tsx`
- `src/components/reports/SalesAgentReports.tsx`
- `src/components/reports/LeadReports.tsx`
- `src/components/reports/ServiceReports.tsx`
- `src/hooks/useReportData.ts`
- Poți crea fișiere noi în src/components/reports/ și src/pages/reports/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 11. SETĂRI

```
Lucrezi pe secțiunea SETĂRI a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

GOLD STANDARD:
- Page Index: `src/pages/customers/CustomersIndex.tsx`
- Detail Page: `src/pages/customers/CustomerDetailsPage.tsx`
- Form: `src/components/customers/CustomerEditForm.tsx`

FIȘIERELE TALE:
- `src/pages/settings/SettingsIndex.tsx`
- `src/components/settings/CompanyInfoTab.tsx`
- `src/components/settings/CompanyInfoEditDialog.tsx`
- `src/components/settings/ProfileTab.tsx`
- `src/components/settings/ProfileEditDialog.tsx`
- `src/components/settings/TeamTab.tsx`
- `src/components/settings/AddAgentDialog.tsx`
- `src/components/settings/EditAgentDialog.tsx`
- `src/components/settings/TeamMemberDetailsSheet.tsx`
- `src/components/settings/BrandingTab.tsx`
- `src/components/settings/DocumentSeriesTab.tsx`
- `src/hooks/useDealershipSettings.ts`, `src/hooks/useTeamManagement.ts`, `src/hooks/useTeamMembers.ts`, `src/hooks/useProfile.ts`
- Poți crea fișiere noi în src/components/settings/ și src/pages/settings/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```

---

## 12. CLIENȚI (Customers)

```
Lucrezi pe secțiunea CLIENȚI (Customers) a CRM-ului Primkron (React + TypeScript + Tailwind + shadcn/ui + Supabase).
Aceasta este secțiunea GOLD STANDARD — orice modificare trebuie să rămână referință pentru toate celelalte secțiuni.

DESIGN SYSTEM — Citește OBLIGATORIU:
- `D:\PROJECTS\CRM\dealership-companion\DESIGN-SYSTEM.md`

FIȘIERELE TALE:
- `src/pages/customers/CustomersIndex.tsx`
- `src/pages/customers/CustomerDetailsPage.tsx`
- `src/pages/customers/CustomerFormPage.tsx`
- `src/components/customers/CustomersList.tsx`
- `src/components/customers/CustomerDetailsSheet.tsx`
- `src/components/customers/CustomerFormDialog.tsx`
- `src/components/customers/CustomerEditForm.tsx`
- `src/components/customers/CustomersFilters.tsx`
- `src/components/customers/CustomerTypeBadge.tsx`
- `src/components/customers/LeadStatusBadge.tsx`
- `src/components/customers/CustomerActionsDropdown.tsx`
- `src/components/customers/CustomerContractsSection.tsx`
- `src/components/customers/ReserveCarDialog.tsx`
- `src/components/customers/CustomersKpiCards.tsx`
- `src/hooks/useCustomers.ts`, `src/hooks/useCustomerNotes.ts`, `src/hooks/useCustomerActivityLog.ts`
- Poți crea fișiere noi în src/components/customers/ și src/pages/customers/

REGULI:
- NU edita fișiere din alte secțiuni
- NU face git commit
- Respectă DESIGN-SYSTEM.md — dacă adaugi un pattern NOU care nu e documentat, menționează-l în raport ca să actualizez design system-ul
- SQL migrations → supabase/migrations/
- Toasts română, dates safeFormatDate, currency ro-RO EUR
- Raportează la final ce ai modificat/creat/șters

TASK:
```
