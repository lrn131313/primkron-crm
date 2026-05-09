import type { Editor } from '@tiptap/core';
import { Braces, ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { type ChipCatalogEntry, useDocumentVariables } from './documentVariablesContext';

/**
 * T1.4 — Chip picker dropdown.
 *
 * Until now there was no way to insert a `contractVariable` chip from
 * the toolbar — chips only appeared via the `PLACEHOLDER_TEMPLATE`
 * static JSON. This dropdown lists every available chip (grouped by
 * source: Client / Mașină / Vânzare / Contract / Dealer / Agent),
 * supports type-to-filter, and inserts at the current cursor.
 *
 * Catalog comes from `useDocumentVariables().catalog` so a single
 * source of truth pairs the resolver with the picker.
 */

interface ChipPickerProps {
  editor: Editor | null;
  disabled?: boolean;
}

export function ChipPicker({ editor, disabled }: ChipPickerProps) {
  const { catalog } = useDocumentVariables();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? catalog.filter(
          (c) =>
            c.label.toLowerCase().includes(q) ||
            c.sourceTable.toLowerCase().includes(q) ||
            c.sourceField.toLowerCase().includes(q) ||
            c.group.toLowerCase().includes(q)
        )
      : catalog;
    const map = new Map<string, ChipCatalogEntry[]>();
    for (const c of filtered) {
      const arr = map.get(c.group) ?? [];
      arr.push(c);
      map.set(c.group, arr);
    }
    return Array.from(map.entries());
  }, [catalog, search]);

  const insert = (entry: ChipCatalogEntry) => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'contractVariable',
        attrs: {
          sourceTable: entry.sourceTable,
          sourceField: entry.sourceField,
          label: entry.label,
          frozenText: null,
        },
      })
      .run();
    setOpen(false);
    setSearch('');
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 gap-1"
          title="Inserează câmp dinamic"
          aria-label="Inserează câmp dinamic"
          disabled={disabled}
        >
          <Braces className="h-3.5 w-3.5" />
          <span className="text-xs">Câmp</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <div className="p-2 border-b border-border">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Caută câmp..."
            className="h-8 text-sm"
            autoFocus
          />
        </div>
        <div className="max-h-80 overflow-y-auto py-1">
          {groups.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              Niciun câmp găsit pentru „{search}".
            </p>
          ) : (
            groups.map(([group, entries]) => (
              <div key={group} className="px-1">
                <p className="px-2 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  {group}
                </p>
                {entries.map((e) => (
                  <button
                    key={`${e.sourceTable}.${e.sourceField}`}
                    type="button"
                    onClick={() => insert(e)}
                    className="w-full text-left px-2 py-1.5 rounded-md hover:bg-muted/50 text-sm transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{e.label}</span>
                    <code className="text-[10px] text-muted-foreground shrink-0">
                      {e.sourceTable}.{e.sourceField}
                    </code>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
