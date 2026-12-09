import { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  ArrowLeft,
  CalendarDays,
  X,
  Package,
  Boxes,
  Eye,
} from 'lucide-react';

import TableComponent from '@/components/common/tableComponent';
import Pagination from '@/components/common/Pagination';
import { useSearch } from '@/context/SearchContext';
import { usePagination } from '@/hooks/usePagination';
import { cn } from '@/utils/helpers';
import {
  buildFileName,
  dataUriToBlob,
  downloadBlob,
  getPreviewKind,
} from '@/utils/documentPreview';
import DocumentPreviewModal from '@/components/common/DocumentPreviewModal';

import { inventoryService } from '@/services/inventryService';
import { showToast } from '@/store/slices/uiSlice';

const PAGE_SIZE = 10;

const companyColors = {
  Bosch: 'bg-red-50 text-red-700 border-red-200',
  Honeywell: 'bg-blue-50 text-blue-700 border-blue-200',
  Siemens: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Polycab: 'bg-amber-50 text-amber-700 border-amber-200',
};


const formatCurrency = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatDate = (date) => {
  if (!date) return '—';

  return new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

function DetailField({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
        {label}
      </p>
      <p className="mt-1 break-words text-xs font-semibold text-slate-700">
        {value || '—'}
      </p>
    </div>
  );
}

function StockEntryCard({ entry, unit ,onViewDocument }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-all text-sm font-semibold text-brand-700">
            {entry.entryNo}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {formatDate(entry.entryDate)}
          </p>
        </div>

        <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
          {Number(entry.quantity || 0).toLocaleString('en-IN')} {unit}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
        <DetailField
          label="Supplier"
          value={entry.supplierName}
        />
        <DetailField
          label="Added By"
          value={entry.createdByUser?.name || '—'}
        />
        <DetailField
          label="Rate"
          value={formatCurrency(entry.rate)}
        />
        <DetailField
          label="Amount"
          value={formatCurrency(entry.amount)}
        />
      </div>

      {entry.remarks && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <DetailField label="Remarks" value={entry.remarks} />
        </div>
      )}

      {entry.document && (
        <button
          type="button"
          onClick={() => onViewDocument(entry)}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600"
        >
          <Eye className="h-4 w-4" /> View document
        </button>
      )}
    </div>
  );
}

export default function StockDetailsPage({ inventoryItem, onBack }) {
  const dispatch = useDispatch();
  const [stockEntries, setStockEntries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const { searchTerm, setSearchTerm, debounceSearchTerm } = useSearch();
  const [selectedDate, setSelectedDate] = useState('');
  const [currentStock, setCurrentStock] = useState(0);
  const [totalStockAdded, setTotalStockAdded] = useState(0);
  const [hsn, setHsn] = useState("");
  const [totalRecords, setTotalRecords] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(PAGE_SIZE);
  const [preview, setPreview] = useState(null);
  const {
    currentPage,
    totalPages,
    goToPage,
    setTotalPages,
  } = usePagination();

  console.log("inventoryItem",inventoryItem);
  

  const itemName = inventoryItem?.itemName || inventoryItem?.name || '—';
  const itemCode = inventoryItem?.itemCode || '—';

  const brand = inventoryItem?.brand || inventoryItem?.company || '—';
  const unit = inventoryItem?.unit || 'Nos';


  const reorderLevel = Number(inventoryItem?.reorderLevel || 0);

  const fetchStockEntries = useCallback(async () => {
    if (!inventoryItem?.id) {
      setStockEntries([]);
      setTotalRecords(0);
      setTotalPages(0);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setFetchError('');

    try {
      const response = await inventoryService.getInventoryStockByItemId(
        inventoryItem.id,
        {
          page: currentPage,
          limit: PAGE_SIZE,
          searchTerm: debounceSearchTerm,
          ...(selectedDate && { entryDate: selectedDate }),
        }
      );
      const payload = response?.data;

      if (payload?.success === false) {
        throw new Error(payload.message || 'Failed to fetch stock history.');
      }

      if (!Array.isArray(payload?.data)) {
        throw new Error(
          payload?.message || 'The stock history endpoint returned invalid data.'
        );
      }

      const pagination = payload.pagination;
      if (
        !pagination ||
        !Number.isFinite(Number(pagination.totalPages)) ||
        !Number.isFinite(Number(pagination.currentPage)) ||
        !Number.isFinite(Number(pagination.totalRecords)) ||
        !Number.isFinite(Number(pagination.itemsPerPage))
      ) {
        throw new Error('The stock history endpoint returned invalid pagination data.');
      }

      setStockEntries(payload.data);
      setTotalRecords(Number(pagination.totalRecords));
      setItemsPerPage(Number(pagination.itemsPerPage));
      setTotalPages(Number(pagination.totalPages));
      setHsn(payload.inventoryItem?.hsnCode || "-")
      setCurrentStock(Number(payload.inventoryItem?.currentStock || 0));
      setTotalStockAdded(Number(payload.inventoryItem?.totalStockAdded || 0));

      if (Number(pagination.currentPage) !== currentPage) {
        goToPage(Number(pagination.currentPage));
      }
    } catch (error) {
      setStockEntries([]);
      setTotalRecords(0);
      setTotalPages(0);
      setFetchError(
        error?.response?.data?.message ||
          error?.message ||
          'Failed to fetch stock history.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    currentPage,
    debounceSearchTerm,
    goToPage,
    inventoryItem?.id,
    selectedDate,
    setTotalPages,
  ]);

  useEffect(() => {
    fetchStockEntries();
  }, [fetchStockEntries]);

  useEffect(() => {
    if (currentPage !== 1) {
      goToPage(1);
    }
  }, [debounceSearchTerm, goToPage, inventoryItem?.id, selectedDate]);

  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      goToPage(totalPages);
    }
  }, [currentPage, goToPage, totalPages]);

  const pageEntries = stockEntries;

  const clearFilters = () => {
    setSearchTerm('');
    setSelectedDate('');
  };

  const closePreview = useCallback(() => {
    setPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const handleViewDocument = (entry) => {
    try {
      if (!entry?.document) {
        dispatch(showToast({ type: 'error', message: 'Document not found.' }));
        return;
      }

      const mimeType = entry.documentContentType;
      const blob = dataUriToBlob(entry.document, mimeType);
      const fileName = buildFileName(entry.entryNo || 'stock-document', blob.type);
      const kind = getPreviewKind(blob.type, fileName);

      if (kind === 'download') {
        downloadBlob(blob, fileName);
        dispatch(showToast({
          type: 'success',
          message: "This file type can't be previewed, so it was downloaded.",
        }));
        return;
      }

      const url = kind === 'pdf' || kind === 'image' ? URL.createObjectURL(blob) : null;

      setPreview({ kind, blob, url, fileName });
      dispatch(showToast({ type: 'success', message: 'Document opened successfully.' }));
    } catch (error) {
      console.error(error);
      dispatch(showToast({ type: 'error', message: 'Failed to open the document.' }));
    }
  };

  const columns = [
    {
      label: 'Entry No.',
      field: 'entryNo',
      width: '12%',
      className: 'whitespace-normal break-words',
      headerClassName: 'whitespace-nowrap',
      render: (entry) => (
        <span className="break-words font-semibold text-slate-800">
          {entry.entryNo}
        </span>
      ),
    },
    {
      label: 'Entry Date',
      field: 'entryDate',
      width: '11%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (entry) => formatDate(entry.entryDate),
    },
    {
      label: 'Supplier Name',
      field: 'supplierName',
      width: '17%',
      className: 'whitespace-normal break-words',
      headerClassName: 'whitespace-nowrap',
      render: (entry) => (
        <span className="break-words font-medium text-slate-700">
          {entry.supplierName || '—'}
        </span>
      ),
    },
    {
      label: 'Quantity',
      field: 'quantity',
      width: '11%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (entry) => (
        <span className="font-medium text-slate-700">
          {Number(entry.quantity || 0).toLocaleString('en-IN')} {unit}
        </span>
      ),
    },
    {
      label: 'Rate',
      field: 'rate',
      width: '11%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (entry) => formatCurrency(entry.rate),
    },
    {
      label: 'Amount',
      field: 'amount',
      width: '13%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (entry) => (
        <span className="font-semibold text-slate-800">
          {formatCurrency(entry.amount)}
        </span>
      ),
    },
    {
      label: 'Added By',
      field: 'createdByUser',
      width: '15%',
      className: 'whitespace-normal break-words',
      headerClassName: 'whitespace-nowrap',
      render: (entry) => (
        <span className="break-words text-sm font-medium text-slate-700">
          {entry.createdByUser?.name || '—'}
        </span>
      ),
    },
    {
      label: 'Document',
      field: 'document',
      width: '10%',
      className: 'whitespace-nowrap text-center',
      headerClassName: 'whitespace-nowrap text-center',
      render: (entry) => (
        <div className="flex items-center justify-center text-sm font-medium text-slate-700">
          {entry?.document ? (
            <button
              type="button"
              onClick={() => handleViewDocument(entry)}
              title="View document"
              aria-label="View document"
            >
              <Eye className="h-4 w-4 cursor-pointer text-blue-600" />
            </button>
          ) : (
            <span className="text-slate-400">N/A</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
    <section className="w-full space-y-4 pb-6">
      {/* Page Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          title="Back to Stocks"
        >
          <ArrowLeft size={18} />
        </button>

        <div>
          <h1 className="text-lg font-semibold text-slate-900 md:text-xl lg:text-2xl">
            Stock Details
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Complete stock entry history for this inventory item.
          </p>
        </div>
      </div>

      {/* Compact Inventory Details */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
              Item Name
            </p>
            <p className="mt-1 break-words text-sm font-semibold text-slate-900">
              {itemName}
            </p>
          </div>

          <DetailField label="Item Code" value={itemCode} />

          <DetailField label="HSN" value={hsn} />

          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
              Brand
            </p>
            <span
              className={cn(
                'mt-1 inline-flex max-w-full break-words rounded-full border px-2 py-1 text-[10px] font-semibold',
                companyColors[brand] ||
                  'border-slate-200 bg-slate-50 text-slate-600'
              )}
            >
              {brand}
            </span>
          </div>

          <DetailField
            label="Category"
            value={inventoryItem?.category}
          />

          <DetailField label="Unit" value={unit} />

          <DetailField
            label="Reorder Level"
            value={`${reorderLevel.toLocaleString('en-IN')} ${unit}`}
          />
        </div>

        {/* Highlighted Stock Values */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-100 bg-blue-50/70 p-3">
            <div>
              <p className="text-xs font-medium text-blue-700">
                Current Stock
              </p>
              <p className="mt-1 text-xl font-bold text-blue-900">
                {currentStock.toLocaleString('en-IN')}
                <span className="ml-1 text-xs font-semibold">
                  {unit}
                </span>
              </p>
            </div>

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-blue-600">
              <Package size={20} />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-100 bg-emerald-50/70 p-3">
            <div>
              <p className="text-xs font-medium text-emerald-700">
                Total Stock Added
              </p>
              <p className="mt-1 text-xl font-bold text-emerald-900">
                {totalStockAdded.toLocaleString('en-IN')}
                <span className="ml-1 text-xs font-semibold">
                  {unit}
                </span>
              </p>
            </div>

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-600">
              <Boxes size={20} />
            </div>
          </div>
        </div>
      </div>


      <div className="space-y-3 px-2">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Stock Entry History
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              All stock entries recorded for {itemName}.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">      
            {/* Date Filter */}
            <div className="relative w-full sm:w-64">
              <CalendarDays
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="stock-history-date"
                type="date"
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value)}
                className="w-full rounded-lg border border-slate-400 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              />
            </div>

            {(searchTerm || selectedDate) && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
              >
                <X size={14} />
                Clear
              </button>
            )}
          </div>
        </div>

      {fetchError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {fetchError}

            <button
              type="button"
              onClick={fetchStockEntries}
              className="ml-3 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* Desktop Table */}
        <div className="hidden min-w-0 lg:block">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
           <TableComponent
              columns={columns}
              data={pageEntries}
              loading={isLoading}
            />
          </div>
        </div>

        {/* Mobile and Tablet Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
          {isLoading ? (
            <div className="col-span-full py-10 text-center text-sm text-slate-500">
              Loading stock entries...
            </div>
          ) : pageEntries.length > 0 ? (
            pageEntries.map((entry) => (
              <StockEntryCard
                key={entry.id}
                entry={entry}
                unit={unit}
                onViewDocument={handleViewDocument}
              />
            ))
          ) : (
            <div className="col-span-full rounded-xl border border-slate-200 bg-white px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-600">
                No stock entries found
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Try changing your search or date filter.
              </p>
            </div>
          )}
        </div>

        {/* Pagination */}
        {/* <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:flex-row 
        sm:items-center"> */}
        <div className="flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between mt-5">
          <p className="text-xs text-slate-500">
            Showing{' '}
            {totalRecords
              ? (currentPage - 1) * itemsPerPage + 1
              : 0}
            {' '}to{' '}
            {Math.min(currentPage * itemsPerPage, totalRecords)}
            {' '}of {totalRecords} entries
          </p>

          {totalPages > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              goToPage={goToPage}
            />
          )}
        </div>
      </div>

      
    </section>

    <DocumentPreviewModal
        preview={preview}
        onClose={closePreview}
        onDownload={() => preview && downloadBlob(preview.blob, preview.fileName)}
    />
    </>
  );
}