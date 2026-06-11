import type { Editor } from '@tiptap/core';
import { ChevronDown, Table as TableIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/**
 * Task 11 — table controls for the document editor toolbar.
 *
 * Split control: the icon button inserts a fresh 2×4 table (no header
 * row — legal spec tables label rows in the first column), the chevron
 * opens row/column/delete operations. Each operation is gated on
 * `editor.can()` so e.g. „Șterge rând" is disabled while the cursor is
 * outside a table.
 */

const INSERT_TABLE_OPTIONS = { rows: 2, cols: 4, withHeaderRow: false } as const;

interface TableMenuProps {
  editor: Editor | null;
  disabled?: boolean;
}

interface TableOp {
  label: string;
  can: (editor: Editor) => boolean;
  run: (editor: Editor) => void;
}

const TABLE_OPS: TableOp[] = [
  {
    label: 'Adaugă rând',
    can: (e) => e.can().addRowAfter(),
    run: (e) => e.chain().focus().addRowAfter().run(),
  },
  {
    label: 'Adaugă coloană',
    can: (e) => e.can().addColumnAfter(),
    run: (e) => e.chain().focus().addColumnAfter().run(),
  },
  {
    label: 'Șterge rând',
    can: (e) => e.can().deleteRow(),
    run: (e) => e.chain().focus().deleteRow().run(),
  },
  {
    label: 'Șterge coloană',
    can: (e) => e.can().deleteColumn(),
    run: (e) => e.chain().focus().deleteColumn().run(),
  },
  {
    label: 'Șterge tabel',
    can: (e) => e.can().deleteTable(),
    run: (e) => e.chain().focus().deleteTable().run(),
  },
];

export function TableMenu({ editor, disabled }: TableMenuProps) {
  const [open, setOpen] = useState(false);

  const insertTable = () => {
    if (!editor) return;
    editor.chain().focus().insertTable(INSERT_TABLE_OPTIONS).run();
  };

  return (
    <div className="flex items-center">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        title="Inserează tabel"
        aria-label="Inserează tabel"
        disabled={disabled || !editor?.can().insertTable(INSERT_TABLE_OPTIONS)}
        onClick={insertTable}
      >
        <TableIcon className="h-3.5 w-3.5" />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-4"
            title="Opțiuni tabel"
            aria-label="Opțiuni tabel"
            disabled={disabled}
          >
            <ChevronDown className="h-3 w-3 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-48 p-1">
          {TABLE_OPS.map((op) => {
            const opDisabled = !editor || !op.can(editor);
            return (
              <button
                key={op.label}
                type="button"
                disabled={opDisabled}
                onClick={() => {
                  if (!editor) return;
                  op.run(editor);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-md hover:bg-muted/50 text-sm transition-colors disabled:opacity-50 disabled:pointer-events-none"
              >
                {op.label}
              </button>
            );
          })}
        </PopoverContent>
      </Popover>
    </div>
  );
}
