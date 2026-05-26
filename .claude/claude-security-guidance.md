# Security guidance for CRM Primkron

Multi-tenant Romanian dealership CRM on Supabase. Below are the project-specific
invariants the security plugin should flag if violated. Treat them as adds on
top of the built-in checklist (injection, XSS, IDOR, SSRF, weak crypto, etc).

## Multi-tenant isolation (highest priority)

- **Every public table that contains tenant data MUST have RLS enabled with a
  dealership-scoped predicate.** Add-table migrations that omit RLS are bugs.
- **SECURITY DEFINER RPCs MUST validate caller's `dealership_id` before any
  read or write.** Pattern: `auth.uid()` → look up `profiles.dealership_id` →
  compare to the row's `dealership_id`. Skipping this leaks cross-tenant data
  (INV-54). The only exception is functions explicitly callable by
  `saas_admin` role.
- **`profiles.dealership_id` is immutable from authenticated sessions** — a
  BEFORE UPDATE trigger blocks direct self-mutation. Code that legitimately
  needs to set `dealership_id` must use a SECURITY DEFINER RPC like
  `create_owner_dealership`. The trigger MUST be SECURITY INVOKER, not DEFINER
  (INV-61).
- **Direct UPDATE of status columns bypasses state-machine RPCs.** Route any
  status changes (sales, contracts, service jobs) through their `change_*_status`
  RPCs, never `.update({status:'X'})` from the client (INV-55).

## Plan tier gating (active since 2026-05-26)

- **9 modules are plan-gated:** `module.test_drive`, `.documents`, `.tasks`,
  `.messages`, `.sales`, `.service`, `.invoices`, `.automations`, `.integrations`.
- **RLS predicates on gated tables must call** `dealership_has_feature(<dealership_id>, '<module_key>')`. New tables in those modules need this predicate.
- **SECURITY DEFINER RPCs in gated modules must guard at the top** with
  `IF NOT (SELECT dealership_has_feature(d_id, 'module.X')) THEN RAISE
  EXCEPTION 'feature_not_in_plan' USING ERRCODE='42501', HINT='module.X';`.
  The caller's `dealership_id` is the gate target, NOT the row's
  (cross-tenant leak via gating responses otherwise).
- **`saas_admin` role bypasses gating** — RPCs should check `is_saas_admin(auth.uid())`
  first and skip the gate.

## Secrets and credentials

- **NEVER commit secrets to git.** All credentials live in `.env.local`
  (gitignored). Documenting an env var name in markdown is fine; pasting its
  value is not.
- **Never use `SUPABASE_SERVICE_ROLE_KEY` in client code** (`src/`). It's
  Node/Deno-only — edge functions, scripts, and CI. Importing it client-side
  exposes admin keys to every browser.
- **Stripe secret keys** must only be referenced from `api/` (Vercel functions)
  or `supabase/functions/` (edge functions). Never from `src/`.

## Supabase Storage

- **Storage bucket uploads must match `allowed_mime_types`.** If `cars/` bucket
  allows `image/jpeg,image/png,image/webp` but code uploads PDF, the call
  silently 400s — flag.
- **Private buckets need signed URLs** for display. Don't construct
  `<img src="${publicUrl}">` on a private bucket — fetch a signed URL first.
- **Storage DELETE in SQL is blocked** by the `protect_objects_delete` trigger
  (since 2026-05-12). Move cleanup client-side via Storage API
  (`list()` + `remove()`). Plain DELETE on `storage.objects` in migrations
  will fail at runtime with `42501`.

## Frontend safety (XSS surface)

- **Raw HTML injection in React** (the unsafe-HTML prop, direct HTML assignment,
  legacy document write API) requires `DOMPurify.sanitize()` on the source
  string. Any raw render without sanitization is XSS.
- **Tiptap-rendered contract bodies (`contracts.body_html`)** are sanitized
  server-side before saving — but if a flow ever reads body HTML from an
  untrusted source and renders it without re-sanitizing, flag.
- **`href={someUrl}` without validation** can become `javascript:` URLs.
  Validate scheme is `http(s)` or `mailto`.

## Vercel / Deno edge functions

- **NEVER import from `src/` in `api/`** — Vercel doesn't bundle src/ in
  serverless functions. Re-import the helper or move it to `api/_lib/`.
- **Use `_`-prefixed dirs (`api/_lib/`, `api/_pdf/`)** to keep helpers outside
  the Vercel function count (Hobby plan cap = 12 functions).
- **CORS in edge functions**: only allow our own origins (`primkron.ro`,
  `app.primkron.ro`, `localhost:8080`). Wildcard `*` only on truly public endpoints.

## Logging

- **Never log full JWT tokens, password fields, or `encrypted_password`.**
  Truncate to first 8 chars or just emit a hash.
- **`customer.email`, `customer.phone`, `customer.cnp` are PII.** Don't log at
  INFO level. ERROR-with-sanitization is OK for debugging.

## Cryptography

- **Token comparison: use `crypto.timingSafeEqual` not `===`**, especially in
  webhook signature validation (Resend, Stripe, Documenso).
- **`gen_salt('bf')` for password hashing** in any custom auth flow. Default
  Supabase Auth handles this — only flag if we're bypassing it.

## Tests and CI

- **Hardcoded credentials in test files** (like the deleted
  `tests/e2e-recorded.spec.ts` with `Aragaz123`) leak into git history forever.
  Test creds must come from `process.env.TEST_*`, with `test.skip()` when missing.
