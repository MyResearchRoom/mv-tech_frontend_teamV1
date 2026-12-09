import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';

import { useDispatch } from 'react-redux';

import { cn } from '@/utils/helpers';
// Your shared "+ Add more" link. Adjust this path to where AddMoreButton.jsx lives.
import AddMoreButton from '@/components/common/AddMoreButton';
import FormManagedSelect from '@/components/common/FormManagedSelect';
import ConfirmationModal from '@/components/common/ConfirmationModal';
// Common add / rename modal for master dropdown values (POST /masterDropdown/add, PUT /masterDropdown/edit/:id).
import MasterOptionModal from '@/models/AddOptionModal';
import { showToast } from '@/store/slices/uiSlice';
import { deleteMasterOption } from '@/utils/deleteMasterOption';
import { renameMasterOption } from '@/utils/renameMasterOption';
import { Card, inputClass } from '../ProspectEstimation/EstimationShared';


// Backend period units → labels.
export const PERIOD_UNIT_LABELS = { DAYS: 'Days', WEEKS: 'Weeks', MONTHS: 'Months', YEARS: 'Years' };

// Default "Warranty starts from" option of a new quotation (matched by name, else the first option).
const DEFAULT_WARRANTY_START_NAME = 'date of handover';
const WARRANTY_START_TYPE_CODE = 'WARRANTY_STARTS_FROM';
const WARRANTY_START_LABEL = 'Warranty Starts From';

const DEFAULT_TERMS = [
  'Installation is subject to site readiness.',
  'Additional work outside the agreed BOQ shall be charged separately after approval.',
  'Payment shall be made according to the agreed milestones.',
];

const DEFAULT_MILESTONES = [
  { id: 'm1', name: 'Advance with purchase order', percent: 30 },
  { id: 'm2', name: 'On delivery of material at site', percent: 40 },
  { id: 'm3', name: 'On testing & commissioning', percent: 30 },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15';
const errorFieldClass = 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15';

const formatINR = (value) =>
  '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const toISODate = (date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const addDays = (iso, days) => {
  const date = new Date(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
};

const round2 = (value) => Math.round(value * 100) / 100;
const newId = () => `m${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

// "1. Foo\n2. Bar" ⇄ ['Foo', 'Bar']
const termsToText = (terms) => terms.map((term, index) => `${index + 1}. ${term}`).join('\n');
const textToTerms = (text) =>
  text
    .split('\n')
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);

const text = (value) => (value === null || value === undefined ? '' : String(value));
// '' → null, '12' → 12 (the backend takes whole numbers or null)
const intOrNull = (value) => (String(value ?? '').trim() === '' ? null : Math.round(Number(value)));

// New quotation: defaults. Edit: the saved quotation (GET /quotation/getById shape).
const buildInitialForm = (initial) => {
  if (initial) {
    const delivery = initial.delivery || {};
    return {
      towerId: text(initial.tower?.id),
      quotationDate: text(initial.quotationDate).slice(0, 10),
      title: text(initial.title),
      boqId: text(initial.estimation?.id),
      validUntil: text(initial.validUntil).slice(0, 10),
      milestones: (initial.paymentTerms || []).map((term) => ({
        id: `m${term.id ?? newId()}`,
        name: term.milestoneName,
        percent: Number(term.percent),
      })),
      deliveryPeriod: text(delivery.deliveryPeriodValue),
      deliveryUnit: delivery.deliveryPeriodUnit || 'WEEKS',
      deliveryLocation: text(delivery.deliveryLocation),
      mobilisationPeriod: text(delivery.mobilisationDays),
      executionPeriod: text(delivery.executionPeriodValue),
      executionUnit: delivery.executionPeriodUnit || 'WEEKS',
      warrantyMonths: text(delivery.warrantyMonths),
      warrantyStartsFromId: text(delivery.warrantyStartsFromId),
      defectLiabilityMonths: text(delivery.defectLiabilityMonths),
      inclusions: (initial.scopeInclusions || []).map((scope) => scope.masterDropdownId),
      exclusions: (initial.scopeExclusions || []).map((scope) => scope.masterDropdownId),
      termsText: termsToText((initial.termsAndConditions || []).map((term) => term.termText)),
      remarks: text(initial.remarks),
    };
  }

  const today = toISODate(new Date());
  return {
    towerId: '',
    quotationDate: today,
    title: '',
    boqId: '',
    validUntil: addDays(today, 30),
    milestones: DEFAULT_MILESTONES.map((m) => ({ ...m })),
    deliveryPeriod: '',
    deliveryUnit: 'WEEKS',
    deliveryLocation: '',
    mobilisationPeriod: '',
    executionPeriod: '',
    executionUnit: 'WEEKS',
    warrantyMonths: '12',
    // set to the default option once the options load
    warrantyStartsFromId: '',
    defectLiabilityMonths: '12',
    inclusions: [],
    exclusions: [],
    termsText: termsToText(DEFAULT_TERMS),
    remarks: '',
  };
};

const useDismiss = (open, onClose) => {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) onClose();
    };
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  return ref;
};

/* ------------------------------------------------------------------ */
/* Form building blocks                                                */
/* ------------------------------------------------------------------ */

function Field({ label, required, error, hint, className = '', children }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-[11px] font-semibold text-slate-600">
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-[11px] text-rose-600">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>
      )}
    </label>
  );
}

// Number input with a unit dropdown attached (e.g. 6 | Weeks).
function PeriodInput({ value, unit, onValue, onUnit, placeholder }) {
  return (
    <div className="flex">
      <input
        type="number"
        min="0"
        value={value}
        onChange={(event) => onValue(event.target.value)}
        placeholder={placeholder}
        className={cn(fieldClass, 'rounded-r-none')}
      />
      <select
        value={unit}
        onChange={(event) => onUnit(event.target.value)}
        className="-ml-px rounded-r-md border border-slate-300 bg-slate-50 px-2 text-xs text-slate-700 focus:border-brand-500 focus:outline-none"
      >
        {Object.entries(PERIOD_UNIT_LABELS).map(([unitValue, label]) => (
          <option key={unitValue} value={unitValue}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

// Dropdown with a checkbox per option; picks several. "Add more" below it opens a modal for a new option.
// The list opens in the page flow (not floating) so the Card's overflow-hidden can't cut it off.
function MultiSelectDropdown({ options, value, onChange, placeholder, onAddMore }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const close = () => {
    setOpen(false);
    setSearch('');
  };
  const ref = useDismiss(open, close);

  // options: [{ id, name }]; value: selected ids.
  const nameOf = (id) => options.find((option) => option.id === id)?.name || `Option #${id}`;

  const term = search.trim().toLowerCase();
  const visible = term ? options.filter((o) => String(o.name).toLowerCase().includes(term)) : options;

  const toggle = (id) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(fieldClass, 'flex items-center justify-between gap-2 text-left')}
      >
        <span className={value.length ? 'text-slate-800' : 'text-slate-400'}>
          {value.length ? `${value.length} selected` : placeholder}
        </span>
        <ChevronDown size={14} className={`shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-1 rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                placeholder="Search options…"
                className={cn(inputClass, 'w-full py-1.5 pl-7')}
              />
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {visible.map((option) => (
              <label
                key={option.id}
                className="flex cursor-pointer items-start gap-2 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={value.includes(option.id)}
                  onChange={() => toggle(option.id)}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                {option.name}
              </label>
            ))}
            {!visible.length && (
              <p className="px-3 py-2 text-xs text-slate-400">{options.length ? 'No options found' : 'No options yet. Use Add more.'}</p>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-[11px] font-semibold">
            <button type="button" onClick={() => onChange(options.map((option) => option.id))} className="text-brand-600 hover:underline">
              Select all
            </button>
            <button type="button" onClick={() => onChange([])} className="text-slate-500 hover:underline">
              Clear
            </button>
          </div>
        </div>
      )}

      {onAddMore && <AddMoreButton onClick={onAddMore} />}

      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {value.map((id) => (
            <span
              key={id}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-0.5 pl-2 pr-1 text-[11px] font-medium text-slate-700"
            >
              <span className="truncate">{nameOf(id)}</span>
              <button
                type="button"
                onClick={() => toggle(id)}
                aria-label={`Remove ${nameOf(id)}`}
                className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Small "Add ..." modal, same layout as Add Prospect Type.
// onSave(name) may return a promise; a rejected promise shows its message in the modal.
function AddOptionModal({ open, title, label, placeholder, existing = [], onClose, onSave }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setText('');
    setError('');
    setSaving(false);
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async () => {
    if (saving) return;
    const value = text.trim();
    if (!value) return setError(`Enter ${label.toLowerCase()}`);
    if (existing.some((option) => String(option).toLowerCase() === value.toLowerCase())) {
      return setError('This option already exists');
    }
    setSaving(true);
    try {
      await onSave(value);
    } catch (saveError) {
      setError(saveError?.message || 'Unable to save option.');
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="add-option-title" className="w-full max-w-sm rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 id="add-option-title" className="text-base font-semibold text-slate-900">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50"
          >
            <X size={16} />
          </button>
        </div>
        <div className="px-5 py-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              {label} <span className="text-rose-500">*</span>
            </span>
            <input
              autoFocus
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setError('');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  submit();
                }
              }}
              placeholder={placeholder}
              className={cn(
                'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15',
                error && errorFieldClass
              )}
            />
          </label>
          {error && <p className="mt-1 text-[11px] text-rose-600">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ */
/* Payment terms                                                       */
/* ------------------------------------------------------------------ */

function MilestoneRow({ milestone, baseAmount, editing, onEdit, onSave, onCancel, onDelete }) {
  const [draft, setDraft] = useState({ name: milestone.name, percent: String(milestone.percent ?? '') });
  useEffect(() => {
    if (editing) setDraft({ name: milestone.name, percent: String(milestone.percent ?? '') });
  }, [editing, milestone]);

  const percent = Number(draft.percent);
  const valid = draft.name.trim() && percent > 0 && percent <= 100;
  const amount = (baseAmount * (editing ? percent || 0 : milestone.percent)) / 100;

  const commit = () => valid && onSave({ ...milestone, name: draft.name.trim(), percent: round2(percent) });

  if (editing) {
    return (
      <div className="grid grid-cols-[1fr_auto] gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_110px_120px_64px] sm:items-center sm:gap-3 sm:px-4">
        <input
          autoFocus
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          onKeyDown={(event) => event.key === 'Enter' && (event.preventDefault(), commit())}
          placeholder="Milestone, e.g. On delivery"
          className={cn(inputClass, 'col-span-2 w-full py-1.5 sm:col-span-1')}
        />
        <div className="relative">
          <input
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={draft.percent}
            onChange={(event) => setDraft({ ...draft, percent: event.target.value })}
            onKeyDown={(event) => event.key === 'Enter' && (event.preventDefault(), commit())}
            placeholder="0"
            className={cn(inputClass, 'w-full py-1.5 pr-6 text-right')}
          />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">%</span>
        </div>
        <span className="hidden text-right text-xs text-slate-500 sm:block">{formatINR(amount)}</span>
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={commit}
            disabled={!valid}
            aria-label="Save milestone"
            className="rounded-md bg-brand-600 p-1 text-white hover:bg-brand-700 disabled:opacity-40"
          >
            <Check size={14} />
          </button>
          <button type="button" onClick={onCancel} aria-label="Cancel" className="rounded-md p-1 text-slate-400 hover:bg-slate-100">
            <X size={14} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_110px_120px_64px] sm:px-4">
      <span className="min-w-0 text-xs font-semibold text-slate-800">{milestone.name}</span>
      <span className="row-span-2 flex items-center justify-end gap-1 sm:order-last sm:row-span-1">
        <button type="button" onClick={onEdit} aria-label={`Edit ${milestone.name}`} className="rounded-md p-1 text-slate-500 hover:bg-slate-100">
          <Pencil size={13} />
        </button>
        <button type="button" onClick={onDelete} aria-label={`Delete ${milestone.name}`} className="rounded-md p-1 text-rose-500 hover:bg-rose-50">
          <Trash2 size={13} />
        </button>
      </span>
      <span className="text-[11px] text-slate-500 sm:text-right sm:text-xs sm:text-slate-700">
        {milestone.percent}%<span className="text-slate-400 sm:hidden"> · {formatINR(amount)}</span>
      </span>
      <span className="hidden text-right text-xs font-medium text-slate-800 sm:block">{formatINR(amount)}</span>
    </div>
  );
}

function PaymentTermsSection({ milestones, onChange, baseAmount, hasBoq, error }) {
  const [editingId, setEditingId] = useState(null);
  const [newRowId, setNewRowId] = useState(null);

  const total = round2(milestones.filter((m) => m.id !== newRowId).reduce((sum, m) => sum + (Number(m.percent) || 0), 0));
  const remaining = round2(100 - total);
  const complete = total === 100;
  const over = total > 100;

  const add = () => {
    const id = newId();
    onChange([...milestones, { id, name: '', percent: remaining > 0 ? remaining : '' }]);
    setEditingId(id);
    setNewRowId(id);
  };
  const save = (updated) => {
    onChange(milestones.map((m) => (m.id === updated.id ? updated : m)));
    setEditingId(null);
    setNewRowId(null);
  };
  const cancel = (id) => {
    if (id === newRowId) onChange(milestones.filter((m) => m.id !== id));
    setEditingId(null);
    setNewRowId(null);
  };
  const remove = (id) => onChange(milestones.filter((m) => m.id !== id));

  const barColor = complete ? 'bg-emerald-500' : over ? 'bg-rose-500' : 'bg-amber-500';

  return (
    <Card
      title="Payment terms"
      subtitle="Milestones must add up to 100% of the quotation value"
      action={
        <button
          type="button"
          onClick={add}
          disabled={Boolean(editingId)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-brand-300 px-3 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus size={14} /> Add milestone
        </button>
      }
    >
      <div className="overflow-hidden rounded-xl border border-slate-200">
        <div className="hidden grid-cols-[minmax(0,1fr)_110px_120px_64px] gap-3 border-b border-slate-200 bg-slate-100 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:grid">
          <span>Milestone</span>
          <span className="text-right">Percentage</span>
          <span className="text-right">Amount</span>
          <span />
        </div>
        {milestones.length ? (
          <div className="divide-y divide-slate-100">
            {milestones.map((milestone) => (
              <MilestoneRow
                key={milestone.id}
                milestone={milestone}
                baseAmount={baseAmount}
                editing={editingId === milestone.id}
                onEdit={() => setEditingId(milestone.id)}
                onSave={save}
                onCancel={() => cancel(milestone.id)}
                onDelete={() => remove(milestone.id)}
              />
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-slate-500">No milestones yet. Add the first one.</p>
        )}
      </div>

      {/* Totals */}
      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                complete ? 'text-emerald-700' : over ? 'text-rose-600' : 'text-amber-700'
              }`}
            >
              {complete ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
              {complete
                ? '100% complete'
                : over
                  ? `${total}% allocated · ${round2(total - 100)}% over`
                  : `${total}% allocated · ${remaining}% remaining`}
            </p>
            <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-200">
              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(total, 100)}%` }} />
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500">Total amount</p>
            <p className="text-base font-semibold text-slate-900">
              {hasBoq ? formatINR((baseAmount * Math.min(total, 100)) / 100) : '—'}
            </p>
            <p className="text-[10px] text-slate-400">
              {hasBoq ? `of ${formatINR(baseAmount)} quotation value` : 'Select a reference BOQ to see amounts'}
            </p>
          </div>
        </div>
        {error && <p className="mt-2 text-[11px] text-rose-600">{error}</p>}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* BOQ lines (quantity, rate and labour can be changed per quotation)  */
/* ------------------------------------------------------------------ */

const num = (value) => Number(value) || 0;

// Editable line: { estimationItemId, lineType, name, itemCode, brand, modelNumber, hsnCode, unit,
//                  quantity, unitPrice, labourInstallationCharge (strings while editing), gstRate }
const editableLine = (row) => ({
  estimationItemId: row.estimationItemId,
  lineType: row.lineType || 'ITEM',
  name: row.name || 'Item',
  itemCode: row.itemCode || '',
  brand: row.brand || '',
  modelNumber: row.modelNumber || '',
  hsnCode: row.hsnCode || '',
  unit: row.unit || (row.lineType === 'OTHER_CHARGE' ? '' : 'Nos'),
  quantity: text(num(row.quantity)),
  unitPrice: text(num(row.unitPrice)),
  labourInstallationCharge: text(row.lineType === 'OTHER_CHARGE' ? 0 : num(row.labourInstallationCharge)),
  gstRate: num(row.gstRate),
  labourInstallationGstPercent: row.lineType === 'OTHER_CHARGE' ? 0 : num(row.labourInstallationGstPercent),
});

/** GET /prospectEstimation/:id/items (the reference BOQ) → editable lines, items first then other charges. */
export const estimationToQuotationLines = (itemsData) => [
  ...(itemsData?.items || []).map((item) => {
    const master = item.masterListItem || {};
    return editableLine({
      ...item,
      estimationItemId: item.id,
      lineType: 'ITEM',
      name: item.masterListName || master.productName || item.name,
      itemCode: master.itemCode || item.itemCode,
      brand: master.brand || item.brand,
      modelNumber: master.modelNumber || item.modelNumber,
      hsnCode: master.hsnCode || item.hsnCode,
      unit: master.unit || item.unit,
      gstRate: item.gstRate ?? master.gstRate,
      labourInstallationGstPercent: item.labourInstallationGstPercent ?? master.gstForLabourAndInstallationCharges,
    });
  }),
  ...(itemsData?.otherCharges || []).map((charge) =>
    editableLine({ ...charge, estimationItemId: charge.id, lineType: 'OTHER_CHARGE', name: charge.name || 'Additional charge' })
  ),
];

// Same formula as the backend: amount = qty × rate, GST on the amount, labour = qty × labour rate,
// plus GST on the labour at its own rate. `gst` is the line's total GST (material + labour).
export const lineFigures = (line) => {
  const qty = num(line.quantity);
  const amount = round2(qty * num(line.unitPrice));
  const materialGst = round2((amount * num(line.gstRate)) / 100);
  const labour = line.lineType === 'OTHER_CHARGE' ? 0 : round2(qty * num(line.labourInstallationCharge));
  const labourGst = round2((labour * num(line.labourInstallationGstPercent)) / 100);
  const gst = round2(materialGst + labourGst);
  return { amount, gst, materialGst, labour, labourGst, final: round2(amount + gst + labour) };
};

const linesTotal = (lines) => round2(lines.reduce((sum, line) => sum + lineFigures(line).final, 0));

const isBadNumber = (value) => String(value).trim() === '' || Number.isNaN(Number(value)) || Number(value) < 0;

const EDITABLE_KEYS = ['quantity', 'unitPrice', 'labourInstallationCharge'];

function LineInput({ value, onChange, invalid, label, suffix }) {
  return (
    <div className="relative">
      <input
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        aria-invalid={invalid}
        className={cn(inputClass, 'w-full py-1 text-right', suffix && 'pr-9', invalid && errorFieldClass)}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-2 top-1/2 max-w-[2rem] -translate-y-1/2 truncate text-[10px] text-slate-400">
          {suffix}
        </span>
      )}
    </div>
  );
}

function BoqLinesSection({ lines, original, loading, error, onRetry, onChange, hasBoq, sourceLabel, fieldError }) {
  const originalById = new Map(original.map((line) => [line.estimationItemId, line]));
  const changedOf = (line) => {
    const base = originalById.get(line.estimationItemId);
    return Boolean(base) && EDITABLE_KEYS.some((key) => num(base[key]) !== num(line[key]));
  };
  const changedCount = lines.filter(changedOf).length;

  const update = (index, key) => (value) =>
    onChange(lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)));
  const reset = () => onChange(original.map((line) => ({ ...line })));

  const total = lines.reduce(
    (sum, line) => {
      const f = lineFigures(line);
      return { amount: sum.amount + f.amount, gst: sum.gst + f.gst, labour: sum.labour + f.labour, final: sum.final + f.final };
    },
    { amount: 0, gst: 0, labour: 0, final: 0 }
  );

  return (
    <Card
      title="BOQ items"
      subtitle={`Change quantity, rate or labour for this quotation. The approved BOQ is not changed.${sourceLabel ? ` Starting values: ${sourceLabel}.` : ''}`}
      action={
        changedCount > 0 && (
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw size={13} /> Undo {changedCount} change{changedCount === 1 ? '' : 's'}
          </button>
        )
      }
    >
      {!hasBoq ? (
        <p className="py-6 text-center text-xs text-slate-500">Select a reference BOQ to see its items.</p>
      ) : loading ? (
        <p className="py-6 text-center text-xs text-slate-500">Loading BOQ items…</p>
      ) : error ? (
        <div className="py-6 text-center text-xs text-rose-600">
          {error}
          {onRetry && (
            <button type="button" onClick={onRetry} className="ml-2 font-semibold text-brand-600 hover:underline">
              Try again
            </button>
          )}
        </div>
      ) : !lines.length ? (
        <p className="py-6 text-center text-xs text-slate-500">This BOQ has no items.</p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[880px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="w-8 px-3 py-2.5">#</th>
                  <th className="px-2 py-2.5">Material / charge</th>
                  <th className="w-28 px-2 py-2.5 text-right">Quantity</th>
                  <th className="w-32 px-2 py-2.5 text-right">Rate</th>
                  <th className="w-32 px-2 py-2.5 text-right">Labour / unit</th>
                  <th className="w-16 px-2 py-2.5 text-right">GST</th>
                  <th className="w-32 px-3 py-2.5 text-right">Final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line, index) => {
                  const f = lineFigures(line);
                  const changed = changedOf(line);
                  const base = originalById.get(line.estimationItemId);
                  const charge = line.lineType === 'OTHER_CHARGE';
                  return (
                    <tr key={line.estimationItemId ?? index} className={cn('align-top', changed && 'bg-amber-50/60')}>
                      <td className="px-3 py-2.5 text-slate-500">{index + 1}</td>
                      <td className="px-2 py-2.5">
                        <p className="font-semibold text-slate-900">
                          {line.name}
                          {charge && (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Charge</span>
                          )}
                          {changed && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">Changed</span>
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {[line.itemCode, line.brand, line.modelNumber, line.hsnCode && `HSN ${line.hsnCode}`].filter(Boolean).join(' · ') || '—'}
                        </p>
                        {changed && base && (
                          <p className="mt-0.5 text-[10px] text-amber-700">
                            Was {num(base.quantity)} {line.unit} × {formatINR(base.unitPrice)}
                            {!charge && ` + ${formatINR(base.labourInstallationCharge)} labour`}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <LineInput
                          value={line.quantity}
                          onChange={update(index, 'quantity')}
                          invalid={isBadNumber(line.quantity)}
                          label={`Quantity of ${line.name}`}
                          suffix={line.unit}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <LineInput
                          value={line.unitPrice}
                          onChange={update(index, 'unitPrice')}
                          invalid={isBadNumber(line.unitPrice)}
                          label={`Rate of ${line.name}`}
                          suffix="₹"
                        />
                      </td>
                      <td className="px-2 py-2">
                        {charge ? (
                          <p className="py-1 text-right text-slate-400">—</p>
                        ) : (
                          <LineInput
                            value={line.labourInstallationCharge}
                            onChange={update(index, 'labourInstallationCharge')}
                            invalid={isBadNumber(line.labourInstallationCharge)}
                            label={`Labour per unit of ${line.name}`}
                            suffix="₹"
                          />
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-right text-slate-600">{line.gstRate}%</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <span className="font-semibold text-slate-900">{formatINR(f.final)}</span>
                        <span className="block text-[10px] text-slate-400">
                          {formatINR(f.amount)} + {formatINR(f.gst)} GST{f.labour ? ` + ${formatINR(f.labour)}` : ''}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">
              {lines.length} line{lines.length === 1 ? '' : 's'}
              {changedCount > 0 && <span className="font-semibold text-amber-700"> · {changedCount} changed</span>}
            </p>
            <div className="grid w-full grid-cols-2 gap-3 text-right sm:flex sm:w-auto sm:gap-6">
              {[
                ['Amount', total.amount],
                ['GST', total.gst],
                ['Labour', total.labour],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-[11px] text-slate-500">{label}</p>
                  <p className="text-sm font-semibold text-slate-900">{formatINR(round2(value))}</p>
                </div>
              ))}
              <div>
                <p className="text-[11px] text-slate-500">Quotation total</p>
                <p className="text-base font-bold text-slate-900">{formatINR(round2(total.final))}</p>
              </div>
            </div>
          </div>
        </>
      )}
      {fieldError && <p className="mt-2 text-[11px] text-rose-600">{fieldError}</p>}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Terms & conditions                                                  */
/* ------------------------------------------------------------------ */

// Enter starts the next numbered line, so terms are added one by one.
function TermsTextarea({ value, onChange }) {
  const textareaRef = useRef(null);
  const pendingCaret = useRef(null);

  // Put the caret after the new number once React has written the new text.
  useLayoutEffect(() => {
    if (pendingCaret.current == null || !textareaRef.current) return;
    textareaRef.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [value]);

  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    const el = event.target;
    const before = value.slice(0, el.selectionStart);
    const after = value.slice(el.selectionEnd);
    const lineCount = before.split('\n').length;
    const insert = `\n${lineCount + 1}. `;
    // Renumber everything after the cursor so the list stays in order.
    const next = (before + insert + after)
      .split('\n')
      .map((line, index) => line.replace(/^\s*\d+[.)]\s*/, `${index + 1}. `))
      .join('\n');
    pendingCaret.current = before.length + insert.length;
    onChange(next);
  };

  return (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={handleKeyDown}
      onFocus={() => !value && onChange('1. ')}
      rows={6}
      placeholder="1. Installation is subject to site readiness."
      className={cn(fieldClass, 'min-h-[140px] resize-y leading-relaxed')}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Floors: quote every floor of the tower or only some of them         */
/* ------------------------------------------------------------------ */

// ITEM quantities ({ estimationItemId: qty }) for the selected floors: the BOQ quantities when
// every floor is selected, else the sum of the selected floors' quantities. null: no floor data.
const quantitiesForFloors = (floorData, selectedIds) => {
  const floors = floorData?.floors || [];
  if (!floors.length || !selectedIds) return null;
  if (selectedIds.length === floors.length) return floorData.totals || {};
  const chosen = new Set(selectedIds.map(String));
  const totals = {};
  floors.forEach((floor) => {
    if (!chosen.has(String(floor.floorId))) return;
    Object.entries(floor.quantities || {}).forEach(([itemId, qty]) => {
      totals[itemId] = round2((totals[itemId] || 0) + Number(qty));
    });
  });
  return totals;
};

// Sets each ITEM line's quantity from the floor quantities (rates and labour are kept)
const withFloorQuantities = (lines, quantities) =>
  quantities
    ? lines.map((line) =>
      line.lineType === 'ITEM' && line.estimationItemId != null
        ? { ...line, quantity: text(quantities[line.estimationItemId] ?? 0) }
        : line
    )
    : lines;

const HOLDER_STATUS_WORDS = { DRAFT: 'draft', SENT: 'sent', ACCEPTED: 'accepted' };

// floorData: { loading, error, floors: [{ floorId, floorLabel, takenBy }] }; selected: [floorId string]
function FloorsSection({ floorData, selected, onChange, onRetry, hasBoq, error }) {
  const floors = floorData.floors;
  const selectedSet = new Set(selected || []);
  const freeIds = floors.filter((floor) => !floor.takenBy).map((floor) => String(floor.floorId));
  const selectedCount = (selected || []).length;
  const allSelected = floors.length > 0 && selectedCount === floors.length;

  const toggle = (id) =>
    onChange(selectedSet.has(id) ? selected.filter((value) => value !== id) : [...(selected || []), id]);

  // floors already in other quotations, grouped by quotation
  const taken = new Map();
  floors.forEach((floor) => {
    if (!floor.takenBy) return;
    const key = floor.takenBy.quotationCode;
    if (!taken.has(key)) taken.set(key, { ...floor.takenBy, labels: [] });
    taken.get(key).labels.push(floor.floorLabel);
  });

  const showActions = hasBoq && !floorData.loading && !floorData.error && floors.length > 0;

  return (
    <Card
      title="Floors"
      subtitle="Quote the whole tower or only some floors. Item quantities follow the selected floors."
      action={
        showActions && (
          <div className="flex items-center gap-3 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => onChange(freeIds)}
              disabled={freeIds.length === selectedCount && freeIds.every((id) => selectedSet.has(id))}
              className="text-brand-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-300 disabled:no-underline"
            >
              Select all available
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              disabled={!selectedCount}
              className="text-slate-500 hover:underline disabled:cursor-not-allowed disabled:text-slate-300 disabled:no-underline"
            >
              Clear
            </button>
          </div>
        )
      }
    >
      {!hasBoq ? (
        <p className="text-xs text-slate-500">Select the reference BOQ to choose the floors.</p>
      ) : floorData.loading ? (
        <p className="text-xs text-slate-500">Loading floors…</p>
      ) : floorData.error ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-rose-600">
          <AlertCircle size={14} className="shrink-0" />
          <span>{floorData.error}</span>
          {onRetry && (
            <button type="button" onClick={onRetry} className="font-semibold text-brand-600 hover:underline">
              Try again
            </button>
          )}
        </div>
      ) : !floors.length ? (
        <p className="text-xs text-slate-500">This tower has no floors entered, so the quotation covers the whole tower.</p>
      ) : (
        <>
          <p className="mb-3 text-xs text-slate-600">
            {allSelected
              ? `All ${floors.length} floors selected: the quotation covers the whole tower.`
              : `${selectedCount} of ${floors.length} floors selected.`}
            {!allSelected && selectedCount > 0 && ' Items with no quantity on these floors are left out of the quotation.'}
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Floors to quote">
            {floors.map((floor) => {
              const id = String(floor.floorId);
              const holder = floor.takenBy;
              const checked = selectedSet.has(id);
              return (
                <button
                  key={id}
                  type="button"
                  disabled={Boolean(holder)}
                  onClick={() => toggle(id)}
                  aria-pressed={checked}
                  title={
                    holder
                      ? `Already in ${holder.quotationCode} (${HOLDER_STATUS_WORDS[holder.status] || String(holder.status).toLowerCase()})`
                      : checked
                        ? `Floor ${floor.floorLabel}: selected`
                        : `Floor ${floor.floorLabel}: not selected`
                  }
                  className={cn(
                    'inline-flex min-w-[48px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition',
                    holder
                      ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                      : checked
                        ? 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400 hover:text-brand-600'
                  )}
                >
                  {checked && <Check size={12} />}
                  {floor.floorLabel}
                </button>
              );
            })}
          </div>
          {taken.size > 0 && (
            <ul className="mt-3 space-y-0.5 text-[11px] text-slate-500">
              {[...taken.values()].map((holder) => (
                <li key={holder.quotationCode}>
                  Floor{holder.labels.length === 1 ? '' : 's'} {holder.labels.join(', ')} already in{' '}
                  <span className="font-semibold text-slate-600">{holder.quotationCode}</span> (
                  {HOLDER_STATUS_WORDS[holder.status] || String(holder.status).toLowerCase()})
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {error && <p className="mt-2 text-[11px] text-rose-600">{error}</p>}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Main form                                                           */
/* ------------------------------------------------------------------ */

// Keeps saved options visible when they are no longer in the master list (edit mode).
const withSaved = (options, saved = []) => {
  const ids = new Set(options.map((option) => option.id));
  const missing = [];
  saved.forEach((scope) => {
    if (scope.masterDropdownId == null || ids.has(scope.masterDropdownId)) return;
    ids.add(scope.masterDropdownId);
    missing.push({ id: scope.masterDropdownId, name: scope.name });
  });
  return [...options, ...missing];
};

export default function CreateQuotationForm({
  // Edit mode: the saved quotation, latest revision (GET /quotation/getById). Create mode: null.
  // A DRAFT is saved in place; any other status is saved as the next revision (new version).
  initialQuotation = null,
  // (estimationId) → promise of editable BOQ lines (see estimationToQuotationLines).
  onLoadBoqLines,
  // (estimationId) → promise of the BOQ tower's floors (QuotationService.getEstimationFloors).
  onLoadBoqFloors,
  // [{ id, name, blockedBy? }]: towers with an approved BOQ. blockedBy names an open quotation of that tower.
  towerOptions = [],
  // [{ id, towerId, label, amount }]: approved estimation versions (GET /quotation/approvedEstimations).
  boqOptions = [],
  // [{ id, name }] master dropdown values.
  inclusionOptions: initialInclusionOptions = [],
  exclusionOptions: initialExclusionOptions = [],
  // [{ id, name }] master dropdown values of typeCode WARRANTY_STARTS_FROM.
  warrantyStartOptions: initialWarrantyStartOptions = [],
  optionsLoading = false,
  optionsError = '',
  onRetryOptions,
  // ('inclusion' | 'exclusion', name) → promise of the saved option { id, name }.
  onAddScopeOption,
  saving = false,
  onCancel,
  // Called with the backend body (without prospectId), see QuotationService.create.
  onSave,
}) {
  const dispatch = useDispatch();
  const isEdit = Boolean(initialQuotation);
  // Editing a sent / rejected / expired / cancelled quotation: saving creates the next version.
  // (An accepted quotation is final and never opens in this form.)
  const savesAsNewVersion = isEdit && initialQuotation.status !== 'DRAFT';
  const nextVersionCode = savesAsNewVersion
    ? `${initialQuotation.quotationNo}-R${Number(initialQuotation.revision || 1) + 1}`
    : '';
  const [form, setForm] = useState(() => buildInitialForm(initialQuotation));
  // BOQ lines of the selected reference BOQ. original: the starting values (to show what changed).
  const savedEstimationId = text(initialQuotation?.estimation?.id);
  const savedLines = initialQuotation?.items?.length ? initialQuotation.items.map(editableLine) : null;
  const [boqLines, setBoqLines] = useState(() => ({
    loading: false,
    error: '',
    lines: savedLines || [],
    original: savedLines || [],
  }));
  const [linesRetry, setLinesRetry] = useState(0);
  // Floors of the reference BOQ's tower and the selected ones (null until the floors load).
  // Edit mode starts from the saved floors; every free floor when it covers the whole tower.
  const savedFloorIds =
    initialQuotation && initialQuotation.allFloors === false
      ? (initialQuotation.floors || []).filter((floor) => floor.floorId != null).map((floor) => String(floor.floorId))
      : null;
  const [floorData, setFloorData] = useState({ loading: false, error: '', floors: [], totals: {}, estimationId: '' });
  const [floorIds, setFloorIds] = useState(null);
  const [floorsRetry, setFloorsRetry] = useState(0);
  // Set when BOQ lines are loaded fresh from the BOQ: their quantities still have to follow the floors.
  const linesNeedFloorQuantities = useRef(false);
  const [errors, setErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [inclusionOptions, setInclusionOptions] = useState(() =>
    withSaved(initialInclusionOptions, initialQuotation?.scopeInclusions)
  );
  const [exclusionOptions, setExclusionOptions] = useState(() =>
    withSaved(initialExclusionOptions, initialQuotation?.scopeExclusions)
  );
  // Edit mode: the saved "Warranty starts from" option stays in the list even if removed from the master list.
  const savedWarrantyStart = initialQuotation?.delivery?.warrantyStartsFromId
    ? [{ masterDropdownId: initialQuotation.delivery.warrantyStartsFromId, name: initialQuotation.delivery.warrantyStartsFrom }]
    : [];
  const [warrantyStartChoices, setWarrantyStartChoices] = useState(() =>
    withSaved(initialWarrantyStartOptions, savedWarrantyStart)
  );
  // 'inclusion' | 'exclusion' | null: which Add more modal is open.
  const [addingScope, setAddingScope] = useState(null);
  // "Warranty starts from" master options: add / rename / delete dialogs.
  const [addingWarrantyStart, setAddingWarrantyStart] = useState(false);
  const [editWarrantyStart, setEditWarrantyStart] = useState(null); // { id, name }
  const [deleteWarrantyStart, setDeleteWarrantyStart] = useState(null); // { id, name }
  const [deletingWarrantyStart, setDeletingWarrantyStart] = useState(false);

  // Options arrive after the form opens: merge them in.
  useEffect(() => {
    setInclusionOptions((current) => withSaved(initialInclusionOptions, [
      ...(initialQuotation?.scopeInclusions || []),
      ...current.map((option) => ({ masterDropdownId: option.id, name: option.name })),
    ]));
  }, [initialInclusionOptions, initialQuotation]);
  useEffect(() => {
    setExclusionOptions((current) => withSaved(initialExclusionOptions, [
      ...(initialQuotation?.scopeExclusions || []),
      ...current.map((option) => ({ masterDropdownId: option.id, name: option.name })),
    ]));
  }, [initialExclusionOptions, initialQuotation]);
  useEffect(() => {
    setWarrantyStartChoices((current) => withSaved(initialWarrantyStartOptions, [
      ...savedWarrantyStart,
      ...current.map((option) => ({ masterDropdownId: option.id, name: option.name })),
    ]));
    // savedWarrantyStart is derived from initialQuotation, which does not change while the form is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWarrantyStartOptions, initialQuotation]);

  // Lines follow the reference BOQ: the quotation's own lines for its saved BOQ, else the BOQ's lines.
  useEffect(() => {
    const boqId = form.boqId;
    if (!boqId) {
      setBoqLines({ loading: false, error: '', lines: [], original: [] });
      return undefined;
    }
    if (savedLines && boqId === savedEstimationId) {
      linesNeedFloorQuantities.current = false;
      setBoqLines({ loading: false, error: '', lines: savedLines, original: savedLines });
      return undefined;
    }
    if (!onLoadBoqLines) return undefined;
    let active = true;
    setBoqLines({ loading: true, error: '', lines: [], original: [] });
    onLoadBoqLines(boqId)
      .then((lines) => {
        if (!active) return;
        const list = Array.isArray(lines) ? lines : [];
        linesNeedFloorQuantities.current = true;
        setBoqLines({ loading: false, error: '', lines: list, original: list });
      })
      .catch((error) => active && setBoqLines({ loading: false, error: error?.message || 'Unable to load the BOQ items.', lines: [], original: [] }));
    return () => {
      active = false;
    };
    // savedLines is derived from initialQuotation, which does not change while the form is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.boqId, linesRetry, onLoadBoqLines]);

  // Floors follow the reference BOQ's tower. Floors held by other quotations can't be selected.
  useEffect(() => {
    const boqId = form.boqId;
    if (!boqId || !onLoadBoqFloors) {
      setFloorData({ loading: false, error: '', floors: [], totals: {}, estimationId: '' });
      return undefined;
    }
    let active = true;
    setFloorData((current) => ({ ...current, loading: true, error: '' }));
    onLoadBoqFloors(boqId)
      .then((data) => {
        if (!active) return;
        const floors = Array.isArray(data?.floors) ? data.floors : [];
        const free = floors.filter((floor) => !floor.takenBy).map((floor) => String(floor.floorId));
        setFloorData({ loading: false, error: '', floors, totals: data?.totals || {}, estimationId: boqId });
        setFloorIds((current) => {
          if (current === null) return savedFloorIds ? savedFloorIds.filter((id) => free.includes(id)) : free;
          return current.filter((id) => free.includes(id));
        });
      })
      .catch((error) => {
        if (!active) return;
        setFloorData({
          loading: false,
          error: error?.message || 'Unable to load the floors of the BOQ.',
          floors: [],
          totals: {},
          estimationId: boqId,
        });
      });
    return () => {
      active = false;
    };
    // savedFloorIds is derived from initialQuotation, which does not change while the form is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.boqId, floorsRetry, onLoadBoqFloors]);

  // Lines loaded fresh from the BOQ: quantities for the selected floors once both have loaded.
  useEffect(() => {
    if (!linesNeedFloorQuantities.current) return;
    if (boqLines.loading || !boqLines.lines.length) return;
    if (floorData.loading || floorData.estimationId !== form.boqId || floorIds === null) return;
    linesNeedFloorQuantities.current = false;
    const quantities = quantitiesForFloors(floorData, floorIds);
    if (!quantities) return;
    setBoqLines((current) => ({
      ...current,
      lines: withFloorQuantities(current.lines, quantities),
      original: withFloorQuantities(current.original, quantities),
    }));
  }, [boqLines, floorData, floorIds, form.boqId]);

  // The user picks floors: item quantities are recalculated for them (rates and labour are kept).
  const changeFloors = (ids) => {
    setFloorIds(ids);
    setDirty(true);
    if (errors.floors) setErrors((current) => ({ ...current, floors: undefined }));
    const quantities = quantitiesForFloors(floorData, ids);
    if (quantities) {
      setBoqLines((current) => ({
        ...current,
        lines: withFloorQuantities(current.lines, quantities),
        original: withFloorQuantities(current.original, quantities),
      }));
    }
  };

  const set = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true);
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const changeLines = (lines) => {
    setBoqLines((current) => ({ ...current, lines }));
    setDirty(true);
    if (errors.items) setErrors((current) => ({ ...current, items: undefined }));
  };
  const onInput = (key) => (event) => set(key)(event.target.value);

  // New quotation: pick the default "Warranty starts from" option once the options load.
  useEffect(() => {
    if (isEdit || !initialWarrantyStartOptions.length) return;
    setForm((current) => {
      if (current.warrantyStartsFromId) return current;
      const preferred =
        initialWarrantyStartOptions.find((option) => String(option.name).trim().toLowerCase() === DEFAULT_WARRANTY_START_NAME) ||
        initialWarrantyStartOptions[0];
      return { ...current, warrantyStartsFromId: String(preferred.id) };
    });
  }, [isEdit, initialWarrantyStartOptions]);


  // Edit mode: the tower is fixed; keep it in the list even if it has no approved BOQ now.
  const towers = isEdit && !towerOptions.some((option) => String(option.id) === form.towerId)
    ? [...towerOptions, { id: initialQuotation.tower?.id, name: initialQuotation.tower?.name || 'Tower' }]
    : towerOptions;
  const tower = towers.find((option) => String(option.id) === form.towerId);

  // Approved BOQs of the selected tower. Edit mode keeps the saved BOQ even if it is no longer approved.
  const savedBoq = isEdit && initialQuotation.estimation?.id
    ? {
      id: initialQuotation.estimation.id,
      towerId: initialQuotation.tower?.id,
      label: `${initialQuotation.estimation.estimationCode} / V${String(initialQuotation.estimation.version ?? 1).padStart(2, '0')}`,
      amount: initialQuotation.estimationTotal,
      saved: true,
    }
    : null;
  const towerBoqs = form.towerId
    ? [
      ...boqOptions.filter((option) => String(option.towerId) === form.towerId),
      ...(savedBoq && !boqOptions.some((option) => option.id === savedBoq.id) ? [savedBoq] : []),
    ]
    : [];
  const boq = towerBoqs.find((option) => String(option.id) === form.boqId);

  const changeTower = (event) => {
    const towerId = event.target.value;
    set('towerId')(towerId);
    // another tower: its free floors are selected once they load
    setFloorIds(null);
    // Pick the newest approved BOQ of the tower (the list is newest first).
    const first = boqOptions.find((option) => String(option.towerId) === towerId);
    set('boqId')(first ? String(first.id) : '');
  };
  // Quotation value: total of the (edited) lines, less a discount kept from the saved quotation.
  const discount = isEdit && form.boqId === savedEstimationId ? Number(initialQuotation.discountAmount) || 0 : 0;
  const baseAmount = boqLines.lines.length
    ? round2(linesTotal(boqLines.lines) - discount)
    : Number(boq?.amount) || 0;
  const milestoneTotal = round2(form.milestones.reduce((sum, m) => sum + (Number(m.percent) || 0), 0));

  const validate = () => {
    const next = {};
    if (!form.towerId) next.towerId = 'Select a tower';
    else if (!isEdit && tower?.blockedBy) next.towerId = `${tower.name} already has ${tower.blockedBy}`;
    if (!form.quotationDate) next.quotationDate = 'Select the quotation date';
    if (!form.title.trim()) next.title = 'Enter a quotation title';
    if (form.boqId) {
      if (floorData.loading) next.floors = 'Wait for the floors to load';
      else if (floorData.error) next.floors = 'The floors could not be loaded. Try again before saving.';
      else if (floorData.floors.length && !(floorIds || []).length) {
        next.floors = floorData.floors.every((floor) => floor.takenBy)
          ? 'Every floor of this tower is already in another quotation'
          : 'Select at least one floor';
      }
    }
    if (!form.boqId) next.boqId = 'Select the reference BOQ';
    else if (boqLines.loading) next.items = 'Wait for the BOQ items to load';
    else if (boqLines.error) next.items = 'The BOQ items could not be loaded. Try again before saving.';
    else if (boqLines.lines.some((line) => EDITABLE_KEYS.some((key) => isBadNumber(line[key]))))
      next.items = 'Enter a quantity, rate and labour of 0 or more on every line';
    if (!form.validUntil) next.validUntil = 'Select a validity date';
    else if (form.quotationDate && form.validUntil < form.quotationDate) next.validUntil = 'Must be on or after the quotation date';
    if (!form.milestones.length) next.milestones = 'Add at least one payment milestone';
    else if (form.milestones.some((m) => !m.name)) next.milestones = 'Save or remove the milestone you are editing';
    else if (milestoneTotal !== 100) next.milestones = `Milestones add up to ${milestoneTotal}%. They must total 100%.`;
    else if (form.milestones.length > 20) next.milestones = 'Add at most 20 payment milestones.';
    return next;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => document.querySelector('[data-form-error="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    const deliveryPeriodValue = intOrNull(form.deliveryPeriod);
    const executionPeriodValue = intOrNull(form.executionPeriod);
    onSave?.({
      towerId: Number(form.towerId),
      estimationId: Number(form.boqId),
      title: form.title.trim(),
      quotationDate: form.quotationDate,
      validUntil: form.validUntil,
      paymentTerms: form.milestones.map(({ name, percent }) => ({
        milestoneName: name.trim(),
        percent: round2(Number(percent)),
      })),
      delivery: {
        deliveryPeriodValue,
        deliveryPeriodUnit: deliveryPeriodValue === null ? null : form.deliveryUnit,
        deliveryLocation: form.deliveryLocation.trim() || null,
        mobilisationDays: intOrNull(form.mobilisationPeriod),
        executionPeriodValue,
        executionPeriodUnit: executionPeriodValue === null ? null : form.executionUnit,
        warrantyMonths: intOrNull(form.warrantyMonths) ?? 0,
        warrantyStartsFromId: form.warrantyStartsFromId ? Number(form.warrantyStartsFromId) : null,
        defectLiabilityMonths: intOrNull(form.defectLiabilityMonths) ?? 0,
      },
      scopeInclusionIds: form.inclusions,
      scopeExclusionIds: form.exclusions,
      termsAndConditions: textToTerms(form.termsText),
      remarks: form.remarks.trim() || null,
      // every floor selected = the whole tower
      ...(floorData.floors.length && floorIds?.length ? { floorIds: floorIds.map(Number) } : {}),
      items: boqLines.lines
        .filter((line) => line.estimationItemId)
        .map((line) => ({
          estimationItemId: line.estimationItemId,
          quantity: round2(num(line.quantity)),
          unitPrice: round2(num(line.unitPrice)),
          labourInstallationCharge: line.lineType === 'OTHER_CHARGE' ? 0 : round2(num(line.labourInstallationCharge)),
        })),
    });
  };

  const closeScopeModal = useCallback(() => setAddingScope(null), []);
  // Saves the new option to the master list, then selects it.
  const addScopeOption = async (name) => {
    const kind = addingScope;
    const saved = onAddScopeOption ? await onAddScopeOption(kind, name) : null;
    if (!saved?.id) throw new Error('Unable to save option.');
    const option = { id: saved.id, name: saved.name || name };
    if (kind === 'inclusion') {
      setInclusionOptions((list) => (list.some((o) => o.id === option.id) ? list : [...list, option]));
      setForm((current) => ({ ...current, inclusions: [...current.inclusions, option.id] }));
    } else {
      setExclusionOptions((list) => (list.some((o) => o.id === option.id) ? list : [...list, option]));
      setForm((current) => ({ ...current, exclusions: [...current.exclusions, option.id] }));
    }
    setDirty(true);
    setAddingScope(null);
  };

  /* ---- "Warranty starts from": master dropdown add / rename / delete ---- */

  const warrantyStartNames = warrantyStartChoices.map((option) => option.name);

  // Added in the Add more modal: put it in the list and select it.
  const handleWarrantyStartAdded = (record) => {
    const option = { id: record.id, name: record.name };
    setWarrantyStartChoices((list) =>
      list.some((o) => o.id === option.id)
        ? list
        : [...list, option].sort((a, b) => String(a.name).localeCompare(String(b.name)))
    );
    set('warrantyStartsFromId')(String(option.id));
    setAddingWarrantyStart(false);
    dispatch(showToast({ type: 'success', message: `${WARRANTY_START_LABEL} added successfully.` }));
  };

  const handleWarrantyStartRenamed = (record) => {
    setWarrantyStartChoices((list) => renameMasterOption(list, record));
    setEditWarrantyStart(null);
    dispatch(showToast({ type: 'success', message: `${WARRANTY_START_LABEL} updated successfully.` }));
  };

  const confirmDeleteWarrantyStart = async () => {
    if (!deleteWarrantyStart) return;
    const { id } = deleteWarrantyStart;
    await deleteMasterOption({
      id,
      label: WARRANTY_START_LABEL,
      dispatch,
      setLoading: setDeletingWarrantyStart,
      onSuccess: () => {
        setWarrantyStartChoices((list) => list.filter((option) => option.id !== id));
        setForm((current) =>
          current.warrantyStartsFromId === String(id) ? { ...current, warrantyStartsFromId: '' } : current
        );
      },
    });
    setDeleteWarrantyStart(null);
  };

  const handleCancel = () => {
    if (dirty && !window.confirm('Discard this quotation? Your changes will be lost.')) return;
    onCancel?.();
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  // Create mode: options loaded fine but no tower has an approved estimation yet.
  const noApprovedTowers = !isEdit && !optionsLoading && !optionsError && !towers.length;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <button
          type="button"
          onClick={handleCancel}
          aria-label="Back to quotations"
          className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">
            {isEdit ? `Edit quotation ${initialQuotation.quotationCode || ''}` : 'Create quotation'}
          </h2>
          <p className="text-[11px] text-slate-500">
            {savesAsNewVersion
              ? `Your changes are saved as new version ${nextVersionCode}. The tower cannot be changed.`
              : isEdit
                ? 'Changes are saved to this draft. The tower cannot be changed.'
                : 'The quotation number is generated when you save'}
          </p>
        </div>
      </div>

      {savesAsNewVersion && (
        <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sky-800">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {initialQuotation.quotationCode} is {String(initialQuotation.status).toLowerCase()}. Saving creates version {nextVersionCode}
            </p>
            <p className="mt-0.5 text-xs">
              {initialQuotation.quotationCode} stays as it is and becomes read-only. {nextVersionCode} is saved as a draft with
              your changes; only the latest version can be edited, sent, accepted or rejected.
            </p>
          </div>
        </div>
      )}

      {optionsError && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle size={14} className="shrink-0" />
          <span className="min-w-0 flex-1">{optionsError}</span>
          {onRetryOptions && (
            <button type="button" onClick={onRetryOptions} className="font-semibold text-brand-600 hover:underline">
              Try again
            </button>
          )}
        </div>
      )}

      {noApprovedTowers && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">No tower estimation is approved yet</p>
            <p className="mt-0.5 text-xs">
              A quotation is created from an approved BOQ. Approve a tower&apos;s estimation first, then come back to create the quotation.
            </p>
          </div>
        </div>
      )}

      {/* 1. Basic details */}
      <Card title="Basic details" subtitle="Quotation information and the BOQ it is based on">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            label="Select tower"
            required
            error={errors.towerId}
            hint={
              optionsLoading
                ? 'Loading towers with an approved BOQ…'
                : !isEdit && !towers.length
                  ? 'No tower has an approved BOQ yet. Approve an estimation first.'
                  : 'Towers with an approved BOQ'
            }
            className="sm:col-span-2 lg:col-span-1"
          >
            <select
              value={form.towerId}
              onChange={changeTower}
              disabled={isEdit || optionsLoading || noApprovedTowers}
              data-form-error={Boolean(errors.towerId)}
              className={cn(
                fieldClass,
                errors.towerId && errorFieldClass,
                !form.towerId && 'text-slate-400',
                'disabled:cursor-not-allowed disabled:bg-slate-50'
              )}
            >
              <option value="">
                {optionsLoading ? 'Loading…' : noApprovedTowers ? 'No approved tower estimation' : 'Select tower'}
              </option>
              {towers.map((option) => (
                <option
                  key={option.id}
                  value={String(option.id)}
                  disabled={!isEdit && Boolean(option.blockedBy)}
                  className="text-slate-800"
                >
                  {option.name}
                  {!isEdit && option.blockedBy ? ` (has ${option.blockedBy})` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quotation date" required error={errors.quotationDate}>
            <input
              type="date"
              value={form.quotationDate}
              onChange={onInput('quotationDate')}
              data-form-error={Boolean(errors.quotationDate)}
              className={cn(fieldClass, errors.quotationDate && errorFieldClass)}
            />
          </Field>
          <Field label="Valid until" required error={errors.validUntil}>
            <input
              type="date"
              value={form.validUntil}
              min={form.quotationDate}
              onChange={onInput('validUntil')}
              data-form-error={Boolean(errors.validUntil)}
              className={cn(fieldClass, errors.validUntil && errorFieldClass)}
            />
          </Field>
          <Field label="Quotation title" required error={errors.title} className="sm:col-span-2 lg:col-span-3">
            <input
              value={form.title}
              onChange={onInput('title')}
              placeholder="Supply & Installation of Fire Alarm System"
              data-form-error={Boolean(errors.title)}
              className={cn(fieldClass, errors.title && errorFieldClass)}
            />
          </Field>
          <Field
            label="Reference BOQ"
            required
            error={errors.boqId}
            hint={
              boq
                ? `BOQ value ${formatINR(boq.amount)}${boq.saved && !boqOptions.some((o) => o.id === boq.id) ? ' · no longer approved, select the latest approved BOQ' : ''}`
                : !form.towerId
                  ? 'Select a tower first'
                  : towerBoqs.length
                    ? `Approved BOQ versions of ${tower?.name}`
                    : `${tower?.name} has no approved BOQ yet`
            }
            className="sm:col-span-2 lg:col-span-3"
          >
            <select
              value={form.boqId}
              onChange={onInput('boqId')}
              disabled={!form.towerId}
              data-form-error={Boolean(errors.boqId)}
              className={cn(
                fieldClass,
                errors.boqId && errorFieldClass,
                !form.boqId && 'text-slate-400',
                'disabled:cursor-not-allowed disabled:bg-slate-50'
              )}
            >
              <option value="">Select BOQ</option>
              {towerBoqs.map((option) => (
                <option key={option.id} value={String(option.id)} className="text-slate-800">
                  {option.label} · {formatINR(option.amount)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>

      {/* Floors of the tower this quotation covers */}
      <div data-form-error={Boolean(errors.floors)}>
        <FloorsSection
          floorData={floorData}
          selected={floorIds}
          onChange={changeFloors}
          onRetry={() => setFloorsRetry((n) => n + 1)}
          hasBoq={Boolean(form.boqId)}
          error={errors.floors}
        />
      </div>

      {/* 2. BOQ items: quantity, rate and labour for this quotation */}
      <div data-form-error={Boolean(errors.items)}>
        <BoqLinesSection
          lines={boqLines.lines}
          original={boqLines.original}
          loading={boqLines.loading}
          error={boqLines.error}
          onRetry={() => setLinesRetry((n) => n + 1)}
          onChange={changeLines}
          hasBoq={Boolean(form.boqId)}
          sourceLabel={
            savedLines && form.boqId === savedEstimationId
              ? initialQuotation.quotationCode
              : boq?.label || ''
          }
          fieldError={errors.items}
        />
      </div>

      {/* 3. Payment terms */}
      <div data-form-error={Boolean(errors.milestones)}>
        <PaymentTermsSection
          milestones={form.milestones}
          onChange={set('milestones')}
          baseAmount={baseAmount}
          hasBoq={Boolean(boq)}
          error={errors.milestones}
        />
      </div>

      {/* 4. Delivery, execution & warranty */}
      <Card title="Delivery, execution & warranty" subtitle="Timelines, warranty and the scope this quotation covers">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Delivery period" hint="From the purchase order date">
            <PeriodInput
              value={form.deliveryPeriod}
              unit={form.deliveryUnit}
              onValue={set('deliveryPeriod')}
              onUnit={set('deliveryUnit')}
              placeholder="e.g. 4"
            />
          </Field>
          <Field label="Mobilisation period" hint="Days to start work after site handover">
            <div className="relative">
              <input
                type="number"
                min="0"
                value={form.mobilisationPeriod}
                onChange={onInput('mobilisationPeriod')}
                placeholder="e.g. 7"
                className={cn(fieldClass, 'pr-12')}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">Days</span>
            </div>
          </Field>
          <Field label="Execution period" hint="Installation, testing and commissioning">
            <PeriodInput
              value={form.executionPeriod}
              unit={form.executionUnit}
              onValue={set('executionPeriod')}
              onUnit={set('executionUnit')}
              placeholder="e.g. 8"
            />
          </Field>
          <Field label="Delivery location" className="sm:col-span-2 lg:col-span-3">
            <input
              value={form.deliveryLocation}
              onChange={onInput('deliveryLocation')}
              placeholder="Project site address"
              className={fieldClass}
            />
          </Field>
          <Field label="Warranty period">
            <div className="relative">
              <input
                type="number"
                min="0"
                value={form.warrantyMonths}
                onChange={onInput('warrantyMonths')}
                className={cn(fieldClass, 'pr-16')}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">Months</span>
            </div>
          </Field>
          
          <Field label="Defect liability period">
            <div className="relative">
              <input
                type="number"
                min="0"
                value={form.defectLiabilityMonths}
                onChange={onInput('defectLiabilityMonths')}
                className={cn(fieldClass, 'pr-16')}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">Months</span>
            </div>
          </Field>

          {/* Master dropdown (WARRANTY_STARTS_FROM): pick, add, rename or delete options. */}
          <div className="min-w-0">
            <span className="mb-1 block text-[11px] font-semibold text-slate-600">Warranty starts from</span>
            <FormManagedSelect
              ariaLabel="Warranty starts from"
              name="warrantyStartsFromId"
              options={warrantyStartChoices.map((option) => ({ value: String(option.id), label: option.name, id: option.id, name: option.name }))}
              value={form.warrantyStartsFromId}
              onChange={(event) => set('warrantyStartsFromId')(event.target.value)}
              placeholder={optionsLoading ? 'Loading…' : 'Select'}
              onEdit={(option) => setEditWarrantyStart({ id: option.id, name: option.name })}
              onDelete={(option) => setDeleteWarrantyStart({ id: option.id, name: option.name })}
            />
            <AddMoreButton onClick={() => setAddingWarrantyStart(true)} />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 lg:grid-cols-2">
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-600">Scope inclusions</p>
            <MultiSelectDropdown
              options={inclusionOptions}
              value={form.inclusions}
              onChange={set('inclusions')}
              placeholder="Select what is included"
              onAddMore={() => setAddingScope('inclusion')}
            />
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-600">Scope exclusions</p>
            <MultiSelectDropdown
              options={exclusionOptions}
              value={form.exclusions}
              onChange={set('exclusions')}
              placeholder="Select what is excluded"
              onAddMore={() => setAddingScope('exclusion')}
            />
          </div>
        </div>
      </Card>

      <AddOptionModal
        open={Boolean(addingScope)}
        title={addingScope === 'inclusion' ? 'Add Scope Inclusion' : 'Add Scope Exclusion'}
        label={addingScope === 'inclusion' ? 'Scope Inclusion' : 'Scope Exclusion'}
        placeholder={addingScope === 'inclusion' ? 'Enter scope inclusion' : 'Enter scope exclusion'}
        existing={(addingScope === 'inclusion' ? inclusionOptions : exclusionOptions).map((option) => option.name)}
        onClose={closeScopeModal}
        onSave={addScopeOption}
      />

      <MasterOptionModal
        open={addingWarrantyStart}
        typeCode={WARRANTY_START_TYPE_CODE}
        title={`Add ${WARRANTY_START_LABEL}`}
        label={WARRANTY_START_LABEL}
        placeholder="e.g. Date of handover"
        existingOptions={warrantyStartNames}
        onSaved={handleWarrantyStartAdded}
        onClose={() => setAddingWarrantyStart(false)}
      />

      <MasterOptionModal
        open={Boolean(editWarrantyStart)}
        editOption={editWarrantyStart}
        label={WARRANTY_START_LABEL}
        placeholder="e.g. Date of handover"
        existingOptions={warrantyStartNames}
        onSaved={handleWarrantyStartRenamed}
        onClose={() => setEditWarrantyStart(null)}
      />

      <ConfirmationModal
        open={Boolean(deleteWarrantyStart)}
        title={`Delete ${WARRANTY_START_LABEL}`}
        message={
          deleteWarrantyStart
            ? `Are you sure you want to delete "${deleteWarrantyStart.name}"? This can't be undone. An option already used by a quotation can't be deleted.`
            : ''
        }
        confirmText="Delete"
        isLoading={deletingWarrantyStart}
        onConfirm={confirmDeleteWarrantyStart}
        onClose={() => {
          if (!deletingWarrantyStart) setDeleteWarrantyStart(null);
        }}
      />

      {/* 5. Terms & conditions */}
      <Card
        title="Terms & conditions"
        subtitle="Press Enter to add the next term. Each line is numbered for you."
        action={
          <button
            type="button"
            onClick={() => set('termsText')(termsToText(DEFAULT_TERMS))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw size={13} /> Reset to template
          </button>
        }
      >
        <TermsTextarea value={form.termsText} onChange={set('termsText')} />
        <p className="mt-1 text-[11px] text-slate-400">
          {textToTerms(form.termsText).length} term{textToTerms(form.termsText).length === 1 ? '' : 's'}
        </p>
        <Field label="Remarks" hint="Optional note on this quotation" className="mt-4">
          <textarea
            value={form.remarks}
            onChange={onInput('remarks')}
            rows={2}
            maxLength={5000}
            placeholder="Any note for this quotation"
            className={cn(fieldClass, 'resize-y')}
          />
        </Field>
      </Card>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <div className="min-w-0 text-xs">
          {errorCount > 0 ? (
            <p className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
              <AlertCircle size={14} /> Fix {errorCount} field{errorCount === 1 ? '' : 's'} before saving
            </p>
          ) : (
            <p className="text-slate-500">
              {savesAsNewVersion
                ? `Saved as new version ${nextVersionCode} (draft). ${initialQuotation.quotationCode} is not changed.`
                : `${isEdit ? 'Changes are saved to this draft.' : 'The quotation is saved as a draft.'} You can edit it until it is sent.`}
            </p>
          )}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            type="button"
            onClick={handleCancel}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
          >
            <ChevronLeft size={15} /> Cancel
          </button>
          <button
            type="submit"
            disabled={saving || optionsLoading}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
          >
            <Save size={15} />{' '}
            {saving ? 'Saving…' : savesAsNewVersion ? `Save as ${nextVersionCode}` : isEdit ? 'Save changes' : 'Save quotation'}
          </button>
        </div>
      </div>
    </form>
  );
}
