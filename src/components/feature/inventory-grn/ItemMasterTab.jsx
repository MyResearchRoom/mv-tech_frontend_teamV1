import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, FileSpreadsheet, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useDispatch } from 'react-redux';

import { showToast } from '@/store/slices/uiSlice';
import TableComponent from '@/components/common/tableComponent';
import Pagination from '@/components/common/Pagination';
import ConfirmationModal from '@/components/common/ConfirmationModal';
import { useSearch } from '@/context/SearchContext';
import { usePagination } from '@/hooks/usePagination';
import { cn } from '@/utils/helpers';
import { masterListService } from '@/services/masterListService';
import ItemMasterDetails from '../../../models/inventory/ItemMasterDetails';
import AddItemMasterModal from '../../../models/inventory/AddItemMasterModal';
import UploadExcelModal from '../../../models/inventory/UploadExcelModal';
import downloadItemMasterExcel from '../../../utils/downloadItemMasterExcel';

const PAGE_SIZE = 10;

const ITEM_FIELDS = [
  'productName',
  'brand',
  'hsnCode',
  'productCategory',
  'gstRate',
  'unit',
  'itemGroup',
  'itemType',
  'modelNumber',
  'labourAndInstallationCharges',
  'gstForLabourAndInstallationCharges',
];

const formatGstRate = (rate) =>
  rate === '' || rate === null || rate === undefined ? '—' : `${Number(rate)}%`;

const formatAmount = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

// Throws when the API answers with success: false.
const unwrap = (response, fallback) => {
  const payload = response?.data;
  if (payload?.success === false) throw new Error(payload.message || fallback);
  return payload;
};

// Item fields + new photo files (+ removed photo ids on edit) as multipart form data.
const toMasterListFormData = (record, originalPhotos = []) => {
  const formData = new FormData();

  ITEM_FIELDS.forEach((field) => {
    const value = record[field];
    formData.append(field, value === null || value === undefined ? '' : String(value));
  });

  const photos = Array.isArray(record.photos) ? record.photos : [];
  photos
    .filter((photo) => photo instanceof File)
    .forEach((file) => formData.append('photos', file));

  const keptPhotoIds = new Set(
    photos.filter((photo) => !(photo instanceof File) && photo?.id).map((photo) => photo.id)
  );
  const removePhotoIds = originalPhotos
    .filter((photo) => photo?.id && !keptPhotoIds.has(photo.id))
    .map((photo) => photo.id);

  if (removePhotoIds.length) {
    formData.append('removePhotoIds', JSON.stringify(removePhotoIds));
  }

  return formData;
};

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

export default function ItemMasterTab() {
  const dispatch = useDispatch();
  const { debounceSearchTerm } = useSearch();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [totalRecords, setTotalRecords] = useState(0);
  const [requestSearch, setRequestSearch] = useState(debounceSearchTerm || '');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [loadingItemId, setLoadingItemId] = useState(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const { currentPage, totalPages, goToPage, setTotalPages } = usePagination();

  // New search term -> back to page 1.
  useEffect(() => {
    if (requestSearch !== (debounceSearchTerm || '')) {
      setRequestSearch(debounceSearchTerm || '');
      goToPage(1);
    }
  }, [debounceSearchTerm, requestSearch, goToPage]);

  const fetchItems = useCallback(async () => {
    setLoading(true);

    try {
      const payload = unwrap(
        await masterListService.getAllMasterList({
          page: currentPage,
          limit: PAGE_SIZE,
          searchTerm: requestSearch,
        }),
        'Unable to load item master.'
      );

      const pagination = payload?.pagination || {};
      setItems(Array.isArray(payload?.data) ? payload.data : []);
      setTotalRecords(Number(pagination.totalRecords) || 0);
      setTotalPages(Number(pagination.totalPages) || 0);
    } catch (fetchError) {
      setItems([]);
      setTotalRecords(0);
      setTotalPages(0);
      dispatch(
        showToast({
          type: 'error',
          message: getErrorMessage(fetchError, 'Unable to load item master.'),
        })
      );
    } finally {
      setLoading(false);
    }
  }, [currentPage, requestSearch, setTotalPages, dispatch]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // e.g. after deleting the last row of the last page
  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      goToPage(totalPages);
    }
  }, [currentPage, totalPages, goToPage]);

  // The list only has photo metadata, so load the full record (with photos) for view/edit.
  const openWithDetails = async (item, open) => {
    try {
      setLoadingItemId(item.id);
      const payload = unwrap(
        await masterListService.getMasterListById(item.id),
        'Unable to load item master details.'
      );
      open(payload?.data || item);
    } catch (detailError) {
      dispatch(
        showToast({
          type: 'error',
          message: getErrorMessage(detailError, 'Unable to load item master details.'),
        })
      );
    } finally {
      setLoadingItemId(null);
    }
  };

  // Called by AddItemMasterModal. Errors are thrown back so the modal stays open and shows them.
  // The list is reloaded from the server instead of using the response data.
  const handleSave = async (record) => {
    const isUpdate = Boolean(editingItem);
    const fallback = `Unable to ${isUpdate ? 'update' : 'add'} item master.`;
    const formData = toMasterListFormData(record, isUpdate ? editingItem.photos : []);

    const payload = unwrap(
      isUpdate
        ? await masterListService.updateMasterList(editingItem.id, formData)
        : await masterListService.addMasterList(formData),
      fallback
    );

    dispatch(
      showToast({
        type: 'success',
        message:
          payload?.message || `Item master ${isUpdate ? 'updated' : 'added'} successfully.`,
      })
    );

    if (!isUpdate && currentPage !== 1) {
      goToPage(1); // the new item is first; changing page triggers the reload
    } else {
      await fetchItems();
    }
  };

  // Called by UploadExcelModal with the chosen .xlsx file. Errors are thrown back to the modal.
  const handleUploadSubmit = async (file) => {
    const payload = unwrap(
      await masterListService.bulkAddMasterList(file),
      'Unable to upload item master records.'
    );

    dispatch(
      showToast({
        type: 'success',
        message: payload?.message || 'Item master records imported successfully.',
      })
    );

    if (currentPage !== 1) {
      goToPage(1);
    } else {
      await fetchItems();
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete || isDeleting) return;

    try {
      setIsDeleting(true);
      const payload = unwrap(
        await masterListService.deleteMasterList(itemToDelete.id),
        'Unable to delete item master.'
      );
      dispatch(
        showToast({
          type: 'success',
          message: payload?.message || 'Item master deleted successfully.',
        })
      );
      setItemToDelete(null);
      await fetchItems();
    } catch (deleteError) {
      dispatch(
        showToast({
          type: 'error',
          message: getErrorMessage(deleteError, 'Unable to delete item master.'),
        })
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownloadExcel = async () => {
    try {
      setIsDownloading(true);
      await downloadItemMasterExcel();
    } catch (downloadError) {
      dispatch(
        showToast({
          type: 'error',
          message: downloadError?.message || 'Unable to download the Excel file.',
        })
      );
    } finally {
      setIsDownloading(false);
    }
  };

  // The 6 columns shown in the table; the rest are in the details view.
  const columns = useMemo(
    () => [
      {
        label: 'Product Name',
        field: 'productName',
        width: '20%',
        className: 'whitespace-normal',
        headerClassName: 'text-left whitespace-nowrap',
        render: (item) => (
          <div className="min-w-0 max-w-[260px]">
            <p className="break-words whitespace-normal text-sm font-semibold text-slate-800">
              {item.productName || '—'}
            </p>
            {item.itemCode && (
              <p className="mt-0.5 truncate text-[11px] font-medium text-brand-600">
                {item.itemCode}
              </p>
            )}
         
          </div>
        ),
      },
      {
        label: 'HSN Code',
        field: 'hsnCode',
        width: '10%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => <span className="text-xs">{item.hsnCode || '—'}</span>,
      },
      {
        label: 'Model',
        field: 'modelNumber',
        width: '10%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => <span className="text-xs">{item.modelNumber || '—'}</span>,
      },
      // {
      //   label: 'Category',
      //   field: 'productCategory',
      //   width: '16%',
      //   className: 'whitespace-nowrap',
      //   headerClassName: 'whitespace-nowrap',
      //   render: (item) => (
      //     <span className="block max-w-[150px] truncate text-xs">
      //       {item.productCategory || '—'}
      //     </span>
      //   ),
      // },
      {
        label: 'GST Rate',
        field: 'gstRate',
        width: '10%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => (
          <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
            {formatGstRate(item.gstRate)}
          </span>
        ),
      },
      {
        label: 'Labour & Inst.',
        field: 'labourAndInstallationCharges',
        width: '12%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => (
          <div className="text-xs">
            <p className="font-semibold text-slate-700">{formatAmount(item.labourAndInstallationCharges)}</p>
            <p className="text-[11px] text-slate-500">
              GST {formatGstRate(item.gstForLabourAndInstallationCharges ?? 0)}
            </p>
          </div>
        ),
      },
      {
        label: 'Unit',
        field: 'unit',
        width: '10%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => <span className="text-xs">{item.unit || '—'}</span>,
      },
      {
        label: 'Brand',
        field: 'brand',
        width: '12%',
        className: 'whitespace-nowrap',
        headerClassName: 'whitespace-nowrap',
        render: (item) => (
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            {item.brand || '—'}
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
    const isItemLoading = loadingItemId === item.id;

    return (
      <div
        className={cn(
          'grid gap-2',
          mobile ? 'w-full grid-cols-3' : 'mx-auto w-fit grid-cols-3'
        )}
      >
        <ActionButton
          title="View item master"
          onClick={() => openWithDetails(item, setSelectedItem)}
          disabled={isItemLoading}
          className={cn(
            buttonClass,
            'border-gray-200 bg-gray-50 text-gray-700 hover:border-gray-300 hover:bg-gray-100'
          )}
        >
          <Eye size={15} />
          {mobile && <span>View</span>}
        </ActionButton>

        <ActionButton
          title="Edit item master"
          onClick={() => openWithDetails(item, setEditingItem)}
          disabled={isItemLoading}
          className={cn(
            buttonClass,
            'border-blue-200 bg-blue-50 text-blue-700 hover:border-blue-300 hover:bg-blue-100'
          )}
        >
          <Pencil size={14} />
          {mobile && <span>Edit</span>}
        </ActionButton>

        <ActionButton
          title="Delete item master"
          onClick={() => setItemToDelete(item)}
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

  return (
    <>
      <div className="min-w-0 space-y-4">
        {/* Toolbar */}
        <div className="flex w-full min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={isDownloading}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-emerald-600 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700 shadow-sm transition-all hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <FileSpreadsheet size={17} />
            {isDownloading ? 'Downloading...' : 'Download Excel'}
          </button>

          <button
            type="button"
            onClick={() => setIsUploadOpen(true)}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-emerald-700 sm:w-auto"
          >
            <FileUp size={17} />
            Upload Excel
          </button>

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-brand-700 sm:w-auto"
          >
            <Plus size={17} />
            Add Item Master
          </button>
        </div>

        {/* Desktop table */}
        <div className="hidden min-w-0 overflow-hidden lg:block">
          <TableComponent
            columns={columns}
            data={items}
            loading={loading}
            actionLabel="Actions"
            actions={(item) => renderActions(item)}
          />
        </div>

        {/* Mobile / tablet cards */}
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
          {loading ? (
            <div className="col-span-full rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
              Loading item master...
            </div>
          ) : items.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
              No item master records found.
            </div>
          ) : (
            items.map((item) => (
              <article
                key={item.id}
                className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-semibold text-slate-800">
                    {item.productName || '—'}
                  </h3>
                  {item.itemCode && (
                    <p className="mt-0.5 text-[11px] font-medium text-brand-600">
                      {item.itemCode}
                    </p>
                  )}
                  {item.modelNumber && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Model: {item.modelNumber}
                    </p>
                  )}
                </div>

                <dl className="grid min-w-0 grid-cols-2 gap-2">
                  <DetailField label="HSN Code" value={item.hsnCode} />
                  <DetailField label="GST Rate" value={formatGstRate(item.gstRate)} />
                  <DetailField label="Category" value={item.productCategory} />
                  <DetailField label="Unit" value={item.unit} />
                  <DetailField label="Brand" value={item.brand} />
                  <DetailField
                    label="Labour & Installation"
                    value={formatAmount(item.labourAndInstallationCharges)}
                  />
                  <DetailField
                    label="GST on Labour"
                    value={formatGstRate(item.gstForLabourAndInstallationCharges ?? 0)}
                  />
                </dl>

                {renderActions(item, true)}
              </article>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Showing {totalRecords ? (currentPage - 1) * PAGE_SIZE + 1 : 0}
            {' - '}
            {Math.min(currentPage * PAGE_SIZE, totalRecords)} of {totalRecords}
          </span>

          {totalPages > 0 && (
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
        <AddItemMasterModal
          onClose={() => setIsAddOpen(false)}
          onSave={handleSave}
        />
      )}

      {isUploadOpen && (
        <UploadExcelModal
          onClose={() => setIsUploadOpen(false)}
          onSubmit={handleUploadSubmit}
        />
      )}

      {editingItem && (
        <AddItemMasterModal
          initialData={editingItem}
          onClose={() => setEditingItem(null)}
          onSave={handleSave}
        />
      )}

      <ItemMasterDetails
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
      />

      <ConfirmationModal
        open={Boolean(itemToDelete)}
        onClose={() => !isDeleting && setItemToDelete(null)}
        onConfirm={handleDelete}
        title="Delete Item Master"
        message={`Are you sure you want to delete "${
          itemToDelete?.productName || 'this item'
        }"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />
    </>
  );
}