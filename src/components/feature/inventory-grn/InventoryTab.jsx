
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Power, Plus, Trash2 } from 'lucide-react';
import { showToast } from '@/store/slices/uiSlice';

import TableComponent from '@/components/common/tableComponent';
import Pagination from '@/components/common/Pagination';
import { useSearch } from '@/context/SearchContext';
import { usePagination } from '@/hooks/usePagination';
import { inventoryService } from '@/services/inventryService';
import { cn } from '@/utils/helpers';
import AddInventoryModal from '@/models/inventory/AddInventoryModal';
import { useDispatch } from 'react-redux';
import ConfirmationModal from '@/components/common/ConfirmationModal';

const PAGE_SIZE = 10;

const companyOptions = [
  { label: 'Bosch', value: 'Bosch' },
  { label: 'Honeywell', value: 'Honeywell' },
  { label: 'Siemens', value: 'Siemens' },
  { label: 'Polycab', value: 'Polycab' },
];

const companyColors = {
  Bosch: 'bg-red-50 text-red-700 border-red-200',
  Honeywell: 'bg-blue-50 text-blue-700 border-blue-200',
  Siemens: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Polycab: 'bg-amber-50 text-amber-700 border-amber-200',
};

const categoryOptions = ['Safety Equipment', 'Cables'];
const groupOptions = ['Sensors', 'Wiring'];
const typeOptions = ['Electronic', 'Electrical'];
const unitOptions = ['Nos', 'Meter'];

function ActionButton({ children, title, onClick, className, disabled }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex h-8 items-center justify-center rounded-lg border text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
    >
      {children}
    </button>
  );
}

function StatusBadge({ status }) {
  const styles = {
    lowStock: 'bg-amber-50 text-amber-700 border-amber-500',
    inStock: 'bg-emerald-50 text-emerald-700 border-emerald-500',
    outOfStock: 'bg-rose-50 text-rose-700 border-rose-500',
  };

  const labels = {
    lowStock: 'Low Stock',
    inStock: 'In Stock',
    outOfStock: 'Out of Stock',
  };

  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-1 text-[10px] font-semibold text-center border whitespace-normal break-all' ,
        styles[status] || 'bg-slate-100 text-slate-500'
      )}
    >
      {labels[status] || status || '—'}
    </span>
  );
}

function DetailField({ label, value, children }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <div className="mt-1 break-words text-xs font-medium text-slate-700">
        {children || value || '—'}
      </div>
    </div>
  );
}

export default function InventoryTab() {
  const { debounceSearchTerm,setSearchTerm } = useSearch();
  const [requestSearch, setRequestSearch] = useState(debounceSearchTerm);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [totalRecords, setTotalRecords] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(PAGE_SIZE);

  const [selectedCompany, setSelectedCompany] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [stockStatus, setstockStatus] = useState('all');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [inventoryToDelete, setInventoryToDelete] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const dispatch = useDispatch();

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
  }, [
    debounceSearchTerm,
    goToPage,
    requestSearch,
    selectedCompany,
    selectedStatus,
    stockStatus,
  ]);

  const fetchInventoryItems = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await inventoryService.getAllInventoryItems({
        page: currentPage,
        limit: PAGE_SIZE,
        searchTerm: requestSearch,
        ...(selectedCompany !== "all" && {
          company: selectedCompany,
        }),
        ...(selectedStatus !== "all" && {
          status: selectedStatus,
        }),
        ...(stockStatus !== "all" && {
          stockStatus: stockStatus,
        }),
      });

      const payload = response.data;

      if (payload?.success === false) {
        throw new Error(
          payload.message || 'Unable to load inventory items.'
        );
      }

      if (!Array.isArray(payload?.data)) {
        throw new Error(
          payload?.message || 'The inventory endpoint returned an invalid response.'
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
        throw new Error(
          'The inventory endpoint returned invalid pagination data.'
        );
      }

      setInventory(payload.data);
      setTotalRecords(Number(pagination.totalRecords));
      setItemsPerPage(Number(pagination.itemsPerPage));
      setTotalPages(Number(pagination.totalPages));

      if (Number(pagination.currentPage) !== currentPage) {
        goToPage(Number(pagination.currentPage));
      }

    } catch (requestError) {
      setInventory([]);
      setTotalRecords(0);
      setTotalPages(0);

      setError(
        requestError.response?.data?.message ||
        requestError.message ||
        'Unable to load inventory items.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    currentPage,
    requestSearch,
    selectedCompany,
    selectedStatus,
    stockStatus,
    setTotalPages,
    goToPage,
  ]);

  useEffect(() => {
    fetchInventoryItems();
  }, [fetchInventoryItems]);

  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      goToPage(totalPages);
    }
  }, [currentPage, totalPages, goToPage]);

  const handleToggleStatus = async(itemId) => {
    setIsProcessing(true);
    try {
      const res = await inventoryService.changeInventoryItemStatus(itemId);

      const response=res.data;

      if (!response?.success) {
        throw new Error(
          response?.message || 'Unable to update inventry status.'
        );
      }

      await fetchInventoryItems();

      dispatch(
        showToast({
          type: 'success',
          message: response.message || 'Inventry status updated successfully.',
        })
      );


    }catch (requestError) {

      console.error(
        'Change Inventry Status Error:',
        requestError?.response?.data || requestError
      );
      dispatch(
        showToast({
          type: 'error',
          message:
            requestError?.response?.data?.message ||
            requestError?.message ||
            'Failed to update inventry status.',
        })
      );
    } finally {
      setIsProcessing(false);
    }

    
  };

  const handleDeleteInventry = async() => {
    if (!inventoryToDelete) return;

    setIsDeleting(true);
    try {
      const res = await inventoryService.deleteInventoryItem(inventoryToDelete.id);

      const response=res.data;

      if (!response?.success) {
        throw new Error(
          response?.message || 'Unable to delete inventry.'
        );
      }

      await fetchInventoryItems();

      dispatch(
        showToast({
          type: 'success',
          message: response.message || 'Inventry deleted successfully.',
        })
      );
      setInventoryToDelete(null);


    }catch (requestError) {

      console.error(
        'delete Inventry Error:',
        requestError?.response?.data || requestError
      );
      dispatch(
        showToast({
          type: 'error',
          message:
            requestError?.response?.data?.message ||
            requestError?.message ||
            'Failed to delete inventry.',
        })
      );
    } finally {
      setIsDeleting(false);
    }

    
  };

  const columns = useMemo(
    () => [
      {
        label: 'Item Name / Code',
        field: 'name',
        width: '25%',
        className: ' whitespace-nowrap',
        headerClassName: 'text-left whitespace-nowrap',
        render: (item) => (
          <div className="min-w-0 max-w-[250px] justify-center items-center">
            <p className="truncate text-sm font-semibold text-slate-800">
              {item.name || '—'}
            </p>
            <p className="mt-1 truncate text-[11px] text-slate-500">
              {item.itemCode || '—'}
            </p>
          </div>
        ),
      },

      {
        label: 'HSN',
        field: 'category',
        width: '10%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => (
          <span className="block max-w-[130px] truncate text-xs">
            {item.hsnCode || '—'}
          </span>
        ),
      },
      
      {
        label: 'Brand',
        field: 'company',
        width: '12%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => {
          const company = item.company;

          return (
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                companyColors[company] ||
                  'bg-slate-50 text-slate-600 border-slate-200'
              )}
            >
              {company || '—'}
            </span>
          );
        },
      },
      {
        label: 'Stock',
        width: '10%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => (
          <div>
            <p className="text-[13px] font-semibold text-slate-700">
              {Number(item.currentStock) ?? 0}
            </p>
            <p className=" text-[10px] text-slate-800">
              {item.unit || '—'}
            </p>
          </div>
        ),
      },
      {
        label: 'Status',
        width: '14%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => (
        <div className="min-w-0 text-left flex flex-col gap-1 justify-center items-center">
          {/* <p
            className={cn(
              ' rounded-full px-2 py-1 text-[11px] font-semibold w-fit text-center',
              item.active
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-500'
            )}
          >
            {item.active ? 'Active' : 'Inactive'}
          </p> */}

          <StatusBadge status={item.stockStatus} />

        </div>
        ),
      },

      {
        label: 'Category',
        field: 'category',
        width: '10%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => (
          <span className="block max-w-[130px] truncate text-xs">
            {item.category || '—'}
          </span>
        ),
      },
      
      {
        label: 'Added By',
        field: 'createdByUser',
        width: '10%',
        className: 'whitespace-normal break-words',
        headerClassName: 'whitespace-nowrap',
        render: (item) => (
          <span className="block text-xs font-medium text-slate-700">
            {item.createdByUser?.name || 'Admin User'}
          </span>
        ),
      },
    ],
    []
  );

  const renderActions = (item, mobile = false) => {
    const buttonClass = mobile
      ? 'flex w-full min-w-0 items-center justify-center gap-1.5 px-2 py-2 text-xs'
      : 'flex h-8 w-8 items-center justify-center p-0';

    return (
      <div
        className={cn(
          'grid grid-cols-2 gap-2',
          mobile ? 'w-full' : 'mx-auto w-fit'
        )}
      >
        <ActionButton
          title="View inventory"
          onClick={() => setSelectedItem(item)}
          className={cn(
            buttonClass,
            'border-gray-200 bg-gray-50 text-gray-700 hover:border-gray-300 hover:bg-gray-100'
          )}
        >
          <Eye size={15} />
          {mobile && <span>View</span>}
        </ActionButton>

        <ActionButton
          title="Edit inventory"
          onClick={() => setEditingItem(item)}
          className={cn(
            buttonClass,
            'border-blue-200 bg-blue-50 text-blue-700 hover:border-blue-300 hover:bg-blue-100'
          )}
        >
          <Pencil size={14} />
          {mobile && <span>Edit</span>}
        </ActionButton>

        <ActionButton
          title={item.active ? 'Deactivate' : 'Activate'}
          onClick={() => handleToggleStatus(item.id)}
          disabled={isProcessing}
          className={cn(
            buttonClass,
            item.active
              ? 'border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-300 hover:bg-rose-100'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-100'
          )}
        >
          <Power size={14} />
          {mobile && (
            <span>
              {item.active ? 'Deactivate' : 'Activate'}
            </span>
          )}
        </ActionButton>

        <ActionButton
          title="Delete inventory"
          onClick={() => setInventoryToDelete(item)}
          disabled={isDeleting}
          className={cn(
            buttonClass,
            'border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-300 hover:bg-rose-100'
              
          )}
        >
          <Trash2 size={14} />
          {mobile && <span>Delete</span>}
        </ActionButton>


      </div>
    );
  };

  const clearFilters = () => {
    setSelectedCompany('all');
    setSelectedStatus('all');
    setSearchTerm('');
    setstockStatus("all");
    goToPage(1);
  };

  return (
    <>
    <div className="min-w-0 space-y-4">

      <div className="flex w-full min-w-0 flex-col gap-3  sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
        <div className="w-full sm:w-52">
          <select
            id="inventory-company-filter"
            value={selectedCompany}
            onChange={(e) => {
              setSelectedCompany(e.target.value);
              goToPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          >
            <option value="all">All Companies</option>
            {companyOptions.map((company) => (
              <option key={company.value} value={company.value}>
                {company.label}
              </option>
            ))}
          </select>
        </div>

        <div className="w-full sm:w-40">
          <select
            id="inventory-status-filter"
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              goToPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          >
            <option value="all">All Status</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

        <div className="w-full sm:w-40">
          <select
            id="inventory-status-filter"
            value={selectedStatus}
            onChange={(e) => {
              setstockStatus(e.target.value);
              goToPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          >

            <option value="all">All Stock</option>
            <option value="lowStock">Low Stock</option>
            <option value="inStock">In Stock</option>
            <option value="outOfStock">Out Of Stock</option>
          </select>
        </div>

        {(selectedCompany !== 'all' || selectedStatus !== 'all' || stockStatus !== 'all' || requestSearch !== '') && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Clear Filters
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="inline-flex w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-brand-700 sm:w-auto"
        >
          <Plus size={17} />
          Add Inventory
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="hidden min-w-0 overflow-hidden lg:block">
        <TableComponent
          columns={columns}
          data={inventory}
          loading={loading}
          actionLabel="Actions"
          actions={(item) => renderActions(item)}
        />
      </div>


      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
        {loading ? (
          <div className="col-span-full rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
            Loading inventory items...
          </div>
        ) : inventory.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
            No inventory items found.
          </div>
        ) : (
          inventory.map((item) => (
            <article
              key={item.id}
              className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              {/* Card Header */}
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-brand-600">
                    {item.itemCode || '—'}
                  </p>
                  <h3 className="mt-1 break-words text-sm font-semibold text-slate-800">
                    {item.name || '—'}
                  </h3>
                  <div className="mt-2">
                    <span
                      className={cn(
                        'inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold',
                        companyColors[item.company] ||
                          'border-slate-200 bg-slate-50 text-slate-600'
                      )}
                    >
                      {item.company || '—'}
                    </span>
                  </div>
                </div>

                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold',
                    item.active
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  )}
                >
                  {item.active ? 'Active' : 'Inactive'}
                </span>
              </div>

              {/* All Inventory Fields */}
              <dl className="grid min-w-0 grid-cols-2 gap-2">
                <DetailField label="Category" value={item.category} />
                

                <DetailField label="Current Stock">
                  {Number(item.currentStock) ?? 0} {item.unit || ''}
                </DetailField>


                <DetailField label="Stock Status">
                  <StatusBadge status={item.stockStatus} />
                </DetailField>

                <DetailField label="Added By">
                  {item.createdByUser?.name || 'Admin User'}
                </DetailField>
              </dl>

              {/* Card Actions */}
              {renderActions(item, true)}
            </article>
          ))
        )}
      </div>

      <div className="flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <span>
          Showing{' '}
          {totalRecords
            ? (currentPage - 1) * itemsPerPage + 1
            : 0}
          {' - '}
          {Math.min(
            currentPage * itemsPerPage,
            totalRecords
          )}{' '}
          of {totalRecords}
        </span>

        {error ? null : totalPages > 0 && (
          <div className="w-full sm:w-auto">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              goToPage={goToPage}
            />
          </div>
        )}
      </div>  

    </div>

    {isAddOpen && (
        <AddInventoryModal
          onClose={() => setIsAddOpen(false)}
          onSuccess={fetchInventoryItems}
          companyOptions={companyOptions}
          categoryOptions={categoryOptions}
          groupOptions={groupOptions}
          typeOptions={typeOptions}
          unitOptions={unitOptions}
        />
    )}

    {editingItem && (
        <AddInventoryModal
          initialData={editingItem}
          onClose={() => setEditingItem(null)}
          onSuccess={fetchInventoryItems}
          companyOptions={companyOptions}
          categoryOptions={categoryOptions}
          groupOptions={groupOptions}
          typeOptions={typeOptions}
          unitOptions={unitOptions}
        />
    )}

    <ConfirmationModal
      open={Boolean(inventoryToDelete)}
      onClose={() => {
        if (!isDeleting) setInventoryToDelete(null);
      }}
      onConfirm={handleDeleteInventry}
      title="Delete Inventory"
      message={`Are you sure you want to delete "${
        inventoryToDelete?.name || 'this inventory item'
      } (${inventoryToDelete?.itemCode})" ? This action cannot be undone.`}
      confirmText="Delete"
      cancelText="Cancel"
      isLoading={isDeleting}
      variant="danger"
    />

    {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  Inventory Details
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedItem.itemCode}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-lg px-3 py-1 text-sm text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>



            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">

            <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  Status
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[10px] font-semibold',
                      selectedItem.active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    )}
                  >
                    {selectedItem.active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                 Stock Status
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-2">

                  <StatusBadge status={selectedItem.stockStatus} />
                </div>
              </div>
              {[
                ['Item Code', selectedItem.itemCode],
                ['Item Name', selectedItem.name],
                ['Price', `₹${Number(selectedItem.price || 0)}`],
                ['Current Stock', Number(selectedItem.currentStock)],
                ['HSN Code', selectedItem.hsnCode],
                ['Category', selectedItem.category],
                ['Item Group', selectedItem.itemGroup],
                ['Item Type', selectedItem.itemType],
                ['Barcode', selectedItem.barcode],
                ['Rack / Box', selectedItem.rackBox],
                ['Company', selectedItem.company],
                ['Unit', selectedItem.unit],
                ['Reorder Level', Number(selectedItem.reorderLevel)],
                ['Added By', selectedItem.createdByUser?.name ],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-lg bg-slate-50 px-3 py-2"
                >
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    {label}
                  </p>
                  <p className="mt-1 break-words text-xs font-semibold text-slate-700">
                    {value ?? '—'}
                  </p>
                </div>
              ))}

         

            </div>

            <div className="flex justify-end border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
