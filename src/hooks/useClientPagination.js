import { useEffect, useMemo, useState } from 'react';

/**
 * Pagination of a list that is already loaded in the browser (search / filters run on the client).
 * Same page size as the Prospects list (10).
 *   items:    the filtered list
 *   resetKey: anything that should send the user back to page 1 (search text, filters, tab ...)
 * Returns { pageItems, currentPage, totalPages, goToPage, startRecord, endRecord, totalRecords, pageOffset }.
 */
export function useClientPagination(items, { pageSize = 10, resetKey } = {}) {
  const [currentPage, setCurrentPage] = useState(1);
  const totalRecords = items.length;
  const totalPages = Math.ceil(totalRecords / pageSize);

  // New search / filter / tab: start from the first page.
  useEffect(() => {
    setCurrentPage(1);
  }, [resetKey]);

  // List got shorter (delete, reload): stay on the last page that still exists.
  const page = totalPages === 0 ? 1 : Math.min(currentPage, totalPages);

  const pageItems = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize]
  );

  const pageOffset = (page - 1) * pageSize;

  return {
    pageItems,
    currentPage: page,
    totalPages,
    goToPage: (n) => {
      if (typeof n === 'number') setCurrentPage(n);
    },
    pageOffset,
    startRecord: totalRecords ? pageOffset + 1 : 0,
    endRecord: Math.min(pageOffset + pageSize, totalRecords),
    totalRecords,
  };
}
