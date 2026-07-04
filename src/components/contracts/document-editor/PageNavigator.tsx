import type { Editor } from '@tiptap/core';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { usePaginationTotal } from './PageCountBadge';

/**
 * Left-hand page rail for the paginated document editor (user 2026-07-03):
 * one button per guide page, click = smooth-jump to that page, active page
 * tracked while scrolling, internal overflow scroll for long documents.
 * Renders nothing for single-page documents.
 *
 * The rail is display-only chrome around the SAME pagination-guide state the
 * gap widgets use: page N (>1) starts at the `[data-pagination-guide]`
 * widget with `data-page="N"`, page 1 at the sheet top. Page numbers, not
 * thumbnails — the guide is „orientativ" and re-flows while typing.
 *
 * Positioning is FIXED via a body portal, not CSS sticky: on the contract
 * detail page the sheet sits inside DetailPageLayout's `overflow-y-auto`
 * content wrapper, which creates a scrolling mechanism that never actually
 * scrolls (the surrounding <main> does) — CSS sticky binds to that wrapper
 * and never engages. Fixed viewport coordinates are recomputed from the
 * `.document-canvas` rect on scroll/resize (capture-phase listener works
 * for ANY scroll container), and the portal sidesteps transformed-ancestor
 * containing blocks. The rail pins below the sticky header stack, rides
 * the canvas edges in/out of view, and hides when the desk has no side
 * room for it.
 */

/** Sticky app-header + detail-header stack (~133px measured) + breathing room. */
const TOP_MIN_PX = 144;
/** The desk's p-4 inset — the rail sits inside the canvas' padding. */
const CANVAS_PAD_PX = 16;
/** Clearance needed between the canvas' left edge and the sheet. */
const RAIL_WIDTH_PX = 44;

export function PageNavigator({ editor }: { editor: Editor | null }) {
  const total = usePaginationTotal(editor);
  const [active, setActive] = useState(1);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const frame = useRef<number | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!editor || editor.isDestroyed || total <= 1) {
      setPos(null);
      return;
    }

    const measure = () => {
      frame.current = null;
      if (editor.isDestroyed) return;

      // Active page: the LAST gap whose top passed the viewport's upper
      // third names the page the reader is on.
      const guides = editor.view.dom.querySelectorAll<HTMLElement>('[data-pagination-guide]');
      const line = window.innerHeight / 3;
      let current = 1;
      for (const guide of guides) {
        if (guide.getBoundingClientRect().top <= line) {
          current = Math.max(current, Number(guide.dataset.page) || 1);
        }
      }
      setActive((prev) => (prev === current ? prev : current));

      // Rail geometry, in viewport coordinates.
      const canvas = editor.view.dom.closest('.document-canvas');
      const sheet = editor.view.dom.closest('.document-sheet') ?? editor.view.dom.parentElement;
      if (!canvas || !sheet) {
        setPos(null);
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const sheetLeft = sheet.getBoundingClientRect().left;
      const railHeight = navRef.current?.offsetHeight ?? 0;
      const hasSideRoom = rect.left + CANVAS_PAD_PX + RAIL_WIDTH_PX + 8 <= sheetLeft;
      let top = Math.max(TOP_MIN_PX, rect.top + CANVAS_PAD_PX);
      // Never let the rail hang past the canvas bottom.
      top = Math.min(top, rect.bottom - CANVAS_PAD_PX - railHeight);
      const visible =
        hasSideRoom &&
        rect.top < window.innerHeight &&
        rect.bottom - CANVAS_PAD_PX >= TOP_MIN_PX + railHeight;
      const next = visible
        ? { left: Math.round(rect.left + CANVAS_PAD_PX), top: Math.round(top) }
        : null;
      setPos((prev) =>
        prev === next || (prev && next && prev.left === next.left && prev.top === next.top)
          ? prev
          : next
      );
    };
    const schedule = () => {
      if (frame.current === null) frame.current = requestAnimationFrame(measure);
    };

    schedule();
    // Capture phase sees scrolls of ANY ancestor container, window included.
    document.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule);
    // Breaks move while typing (guide recompute dispatches a transaction).
    editor.on('transaction', schedule);
    return () => {
      document.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
      editor.off('transaction', schedule);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [editor, total]);

  if (!editor || total <= 1) return null;

  const jumpTo = (page: number) => {
    if (editor.isDestroyed) return;
    const target =
      page === 1
        ? // The contract editor wraps the content in `.document-sheet`; the
          // template editor doesn't — fall back to the ProseMirror root.
          (editor.view.dom.closest('.document-sheet') ?? editor.view.dom)
        : editor.view.dom.querySelector(`[data-pagination-guide][data-page="${page}"]`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return createPortal(
    <nav
      ref={navRef}
      aria-label="Navigare pagini"
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
      // Rendered (hidden) even before geometry lands so offsetHeight is
      // measurable; max-h + overflow gives the rail its own internal scroll.
      className={cn(
        'fixed z-30 hidden max-h-[70vh] flex-col gap-1 overflow-y-auto rounded-md bg-black/25 p-1.5 lg:flex',
        pos === null && 'invisible'
      )}
    >
      {Array.from({ length: total }, (_, i) => i + 1).map((page) => (
        <button
          key={page}
          type="button"
          title={`Sari la pagina ${page}`}
          onClick={() => jumpTo(page)}
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded text-xs font-medium transition-colors',
            page === active
              ? 'bg-white text-gray-900 shadow-sm'
              : 'text-white/75 hover:bg-white/15 hover:text-white'
          )}
        >
          {page}
        </button>
      ))}
    </nav>,
    document.body
  );
}
