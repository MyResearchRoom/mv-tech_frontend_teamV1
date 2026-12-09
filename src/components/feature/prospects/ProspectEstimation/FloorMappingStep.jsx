import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Clock3,
  Copy,
  CopyPlus,
  DoorOpen,
  Home,
  Info,
  Layers,
  Loader2,
  PackagePlus,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';

import { showToast } from '@/store/slices/uiSlice';
import { cn } from '@/utils/helpers';
import { masterListService } from '@/services/masterListService';
import {
  autoFillSameFloor,
  cloneItems,
  copyFloorToFloors,
  copyFromTower,
  copyTowerToTowers,
  countNos,
  floorCopyOptions,
  floorHasItems,
  floorReadyToCopy,
  floorMaterials,
  floorProgress,
  formatQty,
  getItem,
  isFlatConfigured,
  isFloorLevel,
  isRoomConfigured,
  isTowerComplete,
  progressStatus,
  rememberItems,
  towerCopyOptions,
  towerHasItems,
  towerReadyToCopy,
  towerSaveState,
  towerProgress,
} from '../../../../data/estimationData';

const FLOOR_TYPE_STYLES = {
  TERRACE: 'bg-violet-50 text-violet-700 border-violet-200',
  REFUGE: 'bg-amber-50 text-amber-700 border-amber-200',
  TYPICAL: 'bg-blue-50 text-blue-700 border-blue-200',
  GROUND: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PODIUM: 'bg-purple-50 text-purple-700 border-purple-200',
  BASEMENT: 'bg-slate-100 text-slate-700 border-slate-200',
  SERVICE: 'bg-cyan-50 text-cyan-700 border-cyan-200',
};

const STATUS = {
  done: { label: 'Completed', className: 'text-emerald-600', pill: 'bg-emerald-50 text-emerald-700', Icon: CheckCircle2 },
  progress: { label: 'In progress', className: 'text-amber-600', pill: 'bg-amber-50 text-amber-700', Icon: Clock3 },
  empty: { label: 'Not started', className: 'text-slate-500', pill: 'bg-slate-100 text-slate-500', Icon: CircleDashed },
};

const toTitle = (value) => value.charAt(0) + value.slice(1).toLowerCase();

const sameItems = (a, b) => {
  const key = (list) => list.map((line) => `${line.itemId}:${Number(line.qty)}`).sort().join('|');
  return key(a) === key(b);
};

// ─────────────────────────────────────────────────────────────────────────────
// Modal: pick several items from Item Master.
// ─────────────────────────────────────────────────────────────────────────────
const PICKER_PAGE_SIZE = 20;

export function ItemPickerModal({ open, existingIds, onAdd, onClose }) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Selected items by id, kept across searches and pages.
  const [selected, setSelected] = useState({});

  useEffect(() => {
    if (open) {
      setSearch('');
      setDebouncedSearch('');
      setSelected({});
    }
  }, [open]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Items from Item Master (GET /masterList/getAllMasterList). Their id is the
  // masterListId the estimation API needs. "Load more" appends the next page.
  const requestRef = useRef(0);
  const loadPage = useCallback(async (pageNo, searchTerm) => {
    const requestId = (requestRef.current += 1);
    setLoading(true);
    setError('');
    try {
      const response = await masterListService.getAllMasterList({
        page: pageNo,
        limit: PICKER_PAGE_SIZE,
        searchTerm,
      });
      const payload = response.data;
      if (payload?.success === false || !Array.isArray(payload?.data)) {
        throw new Error(payload?.message || 'Unable to load items.');
      }
      if (requestId !== requestRef.current) return; // a newer search replaced this one
      setItems((previous) => (pageNo === 1 ? payload.data : [...previous, ...payload.data]));
      setPage(pageNo);
      setTotalPages(Number(payload.pagination?.totalPages) || 0);
    } catch (loadError) {
      if (requestId !== requestRef.current) return;
      if (pageNo === 1) setItems([]);
      setError(
        loadError?.response?.data?.message || loadError?.message || 'Unable to load items.'
      );
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) loadPage(1, debouncedSearch);
  }, [open, debouncedSearch, loadPage]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectable = items.filter((item) => !existingIds.includes(item.id));
  const selectedCount = Object.keys(selected).length;
  const allSelected = selectable.length > 0 && selectable.every((item) => selected[item.id]);

  const toggle = (item) =>
    setSelected((previous) => {
      const next = { ...previous };
      if (next[item.id]) delete next[item.id];
      else next[item.id] = item;
      return next;
    });

  const toggleAll = () =>
    setSelected((previous) => {
      const next = { ...previous };
      selectable.forEach((item) => {
        if (allSelected) delete next[item.id];
        else next[item.id] = item;
      });
      return next;
    });

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-picker-title"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-brand-600">ITEM MASTER</p>
            <h2 id="item-picker-title" className="mt-1 text-lg font-semibold text-slate-900">
              Add items
            </h2>
            <p className="text-xs text-slate-500">Select one or more items, then click Add.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="border-b border-slate-200 px-5 py-3">
          <label className="relative block">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, model or brand"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
            />
          </label>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-3 py-2.5 sm:px-5">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    disabled={!selectable.length}
                    aria-label="Select all items"
                    className="h-4 w-4 rounded border-slate-300 text-brand-600"
                  />
                </th>
                <th className="px-2 py-2.5">Name / item</th>
                <th className="hidden px-2 py-2.5 sm:table-cell">Model No.</th>
                <th className="px-3 py-2.5 sm:px-5">Unit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const added = existingIds.includes(item.id);
                const checked = added || Boolean(selected[item.id]);
                return (
                  <tr
                    key={item.id}
                    onClick={() => !added && toggle(item)}
                    className={cn(added ? 'bg-slate-50' : 'cursor-pointer hover:bg-blue-50/50')}
                  >
                    <td className="px-3 py-2.5 sm:px-5">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={added}
                        onChange={() => toggle(item)}
                        onClick={(event) => event.stopPropagation()}
                        aria-label={`Select ${item.productName}`}
                        className="h-4 w-4 rounded border-slate-300 text-brand-600"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <p className={cn('font-medium', added ? 'text-slate-400' : 'text-slate-800')}>
                        {item.productName}
                        {added && <span className="ml-2 text-[11px] font-normal">· already added</span>}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {[item.itemCode, item.brand, item.productCategory].filter(Boolean).join(' · ')}
                      </p>
                    </td>
                    <td className="hidden px-2 py-2.5 text-xs text-slate-600 sm:table-cell">{item.modelNumber || '—'}</td>
                    <td className="px-3 py-2.5 text-slate-600 sm:px-5">{item.unit || '—'}</td>
                  </tr>
                );
              })}
              {!loading && !error && items.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-sm text-slate-500">
                    {debouncedSearch ? 'No items match your search.' : 'No items in Item Master yet.'}
                  </td>
                </tr>
              )}
              {error && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-sm text-red-600">
                    {error}
                    <button
                      type="button"
                      onClick={() => loadPage(1, debouncedSearch)}
                      className="ml-2 font-semibold text-brand-600 hover:underline"
                    >
                      Try again
                    </button>
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={4} className="px-5 py-6 text-center text-sm text-slate-500">
                    <Loader2 size={16} className="mr-1.5 inline animate-spin" /> Loading items…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {!loading && page < totalPages && (
            <div className="border-t border-slate-100 px-5 py-2.5 text-center">
              <button
                type="button"
                onClick={() => loadPage(page + 1, debouncedSearch)}
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                Load more items
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <p className="text-xs text-slate-500">{selectedCount} selected</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedCount}
              onClick={() => onAdd(Object.values(selected))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={15} />
              Add{selectedCount ? ` ${selectedCount} item${selectedCount > 1 ? 's' : ''}` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Items of one room or common area. Edits are a draft until Save.
// ─────────────────────────────────────────────────────────────────────────────
function SpaceItemsPanel({ title, subtitle, multiplier = 1, savedItems, onSave, onClose, onDirtyChange }) {
  const [draft, setDraft] = useState(() => cloneItems(savedItems));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState('');

  const dirty = !sameItems(draft, savedItems);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  // Keep picked demo items available to the quantities and costing steps.
  const addItems = (pickedItems) => {
    rememberItems(pickedItems);
    setDraft((previous) => [...previous, ...pickedItems.map((item) => ({ itemId: item.id, qty: 1 }))]);
    setPickerOpen(false);
    setError('');
  };

  const setQty = (itemId, value) => {
    setDraft((previous) =>
      previous.map((line) => (line.itemId === itemId ? { ...line, qty: value === '' ? '' : Math.max(Number(value), 0) } : line))
    );
    setError('');
  };

  const removeItem = (itemId) => setDraft((previous) => previous.filter((line) => line.itemId !== itemId));

  const save = () => {
    const invalid = draft.find((line) => !(Number(line.qty) > 0));
    if (invalid) {
      setError(`Enter a quantity greater than 0 for ${getItem(invalid.itemId).productName}.`);
      return;
    }
    onSave(draft.map((line) => ({ ...line, qty: Number(line.qty) })));
  };

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-300 bg-white">
      {/* Header with Add items at the top */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="min-w-0">
          <h4 className="truncate text-sm font-semibold text-slate-800">{title}</h4>
          <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-700"
          >
            <PackagePlus size={14} /> Add items
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close items panel"
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 px-4 py-3">
        {multiplier > 1 && (
          <p className="mb-2 rounded-md bg-blue-50 px-2.5 py-1.5 text-[11px] text-blue-700">
            Quantities are per area; totals are multiplied by {multiplier}.
          </p>
        )}

        {draft.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
            <Layers size={20} className="text-slate-400" />
            <p className="mt-2 text-xs font-medium text-slate-600">No items yet</p>
            <p className="mt-0.5 text-[11px] text-slate-400">Click Add items to pick from the demo catalog.</p>
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-slate-400">
              <tr>
                <th className="py-1.5 font-medium">Item</th>
                <th className="w-20 py-1.5 font-medium">Qty</th>
                <th className="w-12 py-1.5 font-medium">Unit</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {draft.map((line) => {
                const material = getItem(line.itemId);
                return (
                  <tr key={line.itemId}>
                    <td className="py-2 pr-2">
                      <p className="font-medium text-slate-700">{material.productName}</p>
                      <p className="text-[10px] text-slate-400">
                        {[material.modelNumber && `Model: ${material.modelNumber}`, material.brand].filter(Boolean).join(' · ')}
                      </p>
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={line.qty}
                        onChange={(event) => setQty(line.itemId, event.target.value)}
                        aria-label={`Quantity of ${material?.productName}`}
                        className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
                      />
                    </td>
                    <td className="py-2 text-slate-500">{material?.unit}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeItem(line.itemId)}
                        aria-label={`Remove ${material?.productName}`}
                        className="rounded-md p-1 text-red-500 transition hover:bg-red-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {error && <p className="mt-2 text-[11px] text-red-600">{error}</p>}
      </div>

      {/* Save at the end */}
      <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
        <p className={cn('text-[11px]', dirty ? 'font-medium text-amber-600' : 'text-slate-500')}>
          {dirty ? 'Unsaved changes' : savedItems.length ? 'Saved' : 'Nothing saved yet'}
        </p>
        <button
          type="button"
          onClick={save}
          disabled={!dirty}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Save size={14} /> Save
        </button>
      </div>

      <ItemPickerModal
        open={pickerOpen}
        existingIds={draft.map((line) => line.itemId)}
        onAdd={addItems}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Modal: pick the floors (floor copy) or towers (tower copy) to copy into.
// request = { eyebrow, title, subtitle, emptyText, options: [{ id, label, detail, warning, checked }] }
// ─────────────────────────────────────────────────────────────────────────────
function CopyTargetsModal({ request, onConfirm, onClose }) {
  const [checked, setChecked] = useState([]);

  useEffect(() => {
    if (request) {
      setChecked(request.options.filter((option) => option.checked).map((option) => option.id));
    }
  }, [request]);

  useEffect(() => {
    if (!request) return undefined;
    const handleKey = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [request, onClose]);

  if (!request) return null;

  const { options } = request;
  const allChecked = options.length > 0 && checked.length === options.length;
  // Copying replaces what the picked targets have; ask first if any already have items.
  const confirmCopy = () => {
    const withItems = options.filter((option) => checked.includes(option.id) && option.hasItems).map((option) => option.label);
    if (withItems.length && !window.confirm(`${withItems.join(', ')} already ${withItems.length > 1 ? 'have' : 'has'} items. Replace them?`)) return;
    onConfirm(checked);
  };

  const toggle = (id) =>
    setChecked((previous) => (previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id]));

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-targets-title"
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-brand-600">{request.eyebrow}</p>
            <h2 id="copy-targets-title" className="mt-1 text-lg font-semibold text-slate-900">
              {request.title}
            </h2>
            <p className="text-xs text-slate-500">{request.subtitle}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50">
            <X size={16} />
          </button>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {options.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-3 py-8 text-center text-xs text-slate-500">{request.emptyText}</p>
          ) : (
            <>
              <label className="mb-2 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={() => setChecked(allChecked ? [] : options.map((option) => option.id))}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                Select all
              </label>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {options.map((option) => (
                  <label key={option.id} className="flex cursor-pointer items-start gap-2.5 px-3 py-2.5 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={checked.includes(option.id)}
                      onChange={() => toggle(option.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-slate-800">{option.label}</span>
                      {option.detail && <span className="block text-[11px] text-emerald-700">{option.detail}</span>}
                      {option.warning && <span className="block text-[11px] text-amber-700">{option.warning}</span>}
                    </span>
                  </label>
                ))}
              </div>

            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <p className="text-xs text-slate-500">{checked.length} selected</p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button
              type="button"
              disabled={!checked.length}
              onClick={confirmCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Copy size={15} /> Copy to {checked.length}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Modal: pick an already estimated tower to copy its saved configuration from.
// sources = [{ estimationId, name, code, version, status }]
// ─────────────────────────────────────────────────────────────────────────────
const SOURCE_STATUS = {
  DRAFT: 'bg-amber-50 text-amber-700 border-amber-200',
  SENT: 'bg-blue-50 text-blue-700 border-blue-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
};

function CopySourceModal({ open, sources, loadingId, error, onPick, onClose }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event) => event.key === 'Escape' && !loadingId && onClose();
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, loadingId, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loadingId) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-source-title"
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-4 py-4 sm:px-5">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-brand-600">COPY FROM ESTIMATED TOWER</p>
            <h2 id="copy-source-title" className="mt-1 text-lg font-semibold text-slate-900">
              Pick a source tower
            </h2>
            <p className="text-xs text-slate-500">
              Its saved items are loaded and copied into flats of the same type. Nothing is saved until you click Save.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(loadingId)}
            aria-label="Close"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="thin-scroll min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3 sm:px-5">
          {sources.map((source) => {
            const busy = loadingId === source.estimationId;
            return (
              <button
                key={source.estimationId}
                type="button"
                onClick={() => onPick(source)}
                disabled={Boolean(loadingId)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed',
                  busy ? 'border-brand-500 bg-blue-50 ring-1 ring-blue-100' : 'border-slate-200 hover:border-brand-300 hover:bg-blue-50/40 disabled:opacity-60'
                )}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <Building2 size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-800">{source.name}</span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {[source.code, source.version ? `v${source.version}` : ''].filter(Boolean).join(' · ') || 'Saved estimation'}
                  </span>
                </span>
                {source.status && (
                  <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold', SOURCE_STATUS[source.status] || 'border-slate-200 bg-slate-50 text-slate-600')}>
                    {toTitle(source.status)}
                  </span>
                )}
                {busy ? <Loader2 size={16} className="shrink-0 animate-spin text-brand-600" /> : <ChevronRight size={16} className="shrink-0 text-slate-400" />}
              </button>
            );
          })}
          {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(loadingId)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// Toast text for a copy report.
const copySummary = (report) => {
  const parts = [];
  if (report.flats) parts.push(`${report.flats} flat(s)`);
  if (report.floors) parts.push(`${report.floors} floor(s)`);
  const done = parts.length ? `Copied to ${parts.join(' and ')}.` : 'Nothing matched in the selected targets.';
  const noSource = report.noSource.length ? ` No matching flat type for: ${report.noSource.join(', ')} — add these yourself.` : '';
  return { message: done + noSource, ok: parts.length > 0 };
};

const floorTitle = (floor) => `${toTitle(floor.type)} ${floor.label}`;

// ─────────────────────────────────────────────────────────────────────────────
// Expanded floor. Floors with flats: flats → rooms. Floors without flats
// (Ground, Podium, Basement…): items on the floor itself. Common areas tab only
// when the prospect has them.
// ─────────────────────────────────────────────────────────────────────────────
function FloorDetails({ estimation, onChange, tower, floor, updateFloor, notify }) {
  const floorLevel = isFloorLevel(floor);
  const hasCommonAreas = floor.commonAreas.length > 0;
  const [tab, setTab] = useState('main');
  const [selectedFlatId, setSelectedFlatId] = useState(floor.flats[0]?.id || null);
  const [target, setTarget] = useState(null); // { kind: 'room', flatId, id } | { kind: 'area', id }
  const [copyRequest, setCopyRequest] = useState(null);
  const dirtyRef = useRef(false);

  const selectedFlat = floor.flats.find((flat) => flat.id === selectedFlatId) || floor.flats[0];
  const activeTab = tab === 'common' && !hasCommonAreas ? 'main' : tab;

  // Ask before leaving a room or area with unsaved items.
  const confirmLeave = () => !dirtyRef.current || window.confirm('You have unsaved items for this space. Discard them?');

  const openTarget = (next) => {
    if (target?.id === next?.id || !confirmLeave()) return;
    setTarget(next);
  };

  const updateArea = (areaId, updater) =>
    updateFloor(floor.id, (current) => ({
      ...current,
      commonAreas: current.commonAreas.map((area) => (area.id === areaId ? updater(area) : area)),
    }));

  // Saving a room; once its flat is fully configured, other flats of the same
  // type on this floor are filled automatically (their empty rooms only).
  const saveRoom = (flat, room, items) => {
    const updatedFlat = { ...flat, rooms: flat.rooms.map((r) => (r.id === room.id ? { ...r, items } : r)) };
    let next = {
      ...estimation,
      towers: estimation.towers.map((t) =>
        t.id !== tower.id
          ? t
          : {
              ...t,
              floors: t.floors.map((f) => (f.id !== floor.id ? f : { ...f, flats: f.flats.map((x) => (x.id === flat.id ? updatedFlat : x)) })),
            }
      ),
    };

    let message = `Items saved for ${room.name}, flat ${flat.number}.`;
    if (isFlatConfigured(updatedFlat)) {
      const { estimation: filled, report } = autoFillSameFloor(next, tower.id, floor.id, updatedFlat);
      next = filled;
      if (report.flats) message += ` Also added to ${report.flats} other ${flat.typeName} flat(s) on this floor.`;
    }
    onChange(next);
    notify(message);
  };

  const openFloorCopy = () => {
    if (dirtyRef.current) {
      notify('Save the open items first, then copy.', 'error');
      return;
    }
    const options = floorCopyOptions(tower, floor).map(({ floor: f, report }) => ({
      id: f.id,
      label: floorLevel ? floorTitle(f) : `Floor ${f.label}`,
      detail: report.flats ? `${report.flats} flat(s) will get items` : report.floors ? 'Floor items' : '',
      warning: report.noSource.length ? `No source for: ${report.noSource.join(', ')}` : '',
      checked: f.type === floor.type,
      hasItems: floorHasItems(f),
    }));
    setCopyRequest({
      eyebrow: 'FLOOR COPY',
      title: `Copy ${floorLevel ? floorTitle(floor) : `Floor ${floor.label}`} to other floors`,
      subtitle: floorLevel
        ? `Its items go to other ${toTitle(floor.type).toLowerCase()} floors of ${tower.name}.`
        : `Each flat type here (1 BHK, 2 BHK…) is copied to the same flat type on the floors you pick.`,
      emptyText: floorLevel
        ? `No other ${toTitle(floor.type).toLowerCase()} floors in ${tower.name}.`
        : `No other floors in ${tower.name} have these flat types.`,
      options,
    });
  };

  const runFloorCopy = (floorIds) => {
    const { estimation: next, report } = copyFloorToFloors(estimation, tower.id, floor.id, floorIds);
    onChange(next);
    setCopyRequest(null);
    const { message, ok } = copySummary(report);
    notify(message, ok ? 'success' : 'error');
  };

  const handleDirtyChange = useCallback((value) => {
    dirtyRef.current = value;
  }, []);

  // Right-hand items panel.
  let panel = null;
  if (activeTab === 'main' && floorLevel) {
    panel = (
      <SpaceItemsPanel
        key={floor.id}
        title={`${floorTitle(floor)} · items`}
        subtitle={`${tower.name} · saved against this floor`}
        savedItems={floor.items}
        onDirtyChange={handleDirtyChange}
        onSave={(items) => {
          updateFloor(floor.id, (current) => ({ ...current, items }));
          notify(`Items saved for ${floorTitle(floor)}.`);
        }}
      />
    );
  } else if (target?.kind === 'room') {
    const flat = floor.flats.find((f) => f.id === target.flatId);
    const room = flat?.rooms.find((r) => r.id === target.id);
    if (flat && room) {
      panel = (
        <SpaceItemsPanel
          key={room.id}
          title={`${room.name} · flat ${flat.number}`}
          subtitle={`${flat.typeName} · Floor ${floor.label}, ${tower.name}`}
          savedItems={room.items}
          onDirtyChange={handleDirtyChange}
          onSave={(items) => saveRoom(flat, room, items)}
          onClose={() => confirmLeave() && setTarget(null)}
        />
      );
    }
  } else if (target?.kind === 'area') {
    const area = floor.commonAreas.find((a) => a.id === target.id);
    if (area) {
      panel = (
        <SpaceItemsPanel
          key={area.id}
          title={`${area.name}${area.count > 1 ? ` ×${area.count}` : ''} · Floor ${floor.label}`}
          subtitle={`Common area · ${tower.name}`}
          multiplier={area.count}
          savedItems={area.items}
          onDirtyChange={handleDirtyChange}
          onSave={(items) => {
            updateArea(area.id, (current) => ({ ...current, items }));
            notify(`Items saved for ${area.name}, Floor ${floor.label}.`);
          }}
          onClose={() => confirmLeave() && setTarget(null)}
        />
      );
    }
  }

  const tabClass = (active) =>
    cn(
      'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-xs font-semibold transition',
      active ? 'border-brand-600 text-brand-600' : 'border-transparent text-slate-500 hover:text-slate-700'
    );

  const switchTab = (next) => {
    if (next === activeTab || !confirmLeave()) return;
    setTab(next);
    setTarget(null);
  };

  // Enabled once a flat is fully configured (and none is half done), or once a
  // floor without flats has its items saved.
  const canCopyFloor = floorReadyToCopy(floor);
  const copyFloorHint = floorLevel ? 'Save items for this floor first' : 'Add items to every room of a flat first';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-slate-200">
        <div className="flex min-w-0 max-w-full overflow-x-auto">
          <button type="button" className={tabClass(activeTab === 'main')} onClick={() => switchTab('main')}>
            {floorLevel ? (
              <>
                <Layers size={14} /> {floorTitle(floor)}
              </>
            ) : (
              <>
                <Home size={14} /> Flats ({floor.flats.length})
              </>
            )}
          </button>
          {hasCommonAreas && (
            <button type="button" className={tabClass(activeTab === 'common')} onClick={() => switchTab('common')}>
              <DoorOpen size={14} /> Common areas ({floor.commonAreas.length})
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={openFloorCopy}
          disabled={!canCopyFloor}
          title={canCopyFloor ? undefined : copyFloorHint}
          className="mb-1.5 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-brand-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-white disabled:text-slate-400"
        >
          <Copy size={12} /> Copy floor
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="min-w-0">
          {activeTab === 'main' && floorLevel && (
            <>
              <p className="mb-2 text-[11px] font-medium text-slate-500">
                {floorTitle(floor)} has no flats · its items are saved against the floor
              </p>
              <div
                className={cn(
                  'relative rounded-lg border p-3',
                  isRoomConfigured(floor) ? 'border-emerald-300 bg-white' : 'border-brand-500 bg-blue-50 ring-1 ring-blue-100'
                )}
              >
                {isRoomConfigured(floor) && <CheckCircle2 size={16} className="absolute right-2 top-2 text-emerald-600" aria-label="Configured" />}
                <p className="pr-6 text-xs font-semibold text-slate-800">{floorTitle(floor)}</p>
                <p className={cn('mt-0.5 text-[11px]', isRoomConfigured(floor) ? 'text-emerald-600' : 'text-slate-500')}>
                  {isRoomConfigured(floor) ? `${floor.items.length} item(s) saved` : 'No items yet · use Add items'}
                </p>
                {isRoomConfigured(floor) && (
                  <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                    {floor.items.map((line) => (
                      <li key={line.itemId} className="flex justify-between gap-2 text-[11px] text-slate-600">
                        <span className="truncate">{getItem(line.itemId).productName}</span>
                        <span className="shrink-0 font-medium">
                          {formatQty(line.qty)} {getItem(line.itemId).unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-500">
                <Info size={13} className="mt-px shrink-0" />
                After saving, use Copy floor for other {toTitle(floor.type).toLowerCase()} floors, or Copy tower for the other towers.
              </p>
            </>
          )}

          {activeTab === 'main' && !floorLevel && selectedFlat && (
            <>
              <p className="mb-2 text-[11px] font-medium text-slate-500">Flats on Floor {floor.label}</p>
              <div className="mb-4 flex flex-wrap gap-2">
                {floor.flats.map((flat) => {
                  const done = isFlatConfigured(flat);
                  const started = !done && flat.rooms.some(isRoomConfigured);
                  return (
                    <button
                      key={flat.id}
                      type="button"
                      onClick={() => {
                        if (flat.id === selectedFlat.id || !confirmLeave()) return;
                        setSelectedFlatId(flat.id);
                        setTarget(null);
                      }}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition',
                        flat.id === selectedFlat.id
                          ? 'border-brand-500 bg-blue-50 text-brand-700 ring-1 ring-blue-100'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      {flat.number} · {flat.typeName}
                      {done && <CheckCircle2 size={13} className="text-emerald-600" aria-label="Configured" />}
                      {started && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="Some rooms still need items" />}
                    </button>
                  );
                })}
              </div>

              <p className="mb-2 text-[11px] font-medium text-slate-500">
                Rooms in flat {selectedFlat.number} ({selectedFlat.typeName}) · click a room to add items
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {selectedFlat.rooms.map((room) => {
                  const active = target?.id === room.id;
                  const done = isRoomConfigured(room);
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => openTarget({ kind: 'room', flatId: selectedFlat.id, id: room.id })}
                      className={cn(
                        'relative rounded-lg border p-2.5 text-left transition',
                        active
                          ? 'border-brand-500 bg-blue-50 ring-1 ring-blue-100'
                          : done
                            ? 'border-emerald-300 bg-white hover:border-emerald-400'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                      )}
                    >
                      {done && <CheckCircle2 size={16} className="absolute right-2 top-2 text-emerald-600" aria-label="Configured" />}
                      <p className="pr-6 text-xs font-semibold text-slate-800">{room.name}</p>
                      <p className={cn('mt-0.5 text-[11px]', done ? 'text-emerald-600' : 'text-slate-500')}>
                        {done ? `${room.items.length} item(s) saved` : 'No items yet'}
                      </p>
                    </button>
                  );
                })}
              </div>

              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-500">
                <Info size={13} className="mt-px shrink-0" />
                Once every room of a flat has items, other {selectedFlat.typeName} flats on this floor get them automatically. Use Copy
                floor for other floors.
              </p>
            </>
          )}

          {activeTab === 'common' && (
            <>
              <p className="mb-2 text-[11px] font-medium text-slate-500">Common areas on Floor {floor.label} · click an area to add items</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {floor.commonAreas.map((area) => {
                  const active = target?.id === area.id;
                  const done = isRoomConfigured(area);
                  return (
                    <button
                      key={area.id}
                      type="button"
                      onClick={() => openTarget({ kind: 'area', id: area.id })}
                      className={cn(
                        'relative rounded-lg border p-2.5 text-left transition',
                        active
                          ? 'border-brand-500 bg-blue-50 ring-1 ring-blue-100'
                          : done
                            ? 'border-emerald-300 hover:border-emerald-400'
                            : 'border-slate-200 hover:border-slate-300'
                      )}
                    >
                      {done && <CheckCircle2 size={16} className="absolute right-2 top-2 text-emerald-600" aria-label="Configured" />}
                      <p className="truncate pr-6 text-xs font-semibold text-slate-800">
                        {area.name}
                        {area.count > 1 ? ` ×${area.count}` : ''}
                      </p>
                      <p className={cn('mt-0.5 text-[11px]', done ? 'text-emerald-600' : 'text-slate-500')}>
                        {done ? `${area.items.length} item(s) saved` : 'No items yet'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="min-w-0">
          {panel || (
            <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center">
              <Layers size={22} className="text-slate-400" />
              <p className="mt-2 text-xs font-medium text-slate-600">Select a {activeTab === 'main' ? 'room' : 'common area'} to add its items</p>
              <p className="mt-1 text-[11px] text-slate-400">Items are picked from the demo catalog.</p>
            </div>
          )}
        </div>
      </div>

      <CopyTargetsModal request={copyRequest} onConfirm={runFloorCopy} onClose={() => setCopyRequest(null)} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Floor mapping step
// ─────────────────────────────────────────────────────────────────────────────
// onSaveTower(tower) saves one tower (InternalEstimationTab owns the API call);
// savingTowerId is the tower being saved right now.
// copySources: towers that already have a saved estimation ([{ estimationId, name, code, version, status }]);
// onLoadCopySource(source) loads one of them (GET /getById) as a workspace tower to copy from.
export default function FloorMappingStep({ estimation, onChange, onSaveTower, savingTowerId, copySources = [], onLoadCopySource }) {
  const dispatch = useDispatch();
  const scrollRef = useRef(null);
  const [towerId, setTowerId] = useState(estimation.towers[0]?.id);
  const [expandedFloorId, setExpandedFloorId] = useState(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
  const [towerCopyRequest, setTowerCopyRequest] = useState(null);
  // Copy from an already estimated tower: source picker, then the usual target picker.
  const [sourcePickerOpen, setSourcePickerOpen] = useState(false);
  const [sourceLoadingId, setSourceLoadingId] = useState(null);
  const [sourceError, setSourceError] = useState('');
  const [savedCopy, setSavedCopy] = useState(null); // { source, sourceTower, request }

  const tower = estimation.towers.find((item) => item.id === towerId) || estimation.towers[0];
  const notify = (message, type = 'success') => dispatch(showToast({ type, message }));

  useEffect(() => {
    if (tower && tower.id !== towerId) setTowerId(tower.id);
  }, [tower, towerId]);

  // Enable the arrows only when there is more to scroll.
  const updateScrollState = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScroll({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [estimation.towers.length]);

  const scrollTowers = (direction) => scrollRef.current?.scrollBy({ left: direction * 260, behavior: 'smooth' });

  if (!tower) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
        <Building2 size={24} className="mx-auto text-slate-400" />
        <p className="mt-2 text-sm font-medium text-slate-700">No towers on this prospect yet</p>
        <p className="mt-1 text-xs text-slate-500">Add towers and floors in Project Details to start the estimation.</p>
      </div>
    );
  }

  const updateTower = (updater) =>
    onChange((previous) => ({ ...previous, towers: previous.towers.map((t) => (t.id === tower.id ? updater(t) : t)) }));

  const updateFloor = (floorId, updater) =>
    updateTower((current) => ({ ...current, floors: current.floors.map((floor) => (floor.id === floorId ? updater(floor) : floor)) }));

  // Save button state for the selected tower.
  const towerComplete = isTowerComplete(tower);
  const saveState = towerSaveState(estimation, tower);
  const savingThisTower = savingTowerId === tower.id;
  const canSaveTower = towerComplete && saveState !== 'saved' && !savingTowerId;
  const towerProgressNow = towerProgress(tower);
  const towerSaveStatus = !towerComplete
    ? { text: `${towerProgressNow.done} / ${towerProgressNow.total} spaces have items · finish ${tower.name} to save it`, className: 'text-slate-500' }
    : saveState === 'saved'
      ? { text: `${tower.name} is saved`, className: 'font-semibold text-emerald-700' }
      : saveState === 'changed'
        ? { text: `${tower.name} changed since it was saved · save again`, className: 'font-semibold text-amber-700' }
        : { text: `${tower.name} is complete · ready to save`, className: 'font-semibold text-emerald-700' };

  // Tower copy: this tower's configuration goes to the other towers, flat type to
  // flat type, and P1 → P1 / G → G for floors without flats.
  const openTowerCopy = () => {
    const options = towerCopyOptions(estimation, tower).map(({ tower: t, report, filled }) => ({
      id: t.id,
      label: t.name,
      detail: filled ? [report.flats && `${report.flats} flat(s)`, report.floors && `${report.floors} floor(s)`].filter(Boolean).join(' · ') + ' will get items' : '',
      warning: report.noSource.length
        ? `No matching flat type for ${report.noSource.length} flat(s): ${report.noSource.slice(0, 4).join(', ')}${report.noSource.length > 4 ? '…' : ''}`
        : filled
          ? ''
          : 'Nothing in this tower matches',
      checked: filled > 0,
      hasItems: towerHasItems(t),
    }));
    setTowerCopyRequest({
      eyebrow: 'TOWER COPY',
      title: `Copy ${tower.name} to other towers`,
      subtitle: 'Flats get items from the same flat type; Ground, Podium and Basement floors from the same floor (P1 → P1).',
      emptyText: 'There are no other towers on this prospect.',
      options,
    });
  };

  // Loads the picked tower's saved estimation, then asks which towers get its configuration
  // (the selected tower is ticked). Copying only changes the screen; Save sends it later.
  const pickCopySource = async (source) => {
    setSourceLoadingId(source.estimationId);
    setSourceError('');
    try {
      const sourceTower = await onLoadCopySource(source);
      const options = towerCopyOptions(estimation, sourceTower).map(({ tower: t, report, filled }) => ({
        id: t.id,
        label: t.name,
        detail: filled
          ? [report.flats && `${report.flats} flat(s)`, report.floors && `${report.floors} floor(s)`].filter(Boolean).join(' · ') + ' will get items'
          : '',
        warning: report.noSource.length
          ? `No matching flat type in ${source.name} for ${report.noSource.length} flat(s): ${report.noSource.slice(0, 4).join(', ')}${report.noSource.length > 4 ? '…' : ''}`
          : filled
            ? ''
            : `Nothing in this tower matches ${source.name}`,
        checked: t.id === tower.id && filled > 0,
        hasItems: towerHasItems(t),
      }));
      setSourcePickerOpen(false);
      setSavedCopy({
        source,
        sourceTower,
        request: {
          eyebrow: `COPY FROM ${source.name.toUpperCase()}`,
          title: `Copy ${source.name} configuration`,
          subtitle: `Flats get the items of the same flat type in ${source.name}${source.code ? ` (${source.code})` : ''}; Ground, Podium and Basement floors the same floor. Review, then save each tower.`,
          emptyText: 'There are no towers to copy into.',
          options,
        },
      });
    } catch (loadError) {
      setSourceError(loadError?.message || `Unable to load ${source.name}.`);
    } finally {
      setSourceLoadingId(null);
    }
  };

  const runSavedCopy = (towerIds) => {
    const { estimation: next, report } = copyFromTower(estimation, savedCopy.sourceTower, towerIds);
    onChange(next);
    const { message, ok } = copySummary(report);
    notify(ok ? `${message} Review the items, then save the tower.` : message, ok ? 'success' : 'error');
    setSavedCopy(null);
  };

  const runTowerCopy = (towerIds) => {
    const { estimation: next, report } = copyTowerToTowers(estimation, tower.id, towerIds);
    onChange(next);
    setTowerCopyRequest(null);
    const { message, ok } = copySummary(report);
    notify(message, ok ? 'success' : 'error');
  };

  const arrowClass =
    'flex h-8 w-8 items-center justify-center rounded-lg border border-brand-200 bg-blue-50 text-brand-600 shadow-sm transition hover:bg-brand-600 hover:text-white disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-white disabled:text-slate-300 disabled:shadow-none';

  return (
    <div className="space-y-4">
      {/* Tower cards */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-800">Towers</h3>
            <p className="text-[11px] text-slate-500">
              Use the arrows to see more towers
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => scrollTowers(-1)} disabled={!canScroll.left} aria-label="Previous towers" className={arrowClass}>
              <ChevronLeft size={17} />
            </button>
            <button type="button" onClick={() => scrollTowers(1)} disabled={!canScroll.right} aria-label="Next towers" className={arrowClass}>
              <ChevronRight size={17} />
            </button>
          </div>
        </div>

        {/* No visible scrollbar: the arrows scroll the row */}
        <div
          ref={scrollRef}
          onScroll={updateScrollState}
          className="flex gap-3 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {estimation.towers.map((t) => {
            const status = STATUS[progressStatus(towerProgress(t))];
            const active = t.id === tower.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTowerId(t.id);
                  setExpandedFloorId(null);
                }}
                aria-pressed={active}
                className={cn(
                  'w-48 shrink-0 rounded-xl border p-3 text-left transition sm:w-56',
                  active ? 'border-brand-500 bg-blue-50 ring-1 ring-blue-100' : 'border-slate-200 bg-white hover:border-slate-300'
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                      active ? 'bg-white text-brand-600' : 'bg-slate-50 text-slate-500'
                    )}
                  >
                    <Building2 size={18} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{t.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {t.floors.length} floors{t.occupancy ? ` · ${t.occupancy}` : ''}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className={cn('inline-flex items-center gap-1 text-[11px] font-semibold', status.className)}>
                    <status.Icon size={13} /> {status.label}
                  </p>
                  {towerSaveState(estimation, t) === 'saved' && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Saved</span>
                  )}
                  {towerSaveState(estimation, t) === 'changed' && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Not saved</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Save the selected tower: same button, its name follows the selected tower */}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-3">
          {copySources.length > 0 && onLoadCopySource && (
            <button
              type="button"
              onClick={() => {
                setSourceError('');
                setSourcePickerOpen(true);
              }}
              disabled={Boolean(savingTowerId)}
              title="Copy the saved flat / floor configuration of an already estimated tower"
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-brand-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 sm:mr-auto"
            >
              <CopyPlus size={14} /> Copy from estimated tower
            </button>
          )}
          <p className={cn('text-[11px]', towerSaveStatus.className)}>{towerSaveStatus.text}</p>
          <button
            type="button"
            onClick={() => onSaveTower?.(tower)}
            disabled={!canSaveTower}
            title={towerComplete ? undefined : `Add items to every room and floor of ${tower.name} first`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingThisTower ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {savingThisTower ? `Saving ${tower.name}…` : `Save ${tower.name}`}
          </button>
        </div>
      </section>

      {/* Floors of the selected tower */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-800">{tower.name} · floors</h3>
            <p className="text-[11px] text-slate-500">
              Expand a floor to add items to its rooms, or to the floor itself for Ground, Podium and Basement.
            </p>
          </div>
          {estimation.towers.length > 1 && (
            <button
              type="button"
              onClick={openTowerCopy}
              disabled={!towerReadyToCopy(tower)}
              title={towerReadyToCopy(tower) ? undefined : `Finish at least one flat or floor in ${tower.name} first (no half-done flats)`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400"
            >
              <Building2 size={14} /> Copy tower
            </button>
          )}
        </div>

        {tower.floors.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">This tower has no floors in Project Details yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs md:min-w-[760px]">
              <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="w-9 px-2 py-2.5 sm:w-12 sm:px-4" />
                  <th className="px-2 py-2.5">Floor</th>
                  <th className="hidden px-2 py-2.5 md:table-cell">Floor type</th>
                  <th className="hidden px-2 py-2.5 md:table-cell">Flats</th>
                  <th className="px-2 py-2.5">Spaces with items</th>
                  <th className="hidden px-2 py-2.5 md:table-cell">Devices (Nos)</th>
                  <th className="px-2 py-2.5 sm:px-4">Status</th>
                </tr>
              </thead>
              <tbody>
                {tower.floors.map((floor) => {
                  const expanded = expandedFloorId === floor.id;
                  const progress = floorProgress(floor);
                  const status = STATUS[progressStatus(progress)];
                  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

                  return (
                    <FloorRows
                      key={floor.id}
                      expanded={expanded}
                      onToggle={() => setExpandedFloorId(expanded ? null : floor.id)}
                      cells={
                        <>
                          <td className="px-2 py-2.5 text-sm font-semibold text-slate-800">{floor.label}</td>
                          <td className="hidden px-2 py-2.5 md:table-cell">
                            <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-semibold', FLOOR_TYPE_STYLES[floor.type] || FLOOR_TYPE_STYLES.BASEMENT)}>
                              {toTitle(floor.type)}
                            </span>
                          </td>
                          <td className="hidden px-2 py-2.5 text-slate-700 md:table-cell">{isFloorLevel(floor) ? '—' : floor.flats.length}</td>
                          <td className="px-2 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-100 sm:w-20">
                                <div className="h-full rounded-full bg-brand-600" style={{ width: `${percent}%` }} />
                              </div>
                              <span className="text-slate-600">
                                {progress.done} / {progress.total}
                              </span>
                            </div>
                          </td>
                          <td className="hidden px-2 py-2.5 text-slate-700 md:table-cell">{formatQty(countNos(floorMaterials(floor)))}</td>
                          <td className="px-2 py-2.5 sm:px-4">
                            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold', status.pill)}>
                              <status.Icon size={12} /> {status.label}
                            </span>
                          </td>
                        </>
                      }
                    >
                      <FloorDetails
                        key={floor.id}
                        estimation={estimation}
                        onChange={onChange}
                        tower={tower}
                        floor={floor}
                        updateFloor={updateFloor}
                        notify={notify}
                      />
                    </FloorRows>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CopyTargetsModal request={towerCopyRequest} onConfirm={runTowerCopy} onClose={() => setTowerCopyRequest(null)} />
      <CopySourceModal
        open={sourcePickerOpen}
        sources={copySources}
        loadingId={sourceLoadingId}
        error={sourceError}
        onPick={pickCopySource}
        onClose={() => setSourcePickerOpen(false)}
      />
      <CopyTargetsModal request={savedCopy?.request || null} onConfirm={runSavedCopy} onClose={() => setSavedCopy(null)} />

    </div>
  );
}

function FloorRows({ expanded, onToggle, cells, children }) {
  return (
    <>
      <tr
        onClick={onToggle}
        className={cn('cursor-pointer border-b border-slate-100 transition', expanded ? 'bg-blue-50/60' : 'hover:bg-slate-50')}
      >
        <td className="px-2 py-2.5 sm:px-4">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggle();
            }}
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse floor' : 'Expand floor'}
            className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100"
          >
            <ChevronDown size={15} className={cn('transition-transform', !expanded && '-rotate-90')} />
          </button>
        </td>
        {cells}
      </tr>

      {expanded && (
        <tr className="border-b border-slate-100 bg-slate-50/60">
          <td colSpan={7} className="px-2 py-3 sm:px-4">
            {children}
          </td>
        </tr>
      )}
    </>
  );
}