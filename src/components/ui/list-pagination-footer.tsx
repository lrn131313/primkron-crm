import { ChevronLeft, ChevronRight } from 'lucide-react';
import type React from 'react';
import { Button } from '@/components/ui/button';

export interface ListPaginationFooterProps {
  page: number;
  totalPages: number;
  totalCount: number;
  startIndex: number;
  pageSize: number;
  /** Romanian label, e.g. `{ singular: 'client', plural: 'clienți' }`. */
  itemLabel: { singular: string; plural: string };
  onPageChange: (page: number) => void;
}

/**
 * Shared list footer: "Afișare X-Y din N <noun>" left + numbered page buttons
 * right. Renders nothing when `totalCount === 0` so empty-state UIs stay
 * clean. The page buttons hide entirely when `totalPages <= 1`.
 *
 * Window logic: up to 7 visible buttons; otherwise first + ellipsis +
 * (page-1, page, page+1) + ellipsis + last.
 */
export function ListPaginationFooter({
  page,
  totalPages,
  totalCount,
  startIndex,
  pageSize,
  itemLabel,
  onPageChange,
}: ListPaginationFooterProps) {
  if (totalCount === 0) return null;

  const noun = totalCount === 1 ? itemLabel.singular : itemLabel.plural;
  const rangeEnd = Math.min(startIndex + pageSize, totalCount);

  return (
    <div className="flex items-center justify-between gap-2 px-2">
      <p className="text-sm text-muted-foreground">
        {`Afișare ${startIndex + 1}-${rangeEnd} din ${totalCount} ${noun}`}
      </p>
      {totalPages > 1 && (
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(Math.max(1, page - 1))}
            disabled={page === 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          {renderPageButtons({ page, totalPages, onPageChange })}
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            disabled={page === totalPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

function renderPageButtons({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}): React.ReactNode[] {
  const items: React.ReactNode[] = [];
  const PageBtn = (p: number) => (
    <Button
      key={p}
      variant={page === p ? 'default' : 'outline'}
      size="icon"
      className="h-8 w-8"
      onClick={() => onPageChange(p)}
    >
      {p}
    </Button>
  );
  const Ellipsis = (key: string) => (
    <span
      key={key}
      className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
    >
      …
    </span>
  );

  if (totalPages <= 7) {
    for (let p = 1; p <= totalPages; p++) items.push(PageBtn(p));
    return items;
  }

  items.push(PageBtn(1));
  if (page > 3) items.push(Ellipsis('ellipsis-left'));
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);
  for (let p = start; p <= end; p++) items.push(PageBtn(p));
  if (page < totalPages - 2) items.push(Ellipsis('ellipsis-right'));
  items.push(PageBtn(totalPages));
  return items;
}
