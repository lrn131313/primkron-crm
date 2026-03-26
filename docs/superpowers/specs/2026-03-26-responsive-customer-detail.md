# Responsive Customer Detail Page

## Summary

Make the customer detail page fully responsive across all device sizes. Currently breaks below 1280px — field values become invisible on tablet/mobile due to fixed 2-column grid and non-stacking L-frame layout.

## Breakpoints

| Breakpoint | Tailwind | Devices | Layout |
|------------|----------|---------|--------|
| >= 1280px | xl+ | Desktop, ultrawide | Current layout unchanged |
| 1024-1279px | lg | Small laptops | L-frame 2-col, FieldGrid switches to 1-col |
| 768-1023px | md | Tablets | Stack vertical (no L-frame), FieldGrid 1-col |
| < 768px | sm | Phones | Full stack, simplified header, KPI 2x2 |

## Component Changes

### 1. FieldGrid.tsx — Responsive grid

Current: `grid grid-cols-2` (always 2 columns)

Change to: `grid grid-cols-1 md:grid-cols-2`

This makes the label-value pairs stack into a single column below `md` (768px). Each cell keeps its current layout — it just goes from 2 cells per row to 1 cell per row.

Label width responsive: `w-[80px] md:w-[120px]` — narrower labels on mobile to give more space to values.

### 2. CustomerDetailsPage.tsx — L-frame layout

Current (line ~906):
```tsx
<div className="grid grid-cols-[1fr_360px] gap-3 items-start">
```

Change to:
```tsx
<div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
```

Below `lg`, the main content (Date Client + Notă Rapidă) and sidebar (Status & GDPR + Context Vânzare) stack vertically.

### 3. KPI Cards — Responsive grid

Current (around line ~856):
```tsx
<div className="grid grid-cols-4 gap-3">
```

Change to:
```tsx
<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
```

Below `md` (768px), KPI cards show as 2x2 grid instead of 4 in a row.

### 4. Customer Header — Mobile simplification

Current: Name + phone/email icons + status dropdown + Acțiuni button + Editează button + menu

Changes:
- Name: allow wrapping on mobile (`break-words`)
- Action buttons: hide text labels on mobile, show only icons
- Use `flex-wrap` to allow header elements to wrap naturally

Specific classes:
```tsx
// Editează button text
<span className="hidden sm:inline">Editează</span>

// Acțiuni button text
<span className="hidden sm:inline">Acțiuni</span>
```

### 5. Contract Readiness Badge — Full width

Current: fixed width that may overflow on mobile.

Change: add `w-full` to ensure it doesn't cause horizontal scroll.

### 6. Tab Navigation — Scrollable on mobile

Current: tabs may overflow on small screens.

Change: add `overflow-x-auto` to the tab container so tabs become horizontally scrollable on mobile.

## What Does NOT Change

- Sidebar navigation (already responsive with icon-only on mobile)
- Other pages (this spec is scoped to customer detail only)
- Desktop layout (>= 1280px) remains identical
- FieldGrid cell internal layout (label width, value alignment)
- Collapse/expand behavior
- Copy functionality

## Testing Criteria

After implementation, verify on all 9 viewports from the responsive analysis:
1. Desktop Full HD (1920x1080) — unchanged
2. MacBook Pro 14" (1440x900) — unchanged
3. MacBook Air 13" (1280x800) — unchanged
4. Tablet Landscape (1024x768) — FieldGrid 1-col, L-frame still 2-col
5. Tablet Portrait (768x1024) — stacked layout, FieldGrid 1-col
6. Mobile Large (430x932) — full stack, KPI 2x2, simplified header
7. Mobile Medium (393x852) — same as mobile large
8. Mobile Small (375x667) — same, no horizontal scroll
9. Desktop Ultrawide (2560x1440) — unchanged

Zero horizontal scroll on all viewports. All field values fully visible on all viewports.
