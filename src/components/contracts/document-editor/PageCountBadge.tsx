import type { Editor } from '@tiptap/core';
import { useEffect, useState } from 'react';

/**
 * „Pagina 1 din N · orientativ" — absolutely positioned in the top margin
 * of the first sheet. Deliberately NOT a flow widget at position 0: that
 * would break `[&_h1]:first:mt-0` and shift the layout (and the
 * measurement inputs) exactly at the 1→2 page transition.
 *
 * Reads the total from editor.storage (instance-bound — see the storage
 * rationale in paginationGuide.ts) on every Tiptap `transaction`
 * (meta-only decoration dispatches fire it too).
 */
export function usePaginationTotal(editor: Editor | null): number {
  const [total, setTotal] = useState(1);

  useEffect(() => {
    if (!editor) return;
    const sync = () => {
      const t = editor.storage.paginationGuide?.total ?? 1;
      setTotal((prev) => (prev === t ? prev : t));
    };
    sync();
    editor.on('transaction', sync);
    return () => {
      editor.off('transaction', sync);
    };
  }, [editor]);

  return total;
}

export function PageCountBadge({ editor }: { editor: Editor | null }) {
  const total = usePaginationTotal(editor);

  return (
    <span
      className="absolute top-2 right-3 select-none text-[11px] leading-none text-muted-foreground"
      title="Delimitare orientativă a paginilor din PDF. Numerotarea nu apare pe contractul final."
    >
      Pagina 1 din {total} · orientativ
    </span>
  );
}
