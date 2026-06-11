/**
 * Seeds the built-in default document templates as GLOBAL rows
 * (`dealership_id IS NULL`) in `dealership_document_templates`.
 *
 * `body_html` is computed server-side with the SAME extension set as the
 * live editor (`buildEditorExtensions`) so contracts created before the
 * first manual edit can still render PDFs.
 *
 * Usage:
 *   source .env.local && npx tsx scripts/seed-default-templates.ts
 *   npx tsx scripts/seed-default-templates.ts --dry-run   # render only, no DB
 *
 * Relative imports only — scripts run under tsx, outside Vite.
 * Plan: docs/superpowers/plans/2026-06-11-default-document-templates.md (Task 12)
 */
import { createClient } from '@supabase/supabase-js';
import { generateHTML } from '@tiptap/html';
import { buildEditorExtensions } from '../src/components/contracts/document-editor/editorExtensions';
import { DEFAULT_TEMPLATES } from '../src/templates/defaults/index';

const dryRun = process.argv.includes('--dry-run');

// Render everything FIRST — a template that cannot serialise must fail
// before any existing global row gets deactivated.
const rendered = DEFAULT_TEMPLATES.map((template) => ({
  documentType: template.documentType,
  body: template.body,
  bodyHtml: generateHTML(template.body, buildEditorExtensions()),
}));

if (dryRun) {
  for (const r of rendered) {
    console.log(`[dry-run] ${r.documentType}: body_html ${r.bodyHtml.length} chars`);
  }
  console.log(`[dry-run] ${rendered.length} template(s) rendered — no DB writes.`);
  process.exit(0);
}

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error(
    'Missing env vars. Need VITE_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY — run `source .env.local` first.'
  );
  process.exit(2);
}

const db = createClient(url, serviceKey);

for (const r of rendered) {
  // Deactivate any previous global row for the type, then insert a fresh
  // active one — old rows stay queryable as history, resolution picks
  // `is_active` (partial unique index allows exactly one active global
  // row per document_type, migration 20260611120000).
  const { error: deactivateError } = await db
    .from('dealership_document_templates')
    .update({ is_active: false })
    .is('dealership_id', null)
    .eq('document_type', r.documentType)
    .eq('is_active', true);
  if (deactivateError) throw deactivateError;

  const { error: insertError } = await db.from('dealership_document_templates').insert({
    dealership_id: null,
    document_type: r.documentType,
    body_json: r.body,
    body_html: r.bodyHtml,
    is_active: true,
  });
  if (insertError) throw insertError;

  console.log(`seeded global template: ${r.documentType}`);
}
