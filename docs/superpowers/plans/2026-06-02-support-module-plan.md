# Support / Ajutor Module — Implementation Plan

Spec: `docs/superpowers/specs/2026-06-02-support-module-design.md`. Vertical slices —
each is **implement → typecheck + biome + vitest → (browser verify where UI) → commit**.
Migrations apply live via Supabase MCP. Commits use `git -c user.email=stanoiloren20@gmail.com`.

## Slice 1 — Backend foundation (migration, no local file)
1. `support_tickets` table (cols, CHECKs, indexes per spec).
2. Enable RLS + policies: `support_select_own_or_admin` (SELECT), `support_update_admin` (UPDATE). No INSERT policy (RPC-only). No DELETE.
3. BEFORE UPDATE trigger `support_tickets_touch` (updated_at + resolved_at).
4. Private bucket `support-attachments` + 3 storage.objects policies (select own/admin, insert own, delete uploader).
5. RPC `submit_support_ticket(subject,category,message,attachments)` — identity stamp, validation, 30-min cooldown (custom message), INSERT, RETURN id. VOLATILE + REVOKE public/anon + GRANT authenticated.
6. RPC `admin_set_support_status(ticket_id,status)` — saas_admin gate, validate, UPDATE.
**Verify:** SQL — call validation paths via direct SQL (insert as a fake dealer via set local role? simpler: unit-check the cooldown predicate + CHECK constraints by INSERTing test rows then rolling back / deleting). Confirm RLS with `EXPLAIN`/policy listing. get_advisors(security) clean.
**Commit:** "feat(support): support_tickets table + RLS + bucket + submit/status RPCs (live migration)".

## Slice 2 — Dealer "Ajutor" section
1. `SettingsSidebar.NAV_ITEMS` += Ajutor (HelpCircle, last). Register `/setari/ajutor` route (match existing `/setari/*` registration — locate SettingsLayout/settings routes).
2. `hooks/useSupportTickets.ts`: `myTickets` query + `submit` mutation (upload pending images to `support-attachments/{dealership_id}/{uuid}.ext`, then `rpc('submit_support_ticket')`). Signed-url helper for thumbnails.
3. `components/support/SupportAttachmentDropzone.tsx`: drag-drop + document paste + click-to-upload (mirror TaskAttachments), image-only, ≤5MB, ≤8 files; emits `{path,name,size,mime}[]`.
4. `pages/settings/sections/AjutorSection.tsx`: form (subiect/categorie/mesaj + dropzone) + cooldown countdown (from newest own ticket) + success toast + exact-error toast + "Cererile mele" list (subiect/categorie/status badge/dată).
**Verify:** typecheck + biome + vitest; browser — submit a ticket w/ pasted image → success + appears in "Cererile mele"; resubmit → cooldown message; 0 console errors.
**Commit:** "feat(support): dealer Ajutor form (dropzone + cooldown + my-tickets)".

## Slice 3 — Admin Suport (table + detail)
1. `queryKeys`: adminSupportTickets, adminSupportTicket(id), adminSupportStats.
2. `hooks/useAdminSupport.ts`: `useAdminSupportTickets(filters)` (list w/ dealership join, status/category filters, pagination) + `useAdminSupportTicket(id)` (detail) + `useSetSupportStatus` mutation (rpc + logAdminAudit + invalidate).
3. `AdminSidebar`: Suport item. `AdminRoutes`: lazy routes `/administrare/suport` + `/:id`.
4. `pages/admin/AdminSupportTickets.tsx`: header + filters + table (mirror DealerTable) + pagination + empty/error states (AdminStateBlock).
5. `pages/admin/AdminSupportTicketDetail.tsx`: DetailPageLayout/Header — message, attachments (signed-url thumbnails), submitter + dealership link, status Select (→ useSetSupportStatus).
**Verify:** typecheck + biome + vitest; browser — admin sees the Slice-2 ticket, opens detail, image renders, changes status → persists + audited; 0 console errors.
**Commit:** "feat(support): admin Suport table + detail + status triage".

## Slice 4 — Notifications + dashboard wiring
1. Edge fn `notify-support-ticket` (mirror notify-template-upload; Resend → ADMIN_EMAIL; verify_jwt:false; WEBHOOK_SECRET). config.toml pin.
2. AFTER INSERT trigger on `support_tickets` → http_request to the fn (live migration; x-webhook-secret from the existing WEBHOOK_SECRET).
3. `admin_dashboard_stats`: add `supportNewTickets` to alertCounts (count status='new'). Update `AdminStats.alertCounts` type + KPI strip "Atenție" sum + AdminAlertsColumn (replace dashed placeholder with live card → /administrare/suport).
**Verify:** curl the edge fn health/path; insert a test ticket → confirm email attempt in get_logs; browser — AdminAlertsColumn shows the count + "Atenție" includes it; 0 console errors. typecheck + biome + vitest.
**Commit:** "feat(support): new-ticket email (Resend) + in-app alert count".

## Slice 5 — Final review + verify + push
1. Adversarial review workflow over the whole support diff (RLS/multi-tenant leak, cooldown bypass, storage path injection, exact-error honesty, admin gating, regressions). Fix confirmed findings.
2. Full vitest + typecheck + biome; Playwright e2e happy-path (dealer submit → admin triage) if time permits.
3. Push all slice commits to main (Vercel deploy). Update memory + flip nothing else.

## Risk notes
- Route registration for `/setari/ajutor` — must find the actual settings route table (SettingsLayout vs a routes file); the sidebar item alone won't render a page.
- `created_by` FK on a deleted user: use ON DELETE SET NULL + rely on the email/name snapshot so admin history survives.
- Cooldown must be server-side (RPC); client countdown is UX-only.
- Attachments uploaded before the ticket exists → orphan risk if submit fails after upload. Acceptable v1 (5MB images, dealer-scoped); a later cleanup cron can sweep unreferenced paths. Log it, don't silently ignore.
- WEBHOOK_SECRET + RESEND_API_KEY + ADMIN_EMAIL must already be set on the project (they are, used by notify-template-upload) — reuse, don't rotate.
