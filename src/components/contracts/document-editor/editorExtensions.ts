import type { JSONContent } from '@tiptap/core';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import StarterKit from '@tiptap/starter-kit';
import { DealerSignature } from './dealerSignatureNode';
import { PageBreak } from './pageBreakNode';
import { SignatureAnchor } from './signatureAnchorNode';
import { ContractVariable } from './variableNode';

/**
 * Minimal valid Tiptap document — the shared mount fallback when no
 * body_json / template row resolves (Task 16: replaces the deleted
 * PLACEHOLDER_TEMPLATE). Consumed by `DocumentEditor` and
 * `DocumentTemplateEditPage`.
 */
export const EMPTY_DOC: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

/**
 * Single source of truth for the document-editor extension set.
 *
 * Consumed by:
 *   * `DocumentEditor` (contract editing)
 *   * `DocumentTemplateEditPage` (per-dealership template editing)
 *   * the default-template seed script + any server-side
 *     `generateHTML` from `@tiptap/html` (body_html generation)
 *
 * All call sites MUST agree — a node type present in stored `body_json`
 * but missing from this list makes Tiptap throw on load.
 */
export const buildEditorExtensions = () => [
  StarterKit.configure({
    // Heading sizes are restricted to h1/h2/h3 — anything deeper
    // makes the doc look noisy.
    heading: { levels: [1, 2, 3] },
  }),
  ContractVariable,
  PageBreak,
  SignatureAnchor,
  DealerSignature,
  // Paragraph/heading alignment — the partner drafts center every title
  // (and the offer's make/model line). Stored as a `textAlign` node attr,
  // serialized by generateHTML to an inline `text-align` style so the PDF
  // honors it too. Restricted to block text nodes; tables/lists keep flow.
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  // Tables for legal templates (e.g. 4-column car spec table). Resizing
  // is intentionally off — column drag handles fight the fixed A4 paper
  // width and the PDF render ignores manual widths anyway.
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
];
