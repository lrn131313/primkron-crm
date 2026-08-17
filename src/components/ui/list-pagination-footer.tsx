import { ChevronLeft, ChevronRight } from 'lucide-react';
import type React from 'react';
import { Button } from '@/components/ui/button';
import { cate } from '@/lib/numarRo';

export interface ListPaginationFooterProps {
  page: number;
  totalPages: number;
  totalCount: number;
  startIndex: number;
  pageSize: number;
  /** Romanian label, e.g. `{ singular: 'client', plural: 'clienți' }`. */
  itemLabel: { singular: string; plural: string };
  onPageChange: (page: number) => void;
  /**
   * Câte rânduri există pe SERVER, când se știe.
   *
   * `totalCount` de mai sus e câte s-au încărcat până acum — listele astea
   * aduc pe bucăți, pe măsură ce derulezi. Fără cifra asta, subsolul scria
   * „din 25 mașini" unui dealer care are 48, iar omul citea „astea sunt
   * toate". Când cele două diferă, se scriu amândouă.
   */
  serverTotal?: number | null;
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
  serverTotal,
}: ListPaginationFooterProps) {
  if (totalCount === 0) return null;

  /* Româna are TREI forme, nu două: „1 mașină", „18 mașini", „25 **de** mașini".
     Subsolul ăsta e montat în 10 liste, deci scria „din 25 mașini" pe fiecare.
     Iar când serverul are mai multe decât s-au încărcat, numărul mare era
     lipit de forma aleasă după numărul mic: 1 încărcată din 48 ieșea
     „48 mașină în total". `cate()` alege forma după numărul ei propriu. */
  const cateSunt = (n: number) => cate(n, itemLabel.singular, itemLabel.plural);
  const rangeEnd = Math.min(startIndex + pageSize, totalCount);
  // Mai sunt rânduri pe server care încă n-au fost aduse? Atunci „din N" ar
  // minți, așa că se spune pe față: atâtea încărcate, atâtea în total.
  const rezumat =
    typeof serverTotal === 'number' && serverTotal > totalCount
      ? `Afișare ${startIndex + 1}-${rangeEnd} din ${totalCount} încărcate · ${cateSunt(serverTotal)} în total`
      : `Afișare ${startIndex + 1}-${rangeEnd} din ${cateSunt(totalCount)}`;

  return (
    <div className="flex items-center justify-between gap-2 px-2">
      <p className="text-sm text-muted-foreground">{rezumat}</p>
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
