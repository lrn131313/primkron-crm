# Settings/Profile/Account Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merge fragmented `/settings`, `/profil`, and `/cont` into a unified `/settings` page with vertical sidebar navigation, role-based visibility, and professional UX inspired by Claude, Perplexity, Monday.com, Capsule CRM, and Freshsales.

**Architecture:** Single `/settings` route with a `SettingsLayout` component containing a left sidebar + right content area. Sidebar groups: PERSONAL (all users), COMPANIE (owner only), ABONAMENT (owner only). Each section is a sub-route (`/settings/profil`, `/settings/securitate`, etc.). Separate `/planuri` page for pricing cards. Reuse existing components (TeamTab, CompanyInfoTab, BrandingTab, etc.) — don't rebuild what works.

**Tech Stack:** React 18 + React Router 6 + Supabase + shadcn/ui + Tailwind CSS + Tanstack Query + Sonner toasts

**Quad-reviewed consensus (Gemini + DeepSeek + Codex + Perplexity):**
- Vertical sidebar > horizontal tabs (4/4 agree)
- Notifications grouped by category with dropdowns (4/4)
- Plans = separate page (4/4)
- Active sessions with real data (4/4)
- Usage progress bars for seats (4/4)

---

## File Structure

### New files to create:
```
src/pages/settings/SettingsLayout.tsx        — Layout with sidebar + <Outlet />
src/pages/settings/sections/ProfileSection.tsx    — Date personale + avatar + semnătură
src/pages/settings/sections/PreferencesSection.tsx — Temă + limbă
src/pages/settings/sections/NotificationsSection.tsx — Categorized notifications
src/pages/settings/sections/SecuritySection.tsx   — Parolă + 2FA + sesiuni active
src/pages/settings/sections/CompanySection.tsx    — Reuses CompanyInfoTab + BrandingTab
src/pages/settings/sections/TeamSection.tsx       — Seats bar + reuses TeamTab
src/pages/settings/sections/BranchesSection.tsx   — Reuses BranchesTab
src/pages/settings/sections/SeriesSection.tsx     — Reuses DocumentSeriesTab
src/pages/settings/sections/AutomationsSection.tsx — Reuses AutomationRulesTab
src/pages/settings/sections/EfacturaSection.tsx   — Reuses EfacturaSettingsTab
src/pages/settings/sections/PlanSection.tsx       — Plan curent + usage bars + trial
src/pages/settings/sections/BillingSection.tsx    — Facturi + plată (Stripe placeholder)
src/pages/settings/sections/ReferralSection.tsx   — Referral program
src/pages/settings/sections/SecurityOrgSection.tsx — Org-level security (2FA enforce, audit, GDPR)
src/pages/settings/SettingsSidebar.tsx       — Sidebar navigation component
src/pages/pricing/PricingPage.tsx            — Plan cards (separate full page)
```

### Files to modify:
```
src/App.tsx                                  — Replace 3 routes with nested /settings/*
src/components/layout/AppSidebar.tsx         — Simplify Cont section → single "Setări" link
src/components/layout/Header.tsx             — Update /settings?tab=profile → /settings/profil
src/components/settings/EfacturaSettingsTab.tsx — Update replaceState /settings#efactura → /settings/efactura
src/components/dashboard/StatsCards.tsx       — Update /settings → /settings/automatizari (Ultima Automatizare link)
src/lib/queryKeys.ts                         — (no changes needed)
```

### Files to delete:
```
src/pages/account/ProfilePage.tsx            — Merged into sections/
src/pages/account/AccountPage.tsx            — Merged into sections/
src/pages/settings/SettingsIndex.tsx         — Replaced by SettingsLayout
src/components/settings/ProfileTab.tsx       — Already deprecated, delete
```

### Files to keep unchanged (reused as-is):
```
src/components/settings/CompanyInfoTab.tsx
src/components/settings/CompanyInfoEditDialog.tsx
src/components/settings/BrandingTab.tsx
src/components/settings/TeamTab.tsx
src/components/settings/AddAgentDialog.tsx
src/components/settings/EditAgentDialog.tsx
src/components/settings/TeamMemberDetailsSheet.tsx
src/components/settings/DocumentSeriesTab.tsx
src/components/settings/BranchesTab.tsx
src/components/settings/AutomationRulesTab.tsx
src/components/settings/EfacturaSettingsTab.tsx
src/components/settings/ProfileEditDialog.tsx
src/components/settings/shared-utils.tsx
src/hooks/useProfile.ts
src/hooks/useDealershipSettings.ts
src/hooks/useAuth.ts
```

---

## Task 1: SettingsLayout + SettingsSidebar + Routing

**Files:**
- Create: `src/pages/settings/SettingsLayout.tsx`
- Create: `src/pages/settings/SettingsSidebar.tsx`
- Modify: `src/App.tsx`
- Modify: `src/components/layout/AppSidebar.tsx`

**Description:** Create the shell layout with vertical sidebar (left) and content area (right via `<Outlet />`). Sidebar shows grouped nav items filtered by role. Update App.tsx routing to use nested routes under `/settings/*`. Simplify AppSidebar to have a single "Setări" link replacing the current Profil/Cont/Setări separation.

- [ ] **Step 1: Create SettingsSidebar.tsx**

Sidebar component with 3 groups:
- PERSONAL (all users): Profil, Preferințe, Notificări, Securitate
- COMPANIE (owner only): Firmă, Echipă, Puncte de lucru, Serii documente, Automatizări, e-Factura, Securitate Org.
- ABONAMENT (owner only): Plan & Utilizare, Facturare, Recomandă

Pattern: vertical nav links with icons, active state via `useLocation()`, groups with labels. On mobile: Select dropdown at top (consistent with existing SettingsIndex/ProfilePage mobile pattern). Group headers rendered conditionally based on `role` from `useAuth()`.

Each nav item: `{ label: string, path: string, icon: LucideIcon, ownerOnly?: boolean }`

- [ ] **Step 2: Create SettingsLayout.tsx**

Layout component:
- Desktop: `<div className="flex gap-6">` → `<SettingsSidebar />` (w-64 fixed) + `<div className="flex-1"><Outlet /></div>`
- Mobile: Sidebar hidden, show Select dropdown at top (same pattern as old SettingsIndex mobile)
- Page header: "Setări" + subtitle
- Default redirect: `/settings` → `/settings/profil`

- [ ] **Step 3: Update App.tsx routing**

Remove:
```tsx
<Route path="/profil" element={<ProfilePage />} />
<Route path="/cont" element={<AccountPage />} />
<Route path="/settings" element={<SettingsIndex />} />
```

Add (IMPORTANT: inside `allowedRoles={['owner', 'agent', 'saas_admin']}` block so saas_admin keeps access):
```tsx
const SettingsLayout = lazy(() => import('./pages/settings/SettingsLayout'));
const ProfileSection = lazy(() => import('./pages/settings/sections/ProfileSection'));
// ... all sections lazy loaded

<Route path="/settings" element={<SettingsLayout />}>
  <Route index element={<Navigate to="/settings/profil" replace />} />
  <Route path="profil" element={<ProfileSection />} />
  <Route path="preferinte" element={<PreferencesSection />} />
  <Route path="notificari" element={<NotificationsSection />} />
  <Route path="securitate" element={<SecuritySection />} />
  <Route path="firma" element={<CompanySection />} />
  <Route path="echipa" element={<TeamSection />} />
  <Route path="puncte-de-lucru" element={<BranchesSection />} />
  <Route path="serii" element={<SeriesSection />} />
  <Route path="automatizari" element={<AutomationsSection />} />
  <Route path="efactura" element={<EfacturaSection />} />
  <Route path="plan" element={<PlanSection />} />
  <Route path="facturare" element={<BillingSection />} />
  <Route path="recomanda" element={<ReferralSection />} />
  <Route path="securitate-org" element={<SecurityOrgSection />} />
</Route>
<Route path="/planuri" element={<PricingPage />} />

{/* Backward-compatible redirects for old URLs */}
<Route path="/profil" element={<Navigate to="/settings/profil" replace />} />
<Route path="/cont" element={<Navigate to="/settings/plan" replace />} />
```

Owner-only protection: handled in SettingsLayout (redirect non-owner from owner-only routes).
saas_admin access: preserved by placing routes in the `['owner', 'agent', 'saas_admin']` block.

- [ ] **Step 4: Simplify AppSidebar.tsx**

Remove the "CONT" group entirely. Replace with a single "Setări" item in the ADMIN group (already exists). Remove "Profilul Meu" and "Contul Companiei" separate items. Keep theme toggle in sidebar.

- [ ] **Step 5: Verify routing works**

Run: `npx tsc --noEmit`
Create minimal placeholder components for each section (just `<div>Section name</div>`) to verify routing.

- [ ] **Step 6: Commit**

```bash
git add src/pages/settings/ src/App.tsx src/components/layout/AppSidebar.tsx
git commit -m "feat: settings layout with sidebar navigation and nested routes"
```

---

## Task 2: ProfileSection (Date personale)

**Files:**
- Create: `src/pages/settings/sections/ProfileSection.tsx`

**Description:** Extract profile functionality from old ProfilePage.tsx. Avatar upload/delete, personal info display with edit dialog, account info (role, member since, last login), document signature card.

- [ ] **Step 1: Create ProfileSection.tsx**

Move the `DatePersonaleTab` content from ProfilePage.tsx into this file. Keep:
- Avatar section (upload/delete with hover overlay)
- Personal info rows (name, email, phone, position) with Edit button → ProfileEditDialog
- Account info card (rol badge, membru din, ultima logare)
- Document signature card (name, position, phone + note about documents)
- Delete avatar AlertDialog

Remove tabs wrapper — this is now a standalone section, not a tab.

- [ ] **Step 2: Verify it renders at /settings/profil**

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: profile section with avatar, personal info, document signature"
```

---

## Task 3: PreferencesSection (Temă + Limbă)

**Files:**
- Create: `src/pages/settings/sections/PreferencesSection.tsx`

**Description:** Theme toggle (dark/light) and language selector. Extracted from old ProfilePage PreferinteTab.

- [ ] **Step 1: Create PreferencesSection.tsx**

Two cards:
- Temă: Switch for dark mode (useTheme from next-themes)
- Limbă: Select dropdown (Română / English) with mutation to update profiles.language

- [ ] **Step 2: Commit**

```bash
git commit -m "feat: preferences section with theme and language"
```

---

## Task 4: NotificationsSection (Categorized)

**Files:**
- Create: `src/pages/settings/sections/NotificationsSection.tsx`

**Description:** Redesigned notifications with CATEGORY GROUPING instead of flat matrix. Uses dropdown selectors per item (inspired by ChatGPT/Monday.com analysis). Groups: Vânzări, Taskuri, Comunicare, Sistem (locked), Marketing (GDPR).

- [ ] **Step 1: Create NotificationsSection.tsx**

Structure:
```
Card per category:
├── Vânzări
│   ├── Lead nou asignat     [În aplicație: always on] [Email: dropdown Off/On]
│   ├── Deal câștigat        [În aplicație: always on] [Email: dropdown]
│   ├── Deal pierdut         [În aplicație: always on] [Email: dropdown]
│   ├── Test drive programat [În aplicație: always on] [Email: dropdown]
│   └── Programare reminder  [În aplicație: always on] [Email: dropdown]
├── Taskuri
│   ├── Task scadent         [...] [...]
│   ├── Task depășit         [...] [...]
│   └── Task asignat         [...] [...]
├── Comunicare
│   ├── Mențiune chat        [...] [...]
│   ├── Mesaj privat         [...] [...]
│   └── Anunț echipă         [...] [...]
├── Sistem 🔒 (nu se poate dezactiva)
│   ├── Actualizări produs   [On] [On] — lock icon + tooltip
│   ├── Alertă mentenanță    [On] [On]
│   └── Notificare facturare [On] [On]
├── Marketing (GDPR)
│   ├── Newsletter & tips    [Email: On/Off checkbox]
│   └── Oferte speciale      [Email: On/Off checkbox]
├── Frecvență
│   └── Mod de trimitere  [Select: Instant / Digest zilnic]
└── Ore liniștite
    ├── Activează [Switch]
    ├── De la [time input]
    └── Până la [time input]
```

Each category = Card with CardHeader (category name) + CardContent (items list).
System items: rendered with `disabled` switches + lock icon + tooltip "Obligatoriu pentru funcționarea platformei".
Marketing items: simple checkboxes (GDPR compliant, can fully disable).
Save button at bottom (dirty state tracked).

- [ ] **Step 2: Commit**

```bash
git commit -m "feat: categorized notifications with system/marketing separation"
```

---

## Task 5: SecuritySection (Parolă + Sesiuni)

**Files:**
- Create: `src/pages/settings/sections/SecuritySection.tsx`

**Description:** Password reset, 2FA status badge, active sessions placeholder, login history placeholder.

- [ ] **Step 1: Create SecuritySection.tsx**

Cards:
1. **Schimbă Parola**: Button that calls useResetPassword() — sends reset email
2. **Autentificare în doi pași (2FA)**: Badge "Inactiv" (placeholder, future feature)
3. **Sesiuni active**: Placeholder table (Device, Location, IP, Last usage) — "Funcționalitate disponibilă în curând"
4. **Istoric autentificări**: Placeholder — "Funcționalitate disponibilă în curând"
5. **Deconectare de pe toate dispozitivele**: Button (placeholder, disabled)

- [ ] **Step 2: Commit**

```bash
git commit -m "feat: security section with password reset and session placeholders"
```

---

## Task 6: CompanySection (Firmă wrapper)

**Files:**
- Create: `src/pages/settings/sections/CompanySection.tsx`

**Description:** Wrapper that renders existing CompanyInfoTab + BrandingTab stacked vertically.

- [ ] **Step 1: Create CompanySection.tsx**

```tsx
export default function CompanySection() {
  return (
    <div className="space-y-6">
      <CompanyInfoTab />
      <BrandingTab />
    </div>
  );
}
```

- [ ] **Step 2: Commit**

---

## Task 7: TeamSection (Seats + TeamTab)

**Files:**
- Create: `src/pages/settings/sections/TeamSection.tsx`

**Description:** Seats usage progress bar at top (from old AccountPage EchipaTab) + existing TeamTab below.

- [ ] **Step 1: Create TeamSection.tsx**

Top card: "Locuri: X folosite / Y total" with Progress bar (reuse from AccountPage).
Below: `<TeamTab />`

- [ ] **Step 2: Commit**

---

## Task 8: Simple wrapper sections (Branches, Series, Automations, e-Factura)

**Files:**
- Create: `src/pages/settings/sections/BranchesSection.tsx`
- Create: `src/pages/settings/sections/SeriesSection.tsx`
- Create: `src/pages/settings/sections/AutomationsSection.tsx`
- Create: `src/pages/settings/sections/EfacturaSection.tsx`

**Description:** Each is a simple wrapper that renders the existing component.

- [ ] **Step 1: Create all 4 wrapper sections**

Each file is ~10 lines — imports the existing Tab component and renders it with a default export.

- [ ] **Step 2: Commit**

```bash
git commit -m "feat: wrapper sections for branches, series, automations, e-factura"
```

---

## Task 8b: SecurityOrgSection (owner only)

**Files:**
- Create: `src/pages/settings/sections/SecurityOrgSection.tsx`

**Description:** Organization-level security settings — enforce 2FA for all, audit log reference, GDPR data export/delete. Extracted from old AccountPage's SecuritateOrgTab. Owner only.

- [ ] **Step 1: Create SecurityOrgSection.tsx**

Cards (from AccountPage SecuritateOrgTab):
1. **Politici Securitate**: Toggle "Obligă 2FA pentru toți utilizatorii" (disabled placeholder), Toggle "Parolă minimă 12 caractere" (disabled placeholder)
2. **Jurnal Audit**: Text + link to admin audit log (for saas_admin)
3. **GDPR & Date**: "Exportă Toate Datele" button (disabled), "Șterge Contul" button (destructive, disabled), warning text + contact support email

- [ ] **Step 2: Commit**

```bash
git commit -m "feat: org security section with 2FA, audit, GDPR placeholders"
```

---

## Task 9: PlanSection (Plan curent + Usage)

**Files:**
- Create: `src/pages/settings/sections/PlanSection.tsx`

**Description:** Shows current plan info, trial countdown, seats usage with progress bars, storage usage, and upgrade CTA. Placeholder data (Phase 2 = Stripe).

- [ ] **Step 1: Create PlanSection.tsx**

Cards:
1. **Plan Curent**: Plan name + badge (Trial/Start/Pro/Business), status badge, expiry date, "Schimbă Plan" button → navigates to `/planuri`
2. **Utilizare**: Progress bars grid:
   - Locuri: X / Y (from useTeamMembers)
   - Mașini: count / limit (∞ for now)
   - Storage: placeholder
3. **Trial countdown**: If in trial, show prominent banner "X zile rămase din perioada de trial" with countdown + "Alege un plan" CTA
4. **Upgrade inline banner**: If approaching seat limit (>80%), show upsell card
5. **Anulează Abonament**: Destructive outline button (disabled placeholder) at bottom

- [ ] **Step 2: Commit**

```bash
git commit -m "feat: plan section with usage progress bars and trial countdown"
```

---

## Task 10: BillingSection (Facturare placeholder)

**Files:**
- Create: `src/pages/settings/sections/BillingSection.tsx`

**Description:** Placeholder for invoices, payment method, billing details. Connected to Stripe in Phase 2.

- [ ] **Step 1: Create BillingSection.tsx**

Cards:
1. **Metodă de plată**: "Nicio metodă de plată adăugată" + disabled "Adaugă card" button
2. **Istoric facturi**: Empty state "Nu există facturi încă"
3. **Date facturare**: Company billing info (CUI, address — from dealership data)
4. Note: "Integrarea cu plăți va fi disponibilă în curând"

- [ ] **Step 2: Commit**

---

## Task 11: ReferralSection

**Files:**
- Create: `src/pages/settings/sections/ReferralSection.tsx`

**Description:** Referral program placeholder with unique link concept.

- [ ] **Step 1: Create ReferralSection.tsx**

Cards:
1. **Recomandă Primkron**: Description of referral program + placeholder referral link
2. **Cum funcționează**: 3-step explainer (Recomandă → Clientul se înregistrează → Ambii primiți beneficii)
3. **Recompense**: "1 lună gratuită pentru tine și prietenul tău" (placeholder)
4. **Istoric recomandări**: Empty table placeholder

- [ ] **Step 2: Commit**

```bash
git commit -m "feat: referral section with program description placeholder"
```

---

## Task 12: PricingPage (pagină separată /planuri)

**Files:**
- Create: `src/pages/pricing/PricingPage.tsx`
- Modify: `src/App.tsx` (add route, already in Task 1)

**Description:** Dedicated pricing page with 3 plan cards, monthly/yearly toggle, feature comparison, setup fee display. Accessible from Plan section or trial banner.

- [ ] **Step 1: Create PricingPage.tsx**

Layout:
- Header: "Planuri și prețuri" + subtitle
- Toggle: Lunar / Anual (economisești 2 luni)
- 3 cards side-by-side (responsive: stack on mobile):
  - **Start**: €79/lună, 3 utilizatori incluși, €29/user extra, features list
  - **Pro**: €199/lună (RECOMANDAT badge), 8 utilizatori, €25/user extra, features list
  - **Business**: De la €399/lună, 20 utilizatori, €20/user extra, "Contactează-ne"
- Setup fee section below: 3 tiers (Start Rapid €500, Implementare Pro €1250, Parteneriat Strategic €2000+)
- Current plan marked with "Planul tău actual" disabled button
- Bottom: "Contactează-ne pentru întrebări: sales@primkron.ro"

- [ ] **Step 2: Commit**

```bash
git commit -m "feat: pricing page with 3 plans and setup fees"
```

---

## Task 13: Cleanup old files + TypeScript check

**Files:**
- Delete: `src/pages/account/ProfilePage.tsx`
- Delete: `src/pages/account/AccountPage.tsx`
- Delete: `src/pages/settings/SettingsIndex.tsx` (replaced by SettingsLayout)
- Delete: `src/components/settings/ProfileTab.tsx` (deprecated)

- [ ] **Step 1: Delete old files**

- [ ] **Step 2: Remove old lazy imports from App.tsx**

Remove `ProfilePage`, `AccountPage`, `SettingsIndex` imports.

- [ ] **Step 2b: Fix hardcoded routes in other files**

- `src/components/layout/Header.tsx`: Change `/settings?tab=profile` → `/settings/profil`
- `src/components/settings/EfacturaSettingsTab.tsx`: Change `replaceState(null, '', '/settings#efactura')` → `replaceState(null, '', '/settings/efactura')` (2 occurrences)
- `src/components/dashboard/StatsCards.tsx`: Change `/settings` → `/settings/automatizari` for "Ultima Automatizare" link

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: Run Biome format**

Run: `npx @biomejs/biome format --write src/pages/settings/ src/pages/pricing/`

- [ ] **Step 5: Commit**

```bash
git commit -m "chore: remove old ProfilePage, AccountPage, SettingsIndex"
```

---

## Task 14: Visual verification + responsive check

- [ ] **Step 1: Verify all routes work**

Navigate to each `/settings/*` route and verify content renders:
- /settings/profil
- /settings/preferinte
- /settings/notificari
- /settings/securitate
- /settings/firma (owner only)
- /settings/echipa (owner only)
- /settings/puncte-de-lucru (owner only)
- /settings/serii (owner only)
- /settings/automatizari (owner only)
- /settings/efactura (owner only)
- /settings/plan (owner only)
- /settings/facturare (owner only)
- /settings/recomanda (owner only)
- /planuri (separate page)

- [ ] **Step 2: Verify agent sees only PERSONAL sections**

- [ ] **Step 3: Verify mobile responsive** (sidebar → sheet/select)

- [ ] **Step 4: Take screenshots for review**

---

## Task 15: Quad review

- [ ] **Step 1: Run all 4 reviewers in parallel**

```bash
bash ~/.claude/scripts/gemini-review.sh "src/pages/settings/"
bash ~/.claude/scripts/deepseek-review.sh "src/pages/settings/"
bash ~/.claude/scripts/codex-review.sh "src/pages/settings/"
```
Plus Perplexity via MCP.

- [ ] **Step 2: Fix any CRITICAL/HIGH issues**

- [ ] **Step 3: Final commit**

```bash
git commit -m "feat: unified settings page with sidebar navigation

Merged /profil, /cont, /settings into single /settings with:
- Vertical sidebar with 3 groups (Personal/Companie/Abonament)
- Role-based visibility (agent sees Personal only)
- Categorized notifications with system/marketing separation
- Plan & usage with progress bars
- Pricing page at /planuri
- Referral program placeholder
- Responsive design (Sheet on mobile)

Reviewed by: Gemini + DeepSeek + Codex + Perplexity"
```

---

## Parallel execution strategy

Tasks can be parallelized as follows:

- **Agent 1:** Task 1 (Layout + Routing — foundation, must be first)
- **Agent 2:** Tasks 2-5 (Personal sections — ProfileSection, PreferencesSection, NotificationsSection, SecuritySection)
- **Agent 3:** Tasks 6-8, 8b (Company sections — CompanySection, TeamSection, wrapper sections, SecurityOrgSection)
- **Agent 4:** Tasks 9-12 (Abonament sections — PlanSection, BillingSection, ReferralSection, PricingPage)
- **Sequential:** Tasks 13-15 (cleanup, verification, review)

---

## Key design decisions

1. **Sidebar vertical** — not tabs, not modal (consens 4/4 revieweri)
2. **One unified route** `/settings/*` — replaces 3 fragmented pages
3. **Role-based sidebar filtering** — agent sees 4 items, owner sees 13+
4. **Notifications by category** — Vânzări, Taskuri, Comunicare, Sistem (🔒), Marketing (GDPR)
5. **System notifications locked** — cannot disable (product updates, billing, maintenance)
6. **Pricing = separate page** `/planuri` — different mental model than settings
7. **Existing components reused** — TeamTab, CompanyInfoTab, BrandingTab etc. unchanged
8. **Mobile: Sheet or Select** — sidebar hidden, replaced by drawer or dropdown
9. **Referral program** — owner-visible section with placeholder
10. **Stripe Phase 2** — billing/invoices are placeholder cards for now
