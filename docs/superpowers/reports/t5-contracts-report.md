# T5: Contracts Detail Page — Report

## Ce s-a făcut

1. **Migrare DB** — `deleted_at TIMESTAMPTZ` column pe contracts (soft-delete, legislație contabilă românească). Index `idx_contracts_deleted_at(dealership_id, deleted_at)`. Statusuri noi: `trimis`, `reziliat`.
2. **useContracts hook** — CONTRACT_STATUSES actualizat (6 statusuri), `.is('deleted_at', null)` pe toate query-urile, useDeleteContract → UPDATE `deleted_at = now()` (soft-delete).
3. **ContractStatusBadge** — stiluri cyan (trimis), orange (reziliat).
4. **DocumentDetailPage.tsx** — rescris L-frame layout cu shared components. Ruta: `/documente/:id` (neschimbată).

## Shared Components folosite

| Component | Rol |
|-----------|-----|
| `useDetailPageTabs` | Hash-based tab navigation (#info, #documente, #note, #activitate) |
| `DetailPageLayout` | L-frame: main padding strip, loading/error/404, sidebar + mobile nav, KPI slot, tab shell |
| `DetailPageHeader` | Sticky header: back arrow, identity, status dropdown, primaryAction, secondaryActions |
| `SidebarSection` / `StatusOption` / `HeaderAction` | Type interfaces |

## Dimensiuni

- `DocumentDetailPage.tsx`: **1340 linii** (de la ~1415 pre-refactor)
- Migrare SQL: 33 linii
- ContractStatusBadge: +4 linii (2 statusuri noi)

## Statusuri (6)

| Status | Culoare | Nou? |
|--------|---------|------|
| draft | gray | — |
| generated | blue | — |
| trimis | cyan | DA |
| signed | green | — |
| cancelled | red | — |
| reziliat | orange | DA |

## Tabs implementate

- **Info** — document info, client (cu snapshot la semnare), vehicul, financiar, test drive, observații, relații (documente + vânzări)
- **Documente** — PDF preview cu iframe, generare/regenerare/descărcare
- **Note** — observații document (text simplu)
- **Activitate** — timeline activitate (ActivityTimeline component)

## Features păstrate

- NEXT_DOCUMENT_MAP (workflow: ofertă → CVC → PVR → DITL)
- useContractSnapshot (date client la semnare)
- Duplicate document
- PDF generation (usePdfGenerator, usePdfPreview)
- ContractTypeBadge, ContractStatusBadge
- ContractFormDialog (edit mode)
- Discount display
- 9 tipuri documente

## Deferred (Phase 3+)

- Tab Clauze (editable contract clauses)
- Tab Finalizare (AML + delivery protocol)
- Tab Plăți
- Tab Facturi
- `aml_check_status`, `digital_signature_status`, `delivery_protocol_signed`, `delivery_date` columns
- AML prag 10.000€ alertă
- Drept retragere 14 zile
- RAR Auto-Pass upload
- Garanție ANPC
- Semnătură electronică certSIGN/eIDAS
- TVA marjă vs normal
- Co-owner/spouse authority checks

## Verificări

- `tsc --noEmit` → zero errors
- Browser (Playwright) → zero console errors, toate 4 tabs funcționale
