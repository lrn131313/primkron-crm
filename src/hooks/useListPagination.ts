import { useEffect, useState } from 'react';

export interface ListPaginationResult<T> {
  page: number;
  totalPages: number;
  startIndex: number;
  pageSize: number;
  totalCount: number;
  paginated: T[];
  goToPage: (page: number) => void;
}

/**
 * Client-side window-paging on top of a (potentially server-paginated) array.
 *
 * Pairs with `ListPaginationFooter` to render "Afișare X-Y din N" + numbered
 * page buttons. The page is auto-clamped to the current `totalPages` so that
 * filter changes that shrink the dataset don't leave the user on an empty
 * page that no longer exists.
 *
 * Stays a thin client-side window deliberately: list-pages combine this with
 * an `IntersectionObserver` sentinel that calls the server's `loadMore` when
 * the user scrolls near the bottom of the loaded buffer, so the UI looks
 * like classic numbered pages while the server keeps streaming in.
 */
export function useListPagination<T>(items: T[], pageSize = 20): ListPaginationResult<T> {
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);

  const startIndex = (page - 1) * pageSize;
  const paginated = items.slice(startIndex, startIndex + pageSize);

  return {
    page,
    totalPages,
    startIndex,
    pageSize,
    totalCount: items.length,
    paginated,
    goToPage: setCurrentPage,
  };
}
