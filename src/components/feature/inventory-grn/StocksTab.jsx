
import { useCallback, useEffect, useState } from 'react';
import { Eye, Plus, X, CalendarDays, Package } from 'lucide-react';
import TableComponent from '@/components/common/tableComponent';
import Pagination from '@/components/common/Pagination';
import { useSearch } from '@/context/SearchContext';
import { usePagination } from '@/hooks/usePagination';
import AddStockModal from '@/models/inventory/AddStockModal';
import { cn } from '@/utils/helpers';

import { inventoryService } from '@/services/inventryService';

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

function StockInfo({ label, value }) {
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

function StockCard({ stock, onViewDetails }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {/* Card Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <Package size={18} />
          </div>

          <div className="min-w-0">
            <p className="break-all text-sm font-semibold text-slate-800">
              {stock.entryNo || '—'}
            </p>
            <p className="mt-1 break-words text-xs text-slate-500">
              {stock.itemName || '—'}
            </p>
          </div>
        </div>

        <span
          className={cn(
            'inline-flex max-w-[110px] shrink-0 items-center justify-center rounded-full border px-2 py-1 text-[10px] font-semibold',
            companyColors[stock.company] ||
              'border-slate-200 bg-slate-50 text-slate-600'
          )}
        >
          {stock.company || '—'}
        </span>
      </div>

      {/* Stock Details */}
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-3">
        <StockInfo
          label="Entry Date"
          value={formatDate(stock.entryDate)}
        />

        <StockInfo
          label="Quantity"
          value={Number(stock.quantity || 0).toLocaleString('en-IN')}
        />

        <StockInfo
          label="Rate"
          value={formatCurrency(stock.rate)}
        />

        <StockInfo
          label="Amount"
          value={formatCurrency(stock.amount)}
        />

        <div className="col-span-2">
          <StockInfo
            label="Supplier Name"
            value={stock.supplierName}
          />
        </div>

        <div className="col-span-2">
          <StockInfo
            label="Remarks"
            value={stock.remarks}
          />
        </div>
      </div>

      {/* Card Footer */}
      <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => onViewDetails?.(stock)}
          aria-label={`View ${stock.entryNo}`}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
        >
          <Eye size={15} />
          View Details
        </button>
      </div>
    </div>
  );
}

export default function StocksTab({ onViewDetails }) {
  const { debounceSearchTerm,setSearchTerm } = useSearch();
  const [requestSearch, setRequestSearch] = useState(debounceSearchTerm);
  const [stocks, setStocks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [totalRecords, setTotalRecords] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(PAGE_SIZE);
  const [startDate, setStartDate] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [inventoryOptions, setInventoryOptions] = useState([]);
  const {
    currentPage,
    totalPages,
    goToPage,
    setTotalPages,
  } = usePagination();

  useEffect(() => {
    if (requestSearch !== debounceSearchTerm) {
      setRequestSearch(debounceSearchTerm);
    }

    if (currentPage !== 1) {
      goToPage(1);
    }
  }, [debounceSearchTerm, goToPage, startDate]);

  const fetchLatestStocks = useCallback(async () => {
    setIsLoading(true);
    setFetchError('');

    try {
      const response = await inventoryService.getLatestInventoryStock({
        page: currentPage,
        limit: PAGE_SIZE,
        searchTerm: requestSearch,
        ...(startDate && { entryDate:startDate }),
      });
      const payload = response?.data;

      if (payload?.success === false) {
        throw new Error(payload.message || 'Failed to fetch stock entries.');
      }

      if (!Array.isArray(payload?.data)) {
        throw new Error(
          payload?.message || 'The stock endpoint returned an invalid response.'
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
        throw new Error('The stock endpoint returned invalid pagination data.');
      }

      const formattedStocks = payload.data.map((stock) => ({
        ...stock,
        entryDate: stock.entryDate ? String(stock.entryDate).slice(0, 10) : '',
        itemName: stock.item?.name || '—',
        company: stock.item?.company || '',
        itemCode: stock.item?.itemCode || '—',
        unit: stock.item?.unit || '—',
        currentStock: stock.item?.currentStock ?? 0,
        createdByName: stock.createdByUser?.name || '—',
      }));

      setStocks(formattedStocks);
      setTotalRecords(Number(pagination.totalRecords));
      setItemsPerPage(Number(pagination.itemsPerPage));
      setTotalPages(Number(pagination.totalPages));

      if (Number(pagination.currentPage) !== currentPage) {
        goToPage(Number(pagination.currentPage));
      }
    } catch (error) {
      setStocks([]);
      setTotalRecords(0);
      setTotalPages(0);
      setFetchError(
        error?.response?.data?.message ||
          error?.message ||
          'Failed to fetch stock entries.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    currentPage,
    goToPage,
    requestSearch,
    setTotalPages,
    startDate,
  ]);

const fetchInventoryItems = async () => {
  try {
    const response = await inventoryService.getAllInventoryItems({
      limit:"all",
    });

    if (response?.data?.success) {
      const options = (response.data.data || []).map((item) => ({
        label: item.name,
        value: String(item.id),
        company: item.company,
      }));

      setInventoryOptions(options);
    }
  } catch (error) {
    console.error(
      'Failed to fetch inventory items:',
      error?.response?.data?.message || error.message
    );
  }
};

useEffect(() => {
  fetchLatestStocks();
}, [fetchLatestStocks]);

useEffect(() => {
  fetchInventoryItems();
}, []);

  const handleAddStock = async () => {
    await fetchLatestStocks();
  };

  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      goToPage(totalPages);
    }
  }, [currentPage, goToPage, totalPages]);

  const pageStocks = stocks;

  const columns = [
    {
      label: 'Entry No.',
      field: 'entryNo',
      width: '14%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (stock) => (
        <span className="font-semibold text-slate-800">
          {stock.entryNo || '—'}
        </span>
      ),
    },
    {
      label: 'Item Name',
      field: 'itemName',
      width: '15%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (stock) => (
        <span className="font-medium text-slate-800">
          {stock.itemName || '—'}
        </span>
      ),
    },
    {
      label: 'Brand',
      field: 'company',
      width: '14%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (stock) => (
        <span
          className={cn(
            'inline-flex items-center rounded-full border px-2 py-1 text-[10px] font-semibold',
            companyColors[stock.company] ||
              'border-slate-200 bg-slate-50 text-slate-600'
          )}
        >
          {stock.company || '—'}
        </span>
      ),
    },
    {
      label: 'Entry Date',
      field: 'entryDate',
      width: '12%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (stock) => formatDate(stock.entryDate),
    },
    {
      label: 'Quantity',
      field: 'quantity',
      width: '10%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (stock) =>
        Number(stock.quantity || 0).toLocaleString('en-IN'),
    },
    {
      label: 'Rate',
      field: 'rate',
      width: '12%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (stock) => formatCurrency(stock.rate),
    },
    {
      label: 'Amount',
      field: 'amount',
      width: '12%',
      className: 'whitespace-nowrap',
      headerClassName: 'whitespace-nowrap',
      render: (stock) => formatCurrency(stock.amount),
    },
  ];

  return (
    <>
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-end">
        <div className="w-full sm:w-48">

          <input
            id="stock-start-date"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </div>

        {(startDate || requestSearch!=="") && (
          <button
            type="button"
            onClick={() => {
              setStartDate('');
              setSearchTerm('');
            }}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Clear Dates
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-brand-700"
        >
          <Plus size={17} />
          Add Stock
        </button>
      </div>

      {fetchError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {fetchError}

          <button
            type="button"
            onClick={fetchLatestStocks}
            className="ml-3 font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

        <div className="hidden lg:block">
          <TableComponent
            columns={columns}
            data={pageStocks}
            loading={isLoading}
            actions={(stock) => (
              <button
                type="button"
                onClick={() => onViewDetails?.(stock)}
                aria-label={`View ${stock.entryNo}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
              >
                <Eye size={15} />
                <span className="hidden sm:inline">View</span>
              </button>
            )}
          />
        </div>


        <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:hidden">
          {isLoading ? (
            <div className="col-span-full py-10 text-center text-sm text-slate-500">
              Loading stock entries...
            </div>
          ) : pageStocks.length > 0 ? (
            pageStocks.map((stock) => (
              <StockCard
                key={stock.id}
                stock={stock}
                onViewDetails={onViewDetails}
              />
            ))
          ) : (
            <div className="col-span-full py-10 text-center">
              <p className="text-sm font-medium text-slate-600">
                No stock entries found
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Try adjusting your search or date range.
              </p>
            </div>
          )}
        </div>


        <div className="flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between p-5">
          <p className="text-xs text-slate-500">
            Showing{' '}
            {totalRecords
              ? (currentPage - 1) * itemsPerPage + 1
              : 0}{' '}
            to {Math.min(currentPage * itemsPerPage, totalRecords)}{' '}
            of {totalRecords} entries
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
      
    </div>
    
    {isAddOpen && (
        <AddStockModal
          onClose={() => setIsAddOpen(false)}
          onSubmit={handleAddStock}
          inventoryOptions={inventoryOptions}
        />
    )}

    </>
  );
}
