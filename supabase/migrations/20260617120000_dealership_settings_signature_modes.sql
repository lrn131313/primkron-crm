-- Dealer signature feature (#5), Phase 0 — reusable signature config on
-- dealership_settings. The existing `signature_url` (uploaded image, mode 1)
-- was dead code (fetched as signature_base64 but never rendered in any
-- template); this Phase wires it up AND adds the typed + drawn modes plus a
-- default-mode selector. The dealer configures all 3 modes in Settings; the
-- document editor only PLACES the configured signature (its content is edited
-- ONLY in Settings). See
-- docs/superpowers/specs/2026-06-16-dealer-signature-capture-design.md.
--
--   signature_url         (existing) — uploaded image (mode „image")
--   signature_typed_text  — the typed signature text (mode „typed")
--   signature_typed_font  — font slug for the typed signature (e.g.
--                           „dancing-script" / „caveat"); plain text,
--                           app-validated against the bundled fonts (no CHECK
--                           so adding a font later needs no migration)
--   signature_drawn_url   — PNG of the hand-drawn signature, private
--                           `dealership_signatures` bucket (mode „drawn")
--   signature_default_mode — which mode the quick-insert uses; NULL = not
--                            configured yet (guarded by CHECK below)
ALTER TABLE public.dealership_settings
  ADD COLUMN IF NOT EXISTS signature_typed_text   text,
  ADD COLUMN IF NOT EXISTS signature_typed_font   text,
  ADD COLUMN IF NOT EXISTS signature_drawn_url    text,
  ADD COLUMN IF NOT EXISTS signature_default_mode text;

ALTER TABLE public.dealership_settings
  DROP CONSTRAINT IF EXISTS dealership_settings_signature_default_mode_check;
ALTER TABLE public.dealership_settings
  ADD CONSTRAINT dealership_settings_signature_default_mode_check
  CHECK (signature_default_mode IS NULL OR signature_default_mode IN ('image', 'typed', 'drawn'));
