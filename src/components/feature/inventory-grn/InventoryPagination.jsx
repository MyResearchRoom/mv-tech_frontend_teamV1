import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function InventoryPagination({ currentPage, totalPages, goToPage }) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, index) => index + 1);

  return (
    <nav aria-label="Pagination" className="inline-flex items-center gap-1">
      <button type="button" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => goToPage(currentPage - 1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} /></button>
      {pages.map((page) => <button key={page} type="button" aria-current={currentPage === page ? 'page' : undefined} onClick={() => goToPage(page)} className={`h-9 min-w-9 rounded-lg border px-3 text-xs font-semibold ${currentPage === page ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{page}</button>)}
      <button type="button" aria-label="Next page" disabled={currentPage >= totalPages} onClick={() => goToPage(currentPage + 1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight size={16} /></button>
    </nav>
  );
}
