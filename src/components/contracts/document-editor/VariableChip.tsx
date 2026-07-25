import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { useDocumentVariables } from './documentVariablesContext';

/**
 * D-U6 Slice 4c/4d — React renderer for the `contractVariable` Tiptap node.
 *
 * The displayed text is resolved at render time from a context that the
 * `<DocumentEditor>` populates with the current contract's customer/car/
 * sale data. Editing the source rows in their own forms (Vânzări, Mașini,
 * Clienți) re-renders these chips on `draft` automatically because the
 * context value changes when React Query refetches the contract.
 *
 * On `draft → generated`, the freeze step (Slice 4d) writes the resolved
 * text back as `frozenText` — from then on the chip renders that value
 * verbatim and live source edits don't propagate. Slices 5/6 use the
 * preserved `(sourceTable, sourceField)` pair to drive the bidirectional
 * pop-up sync flow.
 *
 * Visual: amber/yellow chip — instantly distinguishable from regular text
 * so the agent sees what's bound vs free-text.
 */
export function VariableChip(props: ReactNodeViewProps) {
  const { sourceTable, sourceField, label, frozenText, bold } = props.node.attrs as {
    sourceTable: string;
    sourceField: string;
    label: string;
    frozenText: string | null;
    bold?: boolean;
  };
  const variables = useDocumentVariables();
  const resolved = frozenText != null ? frozenText : variables.resolve(sourceTable, sourceField);
  // Slice 6: when neither a frozen value nor a live resolution is
  // available (template editing surface), fall back to a `[Label]`
  // placeholder so the SaaS owner can see what the chip represents.
  const display = resolved ?? (label ? `[${label}]` : '—');
  const title =
    frozenText != null
      ? `${label} (${sourceTable}.${sourceField}) — fixat la generare`
      : `${label} (${sourceTable}.${sourceField})`;

  return (
    <NodeViewWrapper
      as="span"
      // `inline` + `whitespace-pre-line`, nu `inline-flex`: valorile compuse pe
      // mai multe rânduri (`customer.party_identity`) trebuie să se rupă la `\n`,
      // iar un flex container nu se rupe deloc. Pentru chip-urile pe un singur
      // rând — adică toate celelalte — randarea e neschimbată.
      className={`inline whitespace-pre-line px-1.5 py-0.5 rounded-sm bg-amber-100 text-amber-900 ring-1 ring-amber-200 text-[0.95em] ${bold ? 'font-bold' : 'font-medium'} align-baseline cursor-default select-text`}
      // Același marcaj ca serializarea statică din `variableNode.ts` — un singur
      // cârlig pentru CSS, indiferent dacă randează node view-ul sau body_html.
      data-contract-variable="true"
      data-source-table={sourceTable}
      data-source-field={sourceField}
      data-label={label}
      title={title}
      contentEditable={false}
    >
      {display}
    </NodeViewWrapper>
  );
}
