import { describe, expect, it } from 'vitest';
import { renderBodyHtmlDocument } from '../template-engine.js';

/**
 * Table CSS parity across the three surfaces (user 2026-07-02): authored
 * tables print as a BORDERED grid exactly like the editor shows them —
 * `table-layout: fixed` for even columns and `overflow-wrap` so long unbroken
 * values (VIN, model names) wrap inside their cell. The one exception is the
 * signatory block (`.signatory-cols`), a layout-only table that stays
 * borderless (user 2026-06-30). The preview mirror of these rules lives in
 * src/index.css (.document-preview-body).
 */
describe('renderBodyHtmlDocument — table CSS (WYSIWYG with the editor)', () => {
  const html = renderBodyHtmlDocument('<p>corp</p>');

  it('renders authored tables as a bordered grid (editor gray-300)', () => {
    expect(html).toContain(
      'body td, body th { border: 1px solid #d1d5db; padding: 2px 8px; vertical-align: top; overflow-wrap: break-word; }'
    );
  });

  it('keeps the signatory block borderless (layout-only columns)', () => {
    expect(html).toContain(
      'body table.signatory-cols td, body table.signatory-cols th { border: none; }'
    );
  });

  it('fixes the table layout for even columns on every authored table', () => {
    expect(html).toContain(
      'body table { width: 100%; table-layout: fixed; border-collapse: collapse;'
    );
  });
});
