# Support / Ajutor Module — Design Spec

**Date:** 2026-06-02 · **Status:** approved (self-approved per user directive) · **Author:** Claude

## Goal
A dealer-facing support form ("Ajutor") and an admin ticket inbox. Dealers submit
subject + category + message + image attachments; admins triage them (table + detail,
status changes). Lights up the reserved **"Mesaje suport noi — PHASE 2"** slot in the
admin dashboard.

## Decisions (locked with the user)
- **Admin scope:** triage + status only (`new` → `in_progress` → `resolved` / `closed`). No in-app reply thread (admin responds via email/phone). Reply-thread is explicitly out of v1.
- **Notifications:** Resend email to `ADMIN_EMAIL` + in-app count on new ticket.
- **Form fields:** Subiect, Categorie (`bug` / `question` / `feature` / `billing` / `other`), Mesaj, image attachments. **No priority field.**
- **Access:** any authenticated dealer user, all plan tiers (no plan gating).
- **Cooldown:** 30 minutes between submissions, **per user**, enforced server-side.
- **Feedback:** success message on submit; the EXACT server error on failure (incl. cooldown remaining).
- **Dealer "Cererile mele":** a read-only list of the dealer's own tickets + status below the form.

## Out of scope (v1)
In-app reply/messaging thread, non-image attachments (PDF), SLA/priority, dealer notifications on status change, full-text search.

## Data model

### Table `public.support_tickets`
| column | type | notes |
|---|---|---|
| id | uuid pk default gen_random_uuid() | |
| dealership_id | uuid NOT NULL → dealerships(id) ON DELETE CASCADE | |
| created_by | uuid NOT NULL → auth.users(id) ON DELETE SET NULL? | keep CASCADE-safe; SET NULL so a deleted user doesn't drop the ticket history. Use `ON DELETE SET NULL` and keep the email/name snapshot. |
| created_by_email | text NOT NULL | snapshot (server-stamped) |
| created_by_name | text | snapshot |
| subject | text NOT NULL | |
| category | text NOT NULL | CHECK in ('bug','question','feature','billing','other') |
| message | text NOT NULL | |
| attachments | jsonb NOT NULL default '[]' | array of `{path, name, size, mime}` |
| status | text NOT NULL default 'new' | CHECK in ('new','in_progress','resolved','closed') |
| created_at | timestamptz NOT NULL default now() | |
| updated_at | timestamptz NOT NULL default now() | trigger-maintained |
| resolved_at | timestamptz | set by trigger when status→resolved |

Indexes: `(dealership_id)`, `(status)`, `(created_at desc)`, `(created_by, created_at desc)` (cooldown lookup).

### RLS
- `support_select_own_or_admin`: SELECT — `dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid())` OR `is_saas_admin(auth.uid())`.
- INSERT: **no direct INSERT policy** — submission goes through the RPC only (defense-in-depth: identity + cooldown can't be bypassed).
- `support_update_admin`: UPDATE — `is_saas_admin(auth.uid())` (status changes only; column-level not enforced by PG, but the only client UPDATE is status).
- No DELETE policy (tickets are retained; CASCADE handles dealership deletion).

### Storage — private bucket `support-attachments`
- `public=false`, `file_size_limit=5242880` (5MB), `allowed_mime_types=['image/jpeg','image/png','image/webp','image/gif']`.
- Path convention: `{dealership_id}/{uuid}.{ext}` (no ticket_id — uploads happen before the ticket row exists; the RPC records the returned paths).
- storage.objects RLS (mirror service-photos):
  - SELECT: `bucket_id='support-attachments' AND ((SELECT dealership_id::text FROM profiles WHERE id=auth.uid()) = (storage.foldername(name))[1] OR is_saas_admin(auth.uid()))`.
  - INSERT: `bucket_id='support-attachments' AND (SELECT dealership_id::text FROM profiles WHERE id=auth.uid()) = (storage.foldername(name))[1]`.
  - DELETE: uploader-only (`auth.uid() = owner`) within own dealership folder.

## RPCs (SECURITY DEFINER, search_path=public,pg_temp; REVOKE FROM public+anon; GRANT authenticated)

### `submit_support_ticket(p_subject text, p_category text, p_message text, p_attachments jsonb) → uuid`
- VOLATILE. Resolve `v_uid := auth.uid()`; raise `42501` if null.
- Load `dealership_id, email, full_name` from `profiles` for v_uid; raise if no dealership.
- Validate: subject/message non-empty (trimmed), category in allowed set, attachments is an array with ≤8 items.
- **Cooldown:** if `EXISTS (SELECT 1 FROM support_tickets WHERE created_by=v_uid AND created_at > now() - interval '30 minutes')`, raise a clear message: `'cooldown: mai poți trimite un mesaj în %s minute'` (compute remaining) with a custom ERRCODE so the client shows it verbatim.
- INSERT row (status default 'new'), stamping created_by/email/name server-side. RETURN id.

### `admin_set_support_status(p_ticket_id uuid, p_status text) → void`
- VOLATILE. Gate `is_saas_admin(auth.uid())` else 42501. Validate status in allowed set. UPDATE status. (resolved_at handled by trigger.) Client also calls `logAdminAudit({action:'set_support_status', entity_type:'support_ticket', entity_id, details:{status}})`.

### Trigger `support_tickets_touch` (BEFORE UPDATE)
- `NEW.updated_at = now()`; if `NEW.status='resolved' AND OLD.status IS DISTINCT FROM 'resolved'` then `NEW.resolved_at = now()`.

### Notification trigger (AFTER INSERT) → `notify-support-ticket` edge fn
- `supabase_functions.http_request('…/functions/v1/notify-support-ticket','POST', headers w/ x-webhook-secret, '{}', '5000')` (mirror `notify_template_upload_webhook`).

## Edge function `notify-support-ticket` (verify_jwt:false, WEBHOOK_SECRET-gated)
Mirror `notify-template-upload`: validate `x-webhook-secret`, service-role client fetches the newest `new` ticket (or accepts the row id in body), composes RO email (dealer name, category, subject, message excerpt, link `${APP_BASE_URL}/administrare/suport/{id}`), POSTs to Resend (`from=RESEND_FROM`, `to=ADMIN_EMAIL`). config.toml: `[functions.notify-support-ticket] verify_jwt=false`.

## Frontend — Dealer (`/setari/ajutor`)
- `SettingsSidebar.NAV_ITEMS`: append `{ label:'Ajutor', path:'/setari/ajutor', icon: HelpCircle }` (last). Register the route alongside the other `/setari/*` routes.
- `AjutorSection.tsx`: form (Subiect input, Categorie select, Mesaj textarea) + `SupportAttachmentDropzone` (drag-drop + paste + click-upload, mirrors TaskAttachments; uploads to `support-attachments` under the dealer's folder, holds `{path,name,size,mime}` in form state). Submit → upload pending files (if not already) → `supabase.rpc('submit_support_ticket', …)`. Success → toast + reset + refetch my-tickets. Error → `toast.error(error.message)` (exact). Cooldown: derive remaining from the newest own ticket; disable submit + countdown.
- `useSupportTickets` hook: `submit` mutation + `myTickets` query (`from('support_tickets').select(...).order('created_at',desc)` — RLS scopes to own dealership). `useDealerSupportSignedUrl` for thumbnails (reuse the existing signed-url pattern).
- "Cererile mele" list: compact rows (subiect, categorie, status badge, dată).

## Frontend — Admin
- `AdminSidebar`: new `supportItems = [{ title:'Suport', url:'/administrare/suport', icon: MessageSquare }]` in a group (under "Operare" or its own).
- Routes (`AdminRoutes.tsx`): lazy `AdminSupportTickets` (`/administrare/suport`) + `AdminSupportTicketDetail` (`/administrare/suport/:id`).
- `AdminSupportTickets`: KPI-ish header + table (firmă/dealer, subiect, categorie, status, dată, cine) with status+category filters + pagination (mirror DealerTable + AdminDealers list pattern). Row → detail.
- `AdminSupportTicketDetail`: DetailPageLayout/Header; shows message, attachments (image thumbnails via signed URL), submitter (name/email) + which dealership (link), status changer (Select → `admin_set_support_status` + logAdminAudit + invalidate).
- `useAdminSupportTickets` (list, filters) + `useAdminSupportTicket(id)` (detail) hooks; `queryKeys.adminSupportTickets` / `adminSupportTicket(id)` / `adminSupportStats`.
- `AdminAlertsColumn`: replace the dashed "Mesaje suport noi — Phase 2" placeholder with a live card = count of `status='new'` tickets, click → `/administrare/suport`.
- `admin_dashboard_stats`: add `supportNewTickets` to `alertCounts`; `AdminStats.alertCounts` + KPI strip "Atenție" sum + AlertsColumn include it.

## Error handling
- Submit errors surfaced verbatim (`toast.error(error.message)`), never swallowed (INV honesty rule). Cooldown returns a human RO message.
- Storage upload failure → exact error, ticket not created.
- Admin status update failure → toast with message; no optimistic drift.

## Testing
- Vitest: cooldown-remaining computation (pure helper), attachments validation helper, sumNewTickets (if a helper).
- Browser (Playwright/MCP): dealer logs in → /setari/ajutor → submit a ticket with an image → success; admin logs in → /administrare/suport sees it → opens detail → image renders → change status. Zero console errors.
- typecheck + biome + full vitest green at each slice.

## Review corrections (2026-06-02 — 28 confirmed findings, self-approved)
These OVERRIDE anything above where they conflict. Build to these:

**Security/RLS**
- **SELECT RLS is per-USER, not per-dealership:** `created_by = (SELECT auth.uid()) OR is_saas_admin((SELECT auth.uid()))`. "Cererile mele" = the user's OWN tickets (privacy: colleagues don't see each other's messages). Client `myTickets` query also `.eq('created_by', user.id)`. Admin sees all (is_saas_admin leg). (#19,#21)
- **RPC validates attachment paths:** in `submit_support_ticket`, raise unless EVERY `e->>'path'` has `split_part(path,'/',1) = v_dealership_id::text`; also validate each element shape (`path,name,size,mime` present, mime ∈ allowed image set, size ≤ 5MB). Prevents stored path-injection / cross-tenant image disclosure. (#2)
- **`created_by` is NULLABLE:** `uuid REFERENCES auth.users(id) ON DELETE SET NULL` (NOT NULL + SET NULL is contradictory). `created_by_email` stays NOT NULL as the durable snapshot. (#3)
- **Cooldown TOCTOU:** `PERFORM pg_advisory_xact_lock(hashtext('support_ticket:'||v_uid::text))` at the top of the RPC, before the EXISTS check. (#12)
- **Storage SELECT policy** keeps the `OR is_saas_admin(auth.uid())` leg verbatim (NULL-tolerant; don't simplify to service-photos). (#14)

**Notify (correct contract)**
- Trigger mirrors `notify_template_upload_webhook` EXACTLY: `supabase_functions.http_request(url,'POST',headers-with-x-webhook-secret,'{}','5000')`. The `'{}'` is URL **params**; Supabase auto-builds the POST body with the NEW row under `record`. (#1,#13,#20,#27)
- Edge fn reads `body.record?.id ?? body.ticket_id`, 404 if absent, service-role-fetches THAT row + `dealerships(company_name)`. **Delete the "fetch newest new ticket" path** (race). (#1,#13,#20,#27)
- Email admin link uses **`ADMIN_BASE_URL`** (default `https://admin.primkron.ro`), NOT APP_BASE_URL — admin lives on admin.primkron.ro. (#15)

**Admin alert wiring (separate card, do NOT extend AlertCategory)**
- Add `supportNewTickets` to `admin_dashboard_stats` `alertCounts` + `AdminStats.alertCounts` type. (#9)
- Render the support alert as a **dedicated card** in AdminAlertsColumn (new props `supportNewCount` + `onSupportClick`), replacing the dashed placeholder — NOT a new `AlertCategory` (keeps `ALERT_FILTER_MAP`→/administrare/dealeri coherent). `onSupportClick` → `navigate('/administrare/suport')`. (#5,#6,#11,#26)
- Include `supportNewTickets` in the AdminKPIStrip "Atenție" `alertTotal` sum (5th term). (#9)
- Update tests: `AdminKPIStrip.test.tsx` (5-key sum) + `AdminAlertsColumn.test.tsx` (dedicated card). (#11)
- **Drop `adminSupportStats` key** — the count rides in `admin_dashboard_stats.alertCounts`. (#28)

**Frontend correctness**
- `logAdminAudit` is module-private → **export it** from useAdminData.ts; `useSetSupportStatus` awaits it after the RPC. (#7)
- New audit action: add `set_support_status` → `AUDIT_ACTION_LABELS` (AdminAuditLog.tsx) + `EMITTED_ACTIONS` (auditActionLabels.test.ts); entity_type `support_ticket`. (#8)
- Query keys under `['admin',...]`: `adminSupportTickets`, `adminSupportTicket(id)`. `useSetSupportStatus.onSuccess` invalidates both + `adminStats`. (#24)
- Dropzone runs `validateFileMagicBytes` (from `@/lib/fileValidation`) before upload, like TaskAttachments. (#25)
- Submit-mutation error path: best-effort `storage.remove(uploadedPaths)` to avoid orphans + surface exact error. (#16)
- `resolved_at` trigger also CLEARS on leaving resolved: `ELSIF OLD.status='resolved' AND NEW.status<>'resolved' THEN NEW.resolved_at = NULL`. (#18)
- Settings "Ajutor" nav item: **NO `ownerOnly`**; route is a plain `/setari` child in DealerRoutes.tsx (NO FeatureGuard) — honors "any user, all tiers". (#22,#23)
- Dealer "Cererile mele": loading skeleton + empty state + error+retry (RO copy). (#17)

**Slicing**
- Slice 1 verification is schema/CHECK/RLS-listing/`get_advisors` only — `submit_support_ticket`'s runtime path (needs `auth.uid()`) is verified in the Slice-2 browser step. Don't pretend SQL exercises it. (#10)
- Slice 4 explicitly edits AdminAlertsColumn.test.tsx + AdminKPIStrip.test.tsx as deliberate changes. (#11)

## Patterns reused (file refs)
Dropzone+paste: `tasks/TaskAttachments.tsx` + `hooks/useTaskAttachments.ts`. RPC/RLS: `admin_dashboard_rpcs` migration + service-photos RLS. Edge fn + trigger: `notify-template-upload` + `20260510190000_uploads_notify_webhook.sql`. Admin table/detail: `DealerTable.tsx` + `AdminDealerDetail.tsx` + `useAdminDealerDetail.ts`. Alerts slot: `AdminAlertsColumn.tsx`. Bucket+RLS: `20260312100002_create_service_photos.sql`. Audit: `logAdminAudit` in `useAdminData.ts`.
