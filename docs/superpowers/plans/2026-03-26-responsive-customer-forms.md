# Responsive ADD/EDIT Customer Forms — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make customer ADD and EDIT form pages fully responsive across all viewports (375px–1920px).

**Architecture:** Pure CSS class changes in 2 existing files. No new files, no logic changes. All responsive behavior via Tailwind `sm:` prefix (640px breakpoint). Visual verification via Playwright screenshots at 5 viewports.

**Tech Stack:** React, TailwindCSS, shadcn/ui

---

### Task 1: Header — Stack Breadcrumb + Type Pill on Mobile

**Files:**
- Modify: `src/components/customers/CustomerFormShell.tsx:102`

- [ ] **Step 1: Update header flex container**

Change line 102 from:
```tsx
<div className="flex items-center justify-between gap-2 text-sm h-9">
```
to:
```tsx
<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
```

- [ ] **Step 2: Add `w-fit` to ADD mode type pill**

Change line 130 from:
```tsx
<div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-9 text-sm">
```
to:
```tsx
<div className="w-fit flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-9 text-sm">
```

- [ ] **Step 3: Add `w-fit` to EDIT mode type pill**

Change line 155 from:
```tsx
<div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-9 text-sm">
```
to:
```tsx
<div className="w-fit flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-9 text-sm">
```

- [ ] **Step 4: Verify in browser**

Open `http://localhost:8080/customers/new?type=individual&tab=contact` and resize to 375px width. Breadcrumb should be on first line, type pill below it left-aligned. At 640px+, they should be on the same row.

- [ ] **Step 5: Commit**

```bash
git add src/components/customers/CustomerFormShell.tsx
git commit -m "style: stack breadcrumb + type pill vertically on mobile forms"
```

---

### Task 2: Stepper Labels — Hide Sublabels on Mobile

**Files:**
- Modify: `src/components/customers/CustomerFormContent.tsx:148`

- [ ] **Step 1: Wrap sublabel in responsive span**

Change line 148 from:
```tsx
                  {step.label} {step.sublabel}
```
to:
```tsx
                  {step.label}<span className="hidden sm:inline"> {step.sublabel}</span>
```

Note: The space before `{step.sublabel}` moves inside the span so there's no trailing space on mobile.

- [ ] **Step 2: Verify in browser**

At 375px: stepper should show "Contact", "Documente", "Marketing".
At 640px+: stepper should show "Contact & Locație", "Documente și ID", "Marketing & Note".

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/CustomerFormContent.tsx
git commit -m "style: hide stepper sublabels on mobile for better fit"
```

---

### Task 3: Field Grids — Add Responsive Breakpoints

**Files:**
- Modify: `src/components/customers/CustomerFormContent.tsx`

This is the largest task — 20 grid declarations across the file. Apply changes methodically by section.

- [ ] **Step 1: Update all `grid-cols-2` to `grid-cols-1 sm:grid-cols-2`**

Apply to ALL of these lines (16 occurrences). Use find-and-replace but **exclude** lines 201 and 300 (email/phone/secondary_phone groups — handled in Task 5):

| Line | Section | Fields |
|------|---------|--------|
| 173 | PF names | Prenume, Nume |
| 263 | PF CNP + birth_date | CNP, Data nașterii |
| 377 | PJ city/county | Localitate, Județ |
| 448 | — | *(skip — this is grid-cols-4)* |
| 476 | — | *(skip — this is grid-cols-4)* |
| 530 | PJ country/lead_source | Țară, Sursa Lead |
| 566 | Interest card | Model Interes, Buget |
| 620 | Deal context | Data Estimată, Tip Finanțare |
| 654 | Deal context | Trade-in desc, checkbox |
| 692 | Deal context | Competitor, ... |
| 875 | CI card | Serie CI, Număr CI |
| 965 | CI validity | ... |
| 1003 | PJ Rep names | Prenume, Nume |
| 1039 | PJ Rep phone/email | Telefon, Email |
| 1152 | Contact person | Telefon, Email |
| 1286 | Bank details | Bancă, IBAN |
| 1314 | Bank details (PJ) | Bancă, IBAN |

For each line, change:
```tsx
<div className="grid grid-cols-2 gap-4">
```
to:
```tsx
<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
```

**Important:** Lines 201 and 300 are the email/phone/secondary_phone groups (3 fields) — skip these, they're handled in Task 5.

- [ ] **Step 2: Update `grid-cols-4` to `grid-cols-2 sm:grid-cols-4` (2 occurrences)**

Line 448 (Strada + Nr):
```tsx
<div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
```

Line 476 (Bloc/Scara/Etaj/Apt):
```tsx
<div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
```

- [ ] **Step 3: Update `col-span-3` to `col-span-2 sm:col-span-3`**

Line 453 (Strada field):
```tsx
<FormItem className="col-span-2 sm:col-span-3">
```

- [ ] **Step 4: Update `grid-cols-3` to `grid-cols-1 sm:grid-cols-3` (2 occurrences)**

Line 903 (CI: Emis de / Data emitere / Data expirare):
```tsx
<div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
```

Line 1192 (PJ Rep: CI dates):
```tsx
<div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
```

- [ ] **Step 5: Verify in browser**

At 375px: all form fields should stack single-column. Address fields (Bloc/Scara/Etaj/Apt) should be 2-col. Strada should be full-width.
At 640px+: layout should match current behavior exactly.

- [ ] **Step 6: Commit**

```bash
git add src/components/customers/CustomerFormContent.tsx
git commit -m "style: add responsive breakpoints to all form field grids"
```

---

### Task 4: Action Buttons — Icon-Only "Anuleaza" on Mobile

**Files:**
- Modify: `src/components/customers/CustomerFormShell.tsx:335-337`

- [ ] **Step 1: Update "Anuleaza" button**

Change lines 335-337 from:
```tsx
                  <Button type="button" variant="outline" size="sm" onClick={onClose}>
                    Anulează
                  </Button>
```
to:
```tsx
                  <Button type="button" variant="outline" size="sm" onClick={onClose} aria-label="Anulează">
                    <X className="h-4 w-4 sm:mr-2" />
                    <span className="hidden sm:inline">Anulează</span>
                  </Button>
```

Note: `X` is already imported at line 10 in CustomerFormShell.tsx.

- [ ] **Step 2: Verify in browser**

At 375px on EDIT page last tab: "Anuleaza" should show only the X icon. At 640px+: should show "X Anuleaza" with text.

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/CustomerFormShell.tsx
git commit -m "style: icon-only cancel button on mobile forms"
```

---

### Task 5: Layout Bug Fixes

**Files:**
- Modify: `src/components/customers/CustomerFormContent.tsx`

- [ ] **Step 1: Fix email/phone/secondary_phone grid (PF — line 201)**

Change line 201 from:
```tsx
            <div className="grid grid-cols-2 gap-4">
```
to:
```tsx
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
```

- [ ] **Step 2: Fix email/phone/secondary_phone grid (PJ — line 300)**

Change line 300 from:
```tsx
            <div className="grid grid-cols-2 gap-4">
```
to:
```tsx
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
```

- [ ] **Step 3: Remove grid wrapper from "Funcție" solo field (line 1067)**

Change lines 1067-1081 from:
```tsx
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="representative_position"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Funcție</FormLabel>
                      <FormControl>
                        <Input {...field} className="h-9 text-sm" placeholder="Administrator" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
```
to:
```tsx
              <FormField
                control={form.control}
                name="representative_position"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Funcție</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-9 text-sm" placeholder="Administrator" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
```

- [ ] **Step 4: Verify in browser**

- PF form: email, phone, secondary_phone should be 3 equal columns on desktop, stacked on mobile
- PJ form: same for email/phone/secondary_phone
- PJ form, Documents tab: "Funcție" field should be full-width (no empty space on right)

- [ ] **Step 5: Commit**

```bash
git add src/components/customers/CustomerFormContent.tsx
git commit -m "fix: correct grid layouts for 3-field groups and solo Functie field"
```

---

### Task 6: TypeScript Check + Visual Verification

**Files:**
- No code changes — verification only

- [ ] **Step 1: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 2: Take screenshots at all viewports**

Using Playwright MCP, verify both ADD and EDIT forms at:
- 1920x1080 (desktop)
- 1024x768 (tablet landscape)
- 768x1024 (tablet portrait)
- 430x932 (mobile large)
- 375x667 (mobile small)

Check these pages:
- `http://localhost:8080/customers/new` (pre-step)
- `http://localhost:8080/customers/new?type=individual&tab=contact` (PF form)
- `http://localhost:8080/customers/new?type=business&tab=contact` (PJ form)
- `http://localhost:8080/customers/{id}/edit` (edit form)

- [ ] **Step 3: Final commit with all changes**

```bash
git add -A
git commit -m "style: responsive ADD/EDIT customer forms across all viewports"
```

---

## Self-Review Checklist

| Spec Section | Task | Status |
|-------------|------|--------|
| 1. Header breadcrumb + pill | Task 1 | Covered |
| 2. Stepper labels | Task 2 | Covered |
| 3. Field grids (16x cols-2) | Task 3, Step 1 | Covered |
| 3. Field grids (2x cols-4) | Task 3, Step 2 | Covered |
| 3. Field grids (col-span-3) | Task 3, Step 3 | Covered |
| 3. Field grids (2x cols-3) | Task 3, Step 4 | Covered |
| 4. Action buttons | Task 4 | Covered |
| 5. Pre-step & CUI (no changes) | — | N/A |
| 6. Funcție solo field | Task 5, Step 3 | Covered |
| 6. 3-field email/phone group | Task 5, Steps 1-2 | Covered |
| Accessibility (sr-only) | Task 4 (aria-label) | Covered |
