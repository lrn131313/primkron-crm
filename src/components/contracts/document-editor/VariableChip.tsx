import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { useDocumentVariables } from './documentVariablesContext';

/**
 * D-U6 Slice 4c — React renderer for the `contractVariable` Tiptap node.
 *
 * The displayed text is resolved at render time from a context that the
 * `<DocumentEditor>` populates with the current contract's customer/car/
 * sale data. Editing the source rows in their own forms (Vânzări, Mașini,
 * Clienți) re-renders these chips on `draft` automatically because the
 * context value changes when React Query refetches the contract.
 *
 * Visual: amber/yellow chip — instantly distinguishable from regular text
 * so the agent sees what's bound vs free-text.
 */
export function VariableChip(props: ReactNodeViewProps) {
  const { sourceTable, sourceField, label } = props.node.attrs as {
    sourceTable: string;
    sourceField: string;
    label: string;
  };
  const variables = useDocumentVariables();
  const resolved = variables.resolve(sourceTable, sourceField);
  const display = resolved ?? '—';
  const title = `${label} (${sourceTable}.${sourceField})`;

  return (
    <NodeViewWrapper
      as="span"
      className="inline-flex items-center px-1.5 py-0.5 rounded-sm bg-amber-100 text-amber-900 ring-1 ring-amber-200 text-[0.95em] font-medium align-baseline cursor-default select-text"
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
