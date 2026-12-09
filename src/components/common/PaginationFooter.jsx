import Pagination from '@/components/common/Pagination';

/**
 * "Showing 1 - 10 of 42 <label>" + page buttons, as in the Prospects list.
 * Pass the result of useClientPagination() (or the same fields) and the record label.
 */
export default function PaginationFooter({ currentPage, totalPages, goToPage, startRecord, endRecord, totalRecords, label = 'records', className = '' }) {
  if (!totalRecords) return null;

  return (
    <div className={`flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between ${className}`}>
      <p className="text-xs text-slate-500">
        Showing{' '}
        <span className="font-semibold text-slate-700">
          {startRecord} - {endRecord}
        </span>{' '}
        of <span className="font-semibold text-slate-700">{totalRecords}</span> {label}
      </p>

      {totalPages > 0 && <Pagination currentPage={currentPage} goToPage={goToPage} totalPages={totalPages} />}
    </div>
  );
}
