import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Loader2,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';

import { cn } from '@/utils/helpers';
import AddMoreButton from '@/components/common/AddMoreButton';
import { Card, inputClass } from '@/components/feature/prospects/ProspectEstimation/EstimationShared';


export const COMPANY_STATE_CODE = '27';

export const GST_OPTIONS = [0, 5, 18, 40];

export const GST_STATES = [
  ['01', 'Jammu & Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'],
  ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'],
  ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'],
  ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'],
  ['24', 'Gujarat'], ['26', 'Dadra & Nagar Haveli and Daman & Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'],
  ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'], ['35', 'Andaman & Nicobar Islands'],
  ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'], ['97', 'Other Territory'],
].map(([code, name]) => ({ code, name }));
export const stateName = (code) => GST_STATES.find((st) => st.code === code)?.name || '';

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digitsOnly = (value) => String(value || '').replace(/\D/g, '');

export const clientStateCode = (client) => {
  if (!client) return '';
  const gstin = String(client.gstin || '').trim().toUpperCase();
  return GSTIN_PATTERN.test(gstin) ? gstin.slice(0, 2) : client.stateCode || '';
};
export const isInterStateClient = (client) => {
  const code = clientStateCode(client);
  return Boolean(code) && code !== COMPANY_STATE_CODE;
};

const BLANK_NEW_CLIENT = { name: '', legalName: '', contactPerson: '', phone: '', email: '', gstin: '', stateCode: '', billingAddress: '' };
const CLIENT_KEYS = Object.keys(BLANK_NEW_CLIENT);
// New-client GSTIN state. lookup: 'idle' | 'loading' | 'found' | 'notFound' | 'error' | 'manual'
const BLANK_GST_LOOKUP = { unregistered: false, lookup: 'idle', lookupError: '', gstStatus: '', taxpayerType: '' };

// Sample GST records for the UI. Pass onLookupGstin to call your backend instead.
const MOCK_GST_RECORDS = {
  '27AAFCS1234K1Z9': { legalName: 'SHANTI ENTERPRISES PRIVATE LIMITED', tradeName: 'Shanti Enterprises', address: 'Office 12, Kalyani Nagar, Pune, Maharashtra 411006', status: 'Active', taxpayerType: 'Regular' },
  '29AABCK5678M1Z2': { legalName: 'KAVERI TECH PARKS LLP', tradeName: 'Kaveri Tech Park', address: 'Outer Ring Road, Bellandur, Bengaluru, Karnataka 560103', status: 'Active', taxpayerType: 'Regular' },
  '24AAHCV4321P1Z7': { legalName: 'VARDHMAN TEXTILE MILLS', tradeName: '', address: 'GIDC Phase 2, Vatva, Ahmedabad, Gujarat 382445', status: 'Cancelled', taxpayerType: 'Regular' },
};
// Returns { legalName, tradeName, address, status, taxpayerType }, or null when no business has that GSTIN.
// Throw when the GST service fails.
const mockLookupGstin = (gstin) =>
  new Promise((resolve) => setTimeout(() => resolve(MOCK_GST_RECORDS[gstin] || null), 600));

export const MOCK_CLIENTS = [
  { id: 'c1', name: 'Metro Diagnostics Lab', contactPerson: 'Neha Joshi', phone: '+91 98220 41567', email: 'purchase@metrodiag.example', gstin: '27AAACM1234F1Z5', billingAddress: 'Plot 14, Paud Road, Kothrud, Pune 411038' },
  { id: 'c2', name: 'Orion Mall', contactPerson: 'Rahul Kulkarni', phone: '+91 98500 22110', email: 'facility@orionmall.example', gstin: '27AABCO4455K1Z2', billingAddress: 'Nagar Road, Viman Nagar, Pune 411014' },
  { id: 'c3', name: 'Greenfield School', contactPerson: 'S. Deshpande', phone: '+91 97300 11876', email: 'admin@greenfield.example', gstin: '', billingAddress: 'Baner Road, Baner, Pune 411045' },
  { id: 'c4', name: 'Apex Logistics', contactPerson: 'Vikas Jain', phone: '+91 99220 66431', email: 'ops@apexlogistics.example', gstin: '24AAGCA7788M1Z9', billingAddress: 'Sanand GIDC, Ahmedabad 382110' },
  { id: 'c5', name: 'Hotel Sunrise', contactPerson: 'Front office manager', phone: '+91 20 2612 3344', email: 'fo@hotelsunrise.example', gstin: '27AAFHS2211Q1Z0', billingAddress: 'FC Road, Shivajinagar, Pune 411004' },
];

export const MOCK_ITEM_MASTER = [
  { id: 'i61', itemCode: 'Item-61', name: 'CO2 Fire Extinguisher 4.5 kg (ISI)', brand: 'Ceasefire', modelNumber: 'CO2-45', hsnCode: '84241000', unit: 'Nos', category: 'Fire Extinguishers', rate: 6800, gstRate: 18 },
  { id: 'i62', itemCode: 'Item-62', name: 'ABC Fire Extinguisher 6 kg (ISI)', brand: 'Ceasefire', modelNumber: 'ABC-06', hsnCode: '84241000', unit: 'Nos', category: 'Fire Extinguishers', rate: 2850, gstRate: 18 },
  { id: 'i64', itemCode: 'Item-64', name: 'Wall bracket for CO2 4.5 kg', brand: 'Generic', modelNumber: 'WB-45', hsnCode: '73269099', unit: 'Nos', category: 'Accessories', rate: 350, gstRate: 18 },
  { id: 'i20', itemCode: 'Item-20', name: 'Bosch FCP-O320 Optical Smoke Detector', brand: 'Bosch', modelNumber: 'FCP-O320', hsnCode: '85311020', unit: 'Nos', category: 'Fire Alarm', rate: 1000, gstRate: 18 },
  { id: 'i70', itemCode: 'Item-70', name: 'Hose reel drum with 30 m hose', brand: 'NewAge', modelNumber: 'HR-30', hsnCode: '84249000', unit: 'Nos', category: 'Hydrant & Hose', rate: 7200, gstRate: 18 },
  { id: 'i80', itemCode: 'Item-80', name: 'Sprinkler head 68°C pendent (K-80)', brand: 'Tyco', modelNumber: 'TY-FRB', hsnCode: '84248990', unit: 'Nos', category: 'Sprinklers', rate: 420, gstRate: 18 },
  { id: 's04', itemCode: 'Service', name: 'Annual maintenance contract (AMC)', brand: '', modelNumber: '', hsnCode: '998719', unit: 'Year', category: 'Services', rate: 22000, gstRate: 18 },
  { id: 's05', itemCode: 'Service', name: 'Fire alarm panel servicing', brand: '', modelNumber: '', hsnCode: '998719', unit: 'Visit', category: 'Services', rate: 27500, gstRate: 18 },
];

export const MOCK_INCLUSION_OPTIONS = [
  { id: 101, name: 'Supply of material as listed' },
  { id: 102, name: 'Installation, testing & commissioning' },
  { id: 103, name: 'Transportation to site' },
  { id: 104, name: 'One-time training of client staff' },
];
export const MOCK_EXCLUSION_OPTIONS = [
  { id: 201, name: 'Civil work and core cutting' },
  { id: 202, name: 'Scaffolding and access equipment' },
  { id: 203, name: 'Electrical power supply at site' },
  { id: 204, name: 'Statutory approvals and fire NOC fees' },
];

// Backend period units → labels.
export const PERIOD_UNIT_LABELS = { DAYS: 'Days', WEEKS: 'Weeks', MONTHS: 'Months', YEARS: 'Years' };

// Backend warrantyStartsFrom values → labels.
export const WARRANTY_START_LABELS = {
  HANDOVER: 'Date of handover',
  TESTING_COMMISSIONING: 'Date of testing & commissioning',
  SUPPLY: 'Date of supply',
};

export const DEFAULT_WARRANTY_START_OPTIONS = Object.entries(WARRANTY_START_LABELS).map(([value, label]) => ({ value, label }));

// Text for the small "Add ..." modal, by what is being added.
const ADD_OPTION_TEXT = {
  inclusion: { title: 'Add Scope Inclusion', label: 'Scope Inclusion', placeholder: 'Enter scope inclusion' },
  exclusion: { title: 'Add Scope Exclusion', label: 'Scope Exclusion', placeholder: 'Enter scope exclusion' },
  warrantyStart: { title: 'Add Warranty Start', label: 'Warranty starts from', placeholder: 'e.g. Date of invoice' },
};

const DEFAULT_TERMS = [
  'Prices are ex-warehouse unless transport is listed as a charge.',
  'Warranty as per manufacturer.',
  'Payment shall be made according to the agreed milestones.',
];

const DEFAULT_MILESTONES = [
  { id: 'm1', name: 'Advance with purchase order', percent: 50 },
  { id: 'm2', name: 'On delivery / installation', percent: 50 },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15';
const errorFieldClass = 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15';

export const formatINR = (value, decimals = 2) =>
  '₹' + Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

const toISODate = (date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const addDays = (iso, days) => {
  const date = new Date(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
};

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const newId = () => `m${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
const num = (value) => Number(value) || 0;
const text = (value) => (value === null || value === undefined ? '' : String(value));

// "1. Foo\n2. Bar" ⇄ ['Foo', 'Bar']
export const termsToText = (terms) => terms.map((term, index) => `${index + 1}. ${term}`).join('\n');
export const textToTerms = (value) =>
  String(value || '')
    .split('\n')
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const twoDigits = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? '-' + ONES[n % 10] : ''}`);
const threeDigits = (n) => [Math.floor(n / 100) ? `${ONES[Math.floor(n / 100)]} hundred` : '', n % 100 ? twoDigits(n % 100) : ''].filter(Boolean).join(' ');
// Indian numbering: crore, lakh, thousand.
export const amountInWords = (value) => {
  let n = Math.round(Number(value) || 0);
  if (n === 0) return 'Zero only';
  const parts = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(`${threeDigits(crore)} crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} thousand`);
  if (n) parts.push(threeDigits(n));
  const out = parts.join(' ') + ' only';
  return out.charAt(0).toUpperCase() + out.slice(1);
};

/* ---------- lines and totals (same formula as the Prospect quotation) ---------- */

// Editable line. Numbers are strings while editing.
const blankItemLine = () => ({
  rowId: newId(),
  lineType: 'ITEM',
  itemId: '',
  name: '',
  itemCode: '',
  brand: '',
  modelNumber: '',
  hsnCode: '',
  unit: 'Nos',
  quantity: '1',
  unitPrice: '0',
  gstRate: 18,
});
const blankChargeLine = () => ({ ...blankItemLine(), lineType: 'OTHER_CHARGE', unit: '', name: '' });

// amount = qty × rate, GST on the amount, final = amount + GST.
export const lineFigures = (line) => {
  const amount = round2(num(line.quantity) * num(line.unitPrice));
  const gst = round2((amount * num(line.gstRate)) / 100);
  return { amount, gst, final: round2(amount + gst) };
};

export function calcTotals(lines = [], isInterState = false) {
  const t = lines.reduce(
    (sum, line) => {
      const f = lineFigures(line);
      return { amount: sum.amount + f.amount, gst: sum.gst + f.gst, final: sum.final + f.final };
    },
    { amount: 0, gst: 0, final: 0 }
  );
  const gst = round2(t.gst);
  return {
    amount: round2(t.amount),
    gst,
    cgst: isInterState ? 0 : round2(gst / 2),
    sgst: isInterState ? 0 : round2(gst / 2),
    igst: isInterState ? gst : 0,
    grandTotal: round2(t.final),
  };
}

const isBadNumber = (value) => String(value).trim() === '' || Number.isNaN(Number(value)) || Number(value) < 0;
const EDITABLE_KEYS = ['quantity', 'unitPrice'];

/* ---------- initial form ---------- */

const buildInitialForm = (initial, quotationCode) => {
  if (initial) {
    return {
      ...initial,
      code: initial.code || quotationCode,
      lines: (initial.lines || []).map((line) => ({
        ...blankItemLine(),
        ...line,
        rowId: newId(),
        quantity: text(line.quantity),
        unitPrice: text(line.unitPrice),
      })),
      milestones: (initial.milestones || []).map((m) => ({ ...m, id: m.id || newId() })),
      delivery: { ...(initial.delivery || {}) },
      inclusions: [...(initial.inclusions || [])],
      exclusions: [...(initial.exclusions || [])],
      termsText: initial.termsText ?? termsToText(DEFAULT_TERMS),
      remarks: initial.remarks || '',
      siteAddress: initial.siteAddress || '',
      clientMode: initial.clientMode || (initial.clientId ? 'existing' : 'new'),
      newClient: initial.clientMode === 'new' || (!initial.clientId && initial.client)
        ? {
            ...BLANK_NEW_CLIENT,
            ...BLANK_GST_LOOKUP,
            ...(initial.client || {}),
            unregistered: !initial.client?.gstin,
            // A saved GSTIN was already fetched or typed in, so open with its details showing.
            lookup: initial.client?.gstin ? (initial.client.gstStatus ? 'found' : 'manual') : 'idle',
          }
        : { ...BLANK_NEW_CLIENT, ...BLANK_GST_LOOKUP },
    };
  }
  const today = toISODate(new Date());
  return {
    code: quotationCode,
    revision: 0,
    clientMode: 'existing', // 'existing' | 'new'
    clientId: '',
    newClient: { ...BLANK_NEW_CLIENT, ...BLANK_GST_LOOKUP },
    siteAddress: '',
    quotationDate: today,
    validUntil: addDays(today, 30),
    title: '',
    lines: [],
    milestones: DEFAULT_MILESTONES.map((m) => ({ ...m })),
    delivery: {
      deliveryPeriod: '',
      deliveryUnit: 'WEEKS',
      deliveryLocation: '',
      mobilisationPeriod: '',
      executionPeriod: '',
      executionUnit: 'WEEKS',
      warrantyMonths: '12',
      warrantyStartsFrom: 'HANDOVER',
      defectLiabilityMonths: '12',
    },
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
/* Form building blocks (from the Prospect quotation form)             */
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

function ReadOnly({ value, placeholder = '—' }) {
  return (
    <div className="flex min-h-[34px] items-center rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
      {value || <span className="text-slate-400">{placeholder}</span>}
    </div>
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
function MultiSelectDropdown({ options, value, onChange, placeholder, onAddMore }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const close = useCallback(() => {
    setOpen(false);
    setSearch('');
  }, []);
  const ref = useDismiss(open, close);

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
        <span className={value.length ? 'text-slate-800' : 'text-slate-400'}>{value.length ? `${value.length} selected` : placeholder}</span>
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
              <label key={option.id} className="flex cursor-pointer items-start gap-2 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50">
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

// Small "Add ..." modal, same layout as Add Prospect Type. Sits above the quotation modal (z-[60]).
function AddOptionModal({ open, title, label, placeholder, existing = [], onClose, onSave }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    setValue('');
    setError('');
    const onKey = (event) => event.key === 'Escape' && (event.stopPropagation(), onClose());
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const submit = () => {
    const name = value.trim();
    if (!name) return setError(`Enter ${label.toLowerCase()}`);
    if (existing.some((option) => String(option).toLowerCase() === name.toLowerCase())) return setError('This option already exists');
    onSave(name);
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="add-option-title" className="w-full max-w-sm rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 id="add-option-title" className="text-base font-semibold text-slate-900">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50">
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
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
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
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button type="button" onClick={submit} className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            Save
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ */
/* Items (added from the Item Master)                                  */
/* ------------------------------------------------------------------ */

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
        <span className="pointer-events-none absolute right-2 top-1/2 max-w-[2rem] -translate-y-1/2 truncate text-[10px] text-slate-400">{suffix}</span>
      )}
    </div>
  );
}

// Same look as the floor-mapping "Add items" picker. Searches the itemMaster prop locally (UI only):
// to page through the API instead, load items with masterListService like FloorMappingStep does.
function ItemPickerModal({ open, items, existingIds, onAdd, onClose }) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState({});

  useEffect(() => {
    if (!open) return undefined;
    setSearch('');
    setSelected({});
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation(); // don't also close the quotation modal
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const term = search.trim().toLowerCase();
  const visible = term
    ? items.filter((item) => [item.name, item.modelNumber, item.brand, item.itemCode].some((v) => String(v || '').toLowerCase().includes(term)))
    : items;
  const selectable = visible.filter((item) => !existingIds.includes(item.id));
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

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="item-picker-title" className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-brand-600">ITEM MASTER</p>
            <h2 id="item-picker-title" className="mt-1 text-lg font-semibold text-slate-900">Add items</h2>
            <p className="text-xs text-slate-500">Select one or more items, then click Add.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50">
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

        <div className="min-h-0 flex-1 overflow-y-auto">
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
                <th className="px-2 py-2.5">Unit</th>
                <th className="px-3 py-2.5 text-right sm:px-5">Rate · GST</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((item) => {
                const added = existingIds.includes(item.id);
                const checked = added || Boolean(selected[item.id]);
                return (
                  <tr key={item.id} onClick={() => !added && toggle(item)} className={cn(added ? 'bg-slate-50' : 'cursor-pointer hover:bg-blue-50/50')}>
                    <td className="px-3 py-2.5 sm:px-5">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={added}
                        onChange={() => toggle(item)}
                        onClick={(event) => event.stopPropagation()}
                        aria-label={`Select ${item.name}`}
                        className="h-4 w-4 rounded border-slate-300 text-brand-600"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <p className={cn('font-medium', added ? 'text-slate-400' : 'text-slate-800')}>
                        {item.name}
                        {added && <span className="ml-2 text-[11px] font-normal">· already added</span>}
                      </p>
                      <p className="text-[11px] text-slate-400">{[item.itemCode, item.brand, item.category].filter(Boolean).join(' · ')}</p>
                    </td>
                    <td className="hidden px-2 py-2.5 text-xs text-slate-600 sm:table-cell">{item.modelNumber || '—'}</td>
                    <td className="px-2 py-2.5 text-slate-600">{item.unit || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs text-slate-600 sm:px-5">
                      {formatINR(item.rate)}
                      <span className="block text-[10px] text-slate-400">GST {item.gstRate ?? 0}%</span>
                    </td>
                  </tr>
                );
              })}
              {!visible.length && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    {term ? 'No items match your search.' : 'No items in Item Master yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <p className="text-xs text-slate-500">{selectedCount} selected</p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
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
    </div>,
    document.body
  );
}

// Item Master entry → quotation line. Rate and GST come from the master; rate and quantity can be changed here.
const lineFromMaster = (item) => ({
  ...blankItemLine(),
  itemId: item.id,
  name: item.name,
  itemCode: item.itemCode,
  brand: item.brand,
  modelNumber: item.modelNumber,
  hsnCode: item.hsnCode,
  unit: item.unit || 'Nos',
  unitPrice: text(item.rate ?? 0),
  gstRate: Number(item.gstRate) || 0,
});

function ItemsSection({ lines, onChange, itemMaster, isInterState, fieldError }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const closePicker = useCallback(() => setPickerOpen(false), []);

  const update = (rowId, patch) => onChange(lines.map((line) => (line.rowId === rowId ? { ...line, ...patch } : line)));
  const remove = (rowId) => onChange(lines.filter((line) => line.rowId !== rowId));
  const addItems = (picked) => {
    onChange([...lines, ...picked.map(lineFromMaster)]);
    setPickerOpen(false);
  };

  const totals = calcTotals(lines, isInterState);
  const itemCount = lines.filter((l) => l.lineType === 'ITEM').length;
  const chargeCount = lines.filter((l) => l.lineType === 'OTHER_CHARGE').length;
  const existingIds = lines.filter((l) => l.itemId).map((l) => l.itemId);

  return (
    <Card
      title="Items"
      subtitle="Pick items from the Item Master. GST comes from the master; you can change the quantity and rate for this quotation."
      action={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onChange([...lines, blankChargeLine()])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <Plus size={14} /> Add charge
          </button>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
          >
            <Package size={14} /> Add items
          </button>
        </div>
      }
    >
      {!lines.length ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center">
          <Package size={20} className="text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No items yet</p>
          <p className="text-xs text-slate-500">
            Click{' '}
            <button type="button" onClick={() => setPickerOpen(true)} className="font-semibold text-brand-600 hover:underline">Add items</button>{' '}
            to pick from the Item Master.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="w-8 px-3 py-2.5">#</th>
                <th className="px-2 py-2.5">Item</th>
                <th className="w-24 px-2 py-2.5">Qty</th>
                <th className="w-16 px-2 py-2.5">Unit</th>
                <th className="w-32 px-2 py-2.5 text-right">Rate</th>
                <th className="w-20 px-2 py-2.5 text-right">GST</th>
                <th className="w-32 px-3 py-2.5 text-right">Total</th>
                <th className="w-10 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((line, index) => {
                const f = lineFigures(line);
                const charge = line.lineType === 'OTHER_CHARGE';
                return (
                  <tr key={line.rowId} className="align-top">
                    <td className="px-3 py-2.5 text-slate-500">{index + 1}</td>
                    <td className="px-2 py-2">
                      {charge ? (
                        <>
                          <input
                            value={line.name}
                            onChange={(event) => update(line.rowId, { name: event.target.value })}
                            placeholder="Charge name, e.g. Transport"
                            aria-label={`Charge ${index + 1} name`}
                            className={cn(inputClass, 'w-full py-1', !line.name.trim() && fieldError && errorFieldClass)}
                          />
                          <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Charge</span>
                        </>
                      ) : (
                        <>
                          <p className="font-medium text-slate-800">{line.name}</p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {[line.modelNumber && `Model: ${line.modelNumber}`, line.brand, line.hsnCode && `HSN ${line.hsnCode}`].filter(Boolean).join(' · ')}
                          </p>
                        </>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <LineInput value={line.quantity} onChange={(v) => update(line.rowId, { quantity: v })} invalid={isBadNumber(line.quantity)} label={`Quantity of line ${index + 1}`} />
                    </td>
                    <td className="px-2 py-2.5 text-slate-600">{charge ? '—' : line.unit}</td>
                    <td className="px-2 py-2">
                      <LineInput value={line.unitPrice} onChange={(v) => update(line.rowId, { unitPrice: v })} invalid={isBadNumber(line.unitPrice)} label={`Rate of line ${index + 1}`} suffix="₹" />
                    </td>
                    <td className="px-2 py-2 text-right">
                      {charge ? (
                        // Charges are not in the Item Master, so their GST is picked here.
                        <select
                          value={line.gstRate}
                          onChange={(event) => update(line.rowId, { gstRate: Number(event.target.value) })}
                          aria-label={`GST of line ${index + 1}`}
                          className={cn(inputClass, 'w-full py-1 text-right')}
                        >
                          {GST_OPTIONS.map((g) => (
                            <option key={g} value={g}>{g}%</option>
                          ))}
                        </select>
                      ) : (
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-700" title="From the Item Master">{line.gstRate}%</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span className="font-semibold text-slate-900">{formatINR(f.final)}</span>
                      <span className="block text-[10px] text-slate-400">{formatINR(f.amount)} + {formatINR(f.gst)} GST</span>
                    </td>
                    <td className="px-2 py-2">
                      <button type="button" onClick={() => remove(line.rowId)} aria-label={`Remove line ${index + 1}`} className="rounded-md p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <p className="text-xs text-slate-500">
          {itemCount} item{itemCount === 1 ? '' : 's'}
          {chargeCount > 0 && ` · ${chargeCount} charge${chargeCount === 1 ? '' : 's'}`}
          <span className="block text-[11px] text-slate-400">
            {isInterState ? `IGST ${formatINR(totals.igst)}` : `CGST ${formatINR(totals.cgst)} + SGST ${formatINR(totals.sgst)}`}
          </span>
        </p>
        <div className="grid w-full grid-cols-3 gap-3 text-right sm:flex sm:w-auto sm:gap-6">
          {[
            ['Amount', totals.amount],
            ['GST', totals.gst],
          ].map(([label, value]) => (
            <div key={label}>
              <p className="text-[11px] text-slate-500">{label}</p>
              <p className="text-sm font-semibold text-slate-900">{formatINR(value)}</p>
            </div>
          ))}
          <div>
            <p className="text-[11px] text-slate-500">Quotation total</p>
            <p className="text-base font-bold text-slate-900">{formatINR(totals.grandTotal)}</p>
          </div>
        </div>
      </div>
      <p className="mt-1 text-right text-[11px] text-slate-400">{amountInWords(totals.grandTotal)}</p>
      {fieldError && <p className="mt-2 text-[11px] text-rose-600">{fieldError}</p>}

      <ItemPickerModal open={pickerOpen} items={itemMaster} existingIds={existingIds} onAdd={addItems} onClose={closePicker} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Payment terms (from the Prospect quotation form)                    */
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
          <button type="button" onClick={commit} disabled={!valid} aria-label="Save milestone" className="rounded-md bg-brand-600 p-1 text-white hover:bg-brand-700 disabled:opacity-40">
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

function PaymentTermsSection({ milestones, onChange, baseAmount, error }) {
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

      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className={`inline-flex items-center gap-1.5 text-xs font-semibold ${complete ? 'text-emerald-700' : over ? 'text-rose-600' : 'text-amber-700'}`}>
              {complete ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
              {complete ? '100% complete' : over ? `${total}% allocated · ${round2(total - 100)}% over` : `${total}% allocated · ${remaining}% remaining`}
            </p>
            <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-200">
              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(total, 100)}%` }} />
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500">Total amount</p>
            <p className="text-base font-semibold text-slate-900">{baseAmount ? formatINR((baseAmount * Math.min(total, 100)) / 100) : '—'}</p>
            <p className="text-[10px] text-slate-400">{baseAmount ? `of ${formatINR(baseAmount)} quotation value` : 'Add items to see amounts'}</p>
          </div>
        </div>
        {error && <p className="mt-2 text-[11px] text-rose-600">{error}</p>}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Terms & conditions (Enter starts the next numbered line)            */
/* ------------------------------------------------------------------ */

function TermsTextarea({ value, onChange }) {
  const textareaRef = useRef(null);
  const pendingCaret = useRef(null);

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
    const insert = `\n${before.split('\n').length + 1}. `;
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
      rows={5}
      placeholder="1. Prices are ex-warehouse."
      className={cn(fieldClass, 'min-h-[120px] resize-y leading-relaxed')}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

/**
 * Props
 *  open, onClose
 *  onSave(form, { send })      send = true for "Save & send to client". form = the shape built here.
 *  clients, itemMaster         master data (see MOCK_CLIENTS, MOCK_ITEM_MASTER)
 *  inclusionOptions, exclusionOptions   [{ id, name }]
 *  onAddScopeOption?(kind, name) → { id, name }   save a new scope option; without it a local id is used
 *  warrantyStartOptions        [{ value, label }] (defaults to WARRANTY_START_LABELS)
 *  onAddWarrantyStartOption?(label) → { value, label }   save a new "warranty starts from" option; without it the label is used as the value
 *  initialQuotation            a draft to edit, or a revision ({ ...quotation, revision: n + 1, isRevision: true })
 *  quotationCode               code shown for a new quotation, e.g. "QTN-0013"
 */
export default function CreateQuotationModal({
  open,
  onClose,
  onSave,
  onAddScopeOption,
  onAddWarrantyStartOption,
  onLookupGstin = mockLookupGstin,
  warrantyStartOptions: initialWarrantyStartOptions = DEFAULT_WARRANTY_START_OPTIONS,
  clients = MOCK_CLIENTS,
  itemMaster = MOCK_ITEM_MASTER,
  inclusionOptions: initialInclusionOptions = MOCK_INCLUSION_OPTIONS,
  exclusionOptions: initialExclusionOptions = MOCK_EXCLUSION_OPTIONS,
  initialQuotation = null,
  quotationCode = 'QTN-0001',
}) {
  const [form, setForm] = useState(() => buildInitialForm(initialQuotation, quotationCode));
  const [errors, setErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [editSite, setEditSite] = useState(false);
  const [inclusionOptions, setInclusionOptions] = useState(initialInclusionOptions);
  const [exclusionOptions, setExclusionOptions] = useState(initialExclusionOptions);
  const [warrantyStartOptions, setWarrantyStartOptions] = useState(initialWarrantyStartOptions);
  const [addingScope, setAddingScope] = useState(null); // 'inclusion' | 'exclusion' | 'warrantyStart' | null
  const bodyRef = useRef(null);

  // Reset each time the modal opens.
  useEffect(() => {
    if (!open) return;
    setForm(buildInitialForm(initialQuotation, quotationCode));
    setErrors({});
    setDirty(false);
    setEditSite(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialQuotation]);

  useEffect(() => setInclusionOptions(initialInclusionOptions), [initialInclusionOptions]);
  useEffect(() => setExclusionOptions(initialExclusionOptions), [initialExclusionOptions]);
  useEffect(() => setWarrantyStartOptions(initialWarrantyStartOptions), [initialWarrantyStartOptions]);

  const isEdit = Boolean(initialQuotation);
  const isRevision = Boolean(initialQuotation?.isRevision);
  const fullCode = `${form.code}/R${String(form.revision || 0).padStart(2, '0')}`;

  const handleCancel = useCallback(() => {
    if (dirty && !window.confirm('Discard this quotation? Your changes will be lost.')) return;
    onClose();
  }, [dirty, onClose]);

  // Escape closes (asks first if there are changes); the page behind does not scroll.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === 'Escape' && !addingScope && handleCancel();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, handleCancel, addingScope]);

  const closeScopeModal = useCallback(() => setAddingScope(null), []);

  if (!open) return null;

  const isNewClient = form.clientMode === 'new';
  const existingClient = clients.find((c) => String(c.id) === String(form.clientId));
  const client = isNewClient ? form.newClient : existingClient;
  const isInterState = isInterStateClient(client);
  const nc = form.newClient;
  const newGstin = nc.unregistered ? '' : nc.gstin.trim().toUpperCase();
  const gstinValid = GSTIN_PATTERN.test(newGstin);
  const gstinState = gstinValid ? newGstin.slice(0, 2) : '';
  // Name, address and state show once the GSTIN is fetched, typed in by hand, or the client is unregistered.
  const showClientFields = nc.unregistered || nc.lookup === 'found' || nc.lookup === 'manual';
  const gstInactive = nc.lookup === 'found' && nc.gstStatus && nc.gstStatus !== 'Active';

  // A typed-in client that looks like one already in the Clients master.
  const duplicateClient = isNewClient
    ? clients.find((c) => {
        const sameName = nc.name.trim().length > 2 && c.name.trim().toLowerCase() === nc.name.trim().toLowerCase();
        const samePhone = digitsOnly(nc.phone).length >= 10 && digitsOnly(c.phone).endsWith(digitsOnly(nc.phone).slice(-10));
        const sameGstin = newGstin.length === 15 && String(c.gstin || '').toUpperCase() === newGstin;
        return sameName || samePhone || sameGstin;
      })
    : null;
  const totals = calcTotals(form.lines, isInterState);
  const milestoneTotal = round2(form.milestones.reduce((sum, m) => sum + (Number(m.percent) || 0), 0));

  const set = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true);
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const setDelivery = (key) => (value) => {
    setForm((current) => ({ ...current, delivery: { ...current.delivery, [key]: value } }));
    setDirty(true);
  };
  const onInput = (key) => (event) => set(key)(event.target.value);
  const onDeliveryInput = (key) => (event) => setDelivery(key)(event.target.value);

  const clearErrors = (...keys) =>
    setErrors((current) => (keys.some((key) => current[key]) ? { ...current, ...Object.fromEntries(keys.map((key) => [key, undefined])) } : current));

  const setNewClient = (key) => (event) => {
    const value = key === 'gstin' ? event.target.value.toUpperCase().replace(/\s/g, '') : event.target.value;
    setForm((current) => {
      const next = { ...current.newClient, [key]: value };
      // A changed GSTIN needs a new fetch: clear what came from the old one.
      if (key === 'gstin' && value !== current.newClient.gstin && current.newClient.lookup !== 'idle') {
        Object.assign(next, { ...BLANK_GST_LOOKUP, name: '', legalName: '', billingAddress: '' });
      }
      return { ...current, newClient: next };
    });
    setDirty(true);
    clearErrors(`client_${key}`, ...(key === 'gstin' ? ['client_stateCode'] : []));
  };

  const patchNewClient = (patch) => setForm((current) => ({ ...current, newClient: { ...current.newClient, ...patch } }));

  const fetchGstin = async () => {
    if (!gstinValid) {
      setErrors((current) => ({ ...current, client_gstin: 'Enter a valid 15-character GSTIN, e.g. 27ABCDE1234F1Z5' }));
      return;
    }
    const gstin = newGstin;
    patchNewClient({ lookup: 'loading', lookupError: '' });
    clearErrors('client_gstin');
    try {
      const record = await onLookupGstin(gstin);
      setForm((current) => {
        if (current.newClient.gstin.trim().toUpperCase() !== gstin) return current; // GSTIN changed while fetching
        if (!record) return { ...current, newClient: { ...current.newClient, lookup: 'notFound' } };
        const address = record.address || '';
        return {
          ...current,
          newClient: {
            ...current.newClient,
            lookup: 'found',
            name: record.tradeName || record.legalName || '',
            legalName: record.legalName || '',
            billingAddress: address,
            gstStatus: record.status || '',
            taxpayerType: record.taxpayerType || '',
          },
          delivery: { ...current.delivery, deliveryLocation: current.delivery.deliveryLocation || address },
        };
      });
      setDirty(true);
    } catch (lookupError) {
      patchNewClient({ lookup: 'error', lookupError: lookupError?.message || '' });
    }
  };

  const enterManually = () => {
    patchNewClient({ lookup: 'manual' });
    clearErrors('client_gstin');
  };

  const toggleUnregistered = (event) => {
    const unregistered = event.target.checked;
    setForm((current) => ({
      ...current,
      newClient: {
        ...current.newClient,
        ...BLANK_GST_LOOKUP,
        unregistered,
        gstin: '',
        legalName: '',
        ...(unregistered ? {} : { name: '', billingAddress: '', stateCode: '' }),
      },
    }));
    setDirty(true);
    clearErrors('client_gstin', 'client_stateCode', 'client_name', 'client_billingAddress');
  };

  // Delivery location follows the new client's billing address until the user types their own.
  const fillDeliveryFromBilling = () =>
    setForm((current) => ({
      ...current,
      delivery: { ...current.delivery, deliveryLocation: current.delivery.deliveryLocation || current.newClient.billingAddress.trim() },
    }));

  const switchClientMode = (mode) => {
    if (mode === form.clientMode) return;
    const typed = CLIENT_KEYS.some((key) => String(form.newClient[key]).trim());
    if (mode === 'existing' && typed && !window.confirm('Switch to an existing client? The new client details you typed will be cleared.')) return;
    setForm((current) => ({
      ...current,
      clientMode: mode,
      clientId: '',
      siteAddress: '',
      newClient: { ...BLANK_NEW_CLIENT, ...BLANK_GST_LOOKUP },
    }));
    setEditSite(false);
    setDirty(true);
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== 'clientId' && !key.startsWith('client_'))));
  };

  const switchToExistingClient = (picked) => {
    setForm((current) => ({
      ...current,
      clientMode: 'existing',
      clientId: String(picked.id),
      newClient: { ...BLANK_NEW_CLIENT, ...BLANK_GST_LOOKUP },
      delivery: { ...current.delivery, deliveryLocation: current.delivery.deliveryLocation || picked.billingAddress || '' },
    }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== 'clientId' && !key.startsWith('client_'))));
    setDirty(true);
  };

  const pickClient = (event) => {
    const clientId = event.target.value;
    const picked = clients.find((c) => String(c.id) === clientId);
    setForm((current) => ({
      ...current,
      clientId,
      siteAddress: '',
      // Delivery location defaults to the client's address until the user types one.
      delivery: { ...current.delivery, deliveryLocation: current.delivery.deliveryLocation || picked?.billingAddress || '' },
    }));
    setEditSite(false);
    setDirty(true);
    if (errors.clientId) setErrors((current) => ({ ...current, clientId: undefined }));
  };

  const validate = (send) => {
    const next = {};
    if (isNewClient) {
      if (!nc.unregistered) {
        if (!newGstin) next.client_gstin = 'Enter the GSTIN, or tick "Client has no GSTIN"';
        else if (!gstinValid) next.client_gstin = 'Enter a valid 15-character GSTIN, e.g. 27ABCDE1234F1Z5';
        else if (!showClientFields) next.client_gstin = 'Click Fetch, or enter the details manually';
      }
      if (showClientFields && !nc.name.trim()) next.client_name = 'Enter the client or company name';
      if (!nc.contactPerson.trim()) next.client_contactPerson = 'Enter a contact person';
      if (!nc.phone.trim()) next.client_phone = 'Enter a phone number';
      else if (digitsOnly(nc.phone).length < 10) next.client_phone = 'Enter a valid phone number';
      if (nc.email.trim() && !EMAIL_PATTERN.test(nc.email.trim())) next.client_email = 'Enter a valid email';
      else if (send && !nc.email.trim()) next.client_email = 'Email is needed to send the quotation';
      if (nc.unregistered && !nc.stateCode) next.client_stateCode = 'Select the state (decides CGST + SGST or IGST)';
      if (showClientFields && !nc.billingAddress.trim()) next.client_billingAddress = 'Enter the billing address';
    } else if (!form.clientId) next.clientId = 'Select a client';
    else if (send && !existingClient?.email) next.clientId = 'This client has no email in the Clients master. Add one there to send.';
    if (!form.quotationDate) next.quotationDate = 'Select the quotation date';
    if (!form.title.trim()) next.title = 'Enter a quotation title';
    if (!form.validUntil) next.validUntil = 'Select a validity date';
    else if (form.quotationDate && form.validUntil < form.quotationDate) next.validUntil = 'Must be on or after the quotation date';
    const items = form.lines.filter((l) => l.lineType === 'ITEM');
    if (!items.length) next.lines = 'Add at least one item';
    else if (form.lines.some((l) => l.lineType === 'OTHER_CHARGE' && !l.name.trim())) next.lines = 'Give every charge a name';
    else if (form.lines.some((l) => EDITABLE_KEYS.some((key) => isBadNumber(l[key])))) next.lines = 'Enter a quantity and rate of 0 or more on every line';
    if (!form.milestones.length) next.milestones = 'Add at least one payment milestone';
    else if (form.milestones.some((m) => !m.name)) next.milestones = 'Save or remove the milestone you are editing';
    else if (milestoneTotal !== 100) next.milestones = `Milestones add up to ${milestoneTotal}%. They must total 100%.`;
    return next;
  };

  const save = (send) => {
    const found = validate(send);
    setErrors(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => bodyRef.current?.querySelector('[data-form-error="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    const { isRevision: _r, newClient, ...rest } = form;
    // Copy of the client as it is today, so the PDF stays right if the master changes later.
    const clientSnapshot = isNewClient
      ? {
          ...Object.fromEntries(CLIENT_KEYS.map((key) => [key, String(newClient[key]).trim()])),
          gstin: newGstin, // '' = unregistered
          registered: !newClient.unregistered,
          stateCode: gstinState || newClient.stateCode,
          gstStatus: newClient.lookup === 'found' ? newClient.gstStatus : '',
          taxpayerType: newClient.lookup === 'found' ? newClient.taxpayerType : '',
        }
      : { ...existingClient, stateCode: clientStateCode(existingClient) };
    onSave?.(
      {
        ...rest,
        clientId: isNewClient ? '' : form.clientId,
        client: clientSnapshot,
        title: form.title.trim(),
        remarks: form.remarks.trim(),
        lines: form.lines.map(({ rowId, labourInstallationCharge: _labour, ...line }) => ({
          ...line,
          quantity: round2(num(line.quantity)),
          unitPrice: round2(num(line.unitPrice)),
        })),
        milestones: form.milestones.map(({ id, name, percent }) => ({ id, name: name.trim(), percent: round2(Number(percent)) })),
      },
      { send }
    );
  };

  const addScopeOption = async (name) => {
    const kind = addingScope;
    if (kind === 'warrantyStart') {
      const saved = onAddWarrantyStartOption ? await onAddWarrantyStartOption(name) : { value: name, label: name };
      const option = { value: saved.value, label: saved.label || name };
      setWarrantyStartOptions((list) => [...list, option]);
      setForm((current) => ({ ...current, delivery: { ...current.delivery, warrantyStartsFrom: option.value } }));
      setDirty(true);
      setAddingScope(null);
      return;
    }
    const saved = onAddScopeOption ? await onAddScopeOption(kind, name) : { id: `new-${Date.now()}`, name };
    const option = { id: saved.id, name: saved.name || name };
    if (kind === 'inclusion') {
      setInclusionOptions((list) => [...list, option]);
      setForm((current) => ({ ...current, inclusions: [...current.inclusions, option.id] }));
    } else {
      setExclusionOptions((list) => [...list, option]);
      setForm((current) => ({ ...current, exclusions: [...current.exclusions, option.id] }));
    }
    setDirty(true);
    setAddingScope(null);
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  const d = form.delivery;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-3 sm:p-6" onMouseDown={(event) => event.target === event.currentTarget && handleCancel()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-quotation-title"
        className="flex max-h-[calc(100vh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-xl sm:max-h-[calc(100vh-3rem)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 id="create-quotation-title" className="text-base font-semibold text-slate-900">
              {isRevision ? `Revise quotation ${form.code}` : isEdit ? `Edit quotation ${fullCode}` : 'Create quotation'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isRevision
                ? `Your changes are saved as new version ${fullCode}.`
                : isEdit
                  ? 'Changes are saved to this draft.'
                  : 'Direct quotation for a client. No BOQ or estimation needed.'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-500 sm:inline">{fullCode} · Draft</span>
            <button type="button" onClick={handleCancel} aria-label="Close" className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50">
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div ref={bodyRef} className="flex-1 space-y-4 overflow-y-auto bg-slate-50/60 px-4 py-4 sm:px-5">
          {/* 1. Basic details (client instead of tower) */}
          <Card
            title="Basic details"
            subtitle={isNewClient ? "Enter the client's GSTIN to fill in their details, or tick 'no GSTIN' for an unregistered client." : 'The client this quotation is for. Their details fill in from the Clients master.'}
            action={
              <div role="radiogroup" aria-label="Client type" className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                {[
                  ['existing', 'Existing client'],
                  ['new', 'New client'],
                ].map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={form.clientMode === mode}
                    onClick={() => switchClientMode(mode)}
                    className={cn(
                      'rounded-md px-3 py-1 text-xs font-semibold transition',
                      form.clientMode === mode ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            }
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {isNewClient ? (
                <div className="sm:col-span-2 lg:col-span-1">
                  <Field
                    label="GSTIN"
                    required={!nc.unregistered}
                    error={errors.client_gstin}
                    hint={nc.lookup === 'found' && `${gstInactive ? '⚠' : '✓'} ${[nc.gstStatus, nc.taxpayerType].filter(Boolean).join(' · ')} in GST records`}
                  >
                    <div className="flex gap-2">
                      {nc.unregistered ? (
                        <div className="flex min-h-[34px] flex-1 items-center gap-2 rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-500">
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">UNREGISTERED</span> No GSTIN
                        </div>
                      ) : (
                        <div className="relative min-w-0 flex-1">
                          <input
                            value={nc.gstin}
                            onChange={setNewClient('gstin')}
                            onKeyDown={(event) => event.key === 'Enter' && (event.preventDefault(), fetchGstin())}
                            maxLength={15}
                            placeholder="27ABCDE1234F1Z5"
                            aria-label="Client GSTIN"
                            data-form-error={Boolean(errors.client_gstin)}
                            className={cn(
                              fieldClass,
                              'font-mono uppercase',
                              nc.lookup === 'found' && (gstInactive ? 'border-amber-400' : 'border-emerald-400 bg-emerald-50/40'),
                              errors.client_gstin && errorFieldClass
                            )}
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={fetchGstin}
                        disabled={nc.unregistered || nc.lookup === 'loading' || !gstinValid}
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed',
                          nc.lookup === 'found'
                            ? 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50'
                            : 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400'
                        )}
                      >
                        {nc.lookup === 'loading' ? <Loader2 size={13} className="animate-spin" /> : nc.lookup === 'found' ? <RotateCcw size={13} /> : <Search size={13} />}
                        {nc.lookup === 'found' ? 'Re-fetch' : 'Fetch'}
                      </button>
                    </div>
                  </Field>
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={nc.unregistered}
                      onChange={toggleUnregistered}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    Client has no GSTIN (unregistered)
                  </label>
                </div>
              ) : (
                <Field label="Select client" required error={errors.clientId} className="sm:col-span-2 lg:col-span-1">
                  <select
                    value={form.clientId}
                    onChange={pickClient}
                    data-form-error={Boolean(errors.clientId)}
                    className={cn(fieldClass, errors.clientId && errorFieldClass, !form.clientId && 'text-slate-400')}
                  >
                    <option value="">Select client</option>
                    {clients.map((c) => (
                      <option key={c.id} value={String(c.id)} className="text-slate-800">{c.name}</option>
                    ))}
                  </select>
                </Field>
              )}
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
                  placeholder="Supply of CO2 extinguishers with wall brackets"
                  data-form-error={Boolean(errors.title)}
                  className={cn(fieldClass, errors.title && errorFieldClass)}
                />
              </Field>
            </div>

            {/* Client details: typed in for a new client, read only for an existing one */}
            <div className="mt-4 border-t border-slate-100 pt-4">
              {isNewClient ? (
                <>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-slate-600">Client details</p>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Saved on this quotation only</span>
                  </div>

                  {duplicateClient && (
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      <span className="inline-flex items-center gap-1.5">
                        <AlertCircle size={14} /> <b>{duplicateClient.name}</b> already exists in the Clients master.
                      </span>
                      <button
                        type="button"
                        onClick={() => switchToExistingClient(duplicateClient)}
                        className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        Use existing client
                      </button>
                    </div>
                  )}

                  {/* What happened with the GSTIN fetch */}
                  {!nc.unregistered && nc.lookup === 'idle' && (
                    <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-dashed border-slate-300 px-3 py-3 text-xs text-slate-500">
                      <Search size={14} /> Enter the GSTIN and click Fetch. Client name, address and state fill in here.
                      <button type="button" onClick={enterManually} disabled={!gstinValid} className="font-semibold text-brand-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline">
                        Enter details manually
                      </button>
                    </div>
                  )}
                  {nc.lookup === 'loading' && (
                    <div className="mb-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-xs text-slate-600">
                      <Loader2 size={14} className="animate-spin" /> Fetching details from GST records…
                    </div>
                  )}
                  {nc.lookup === 'found' && !gstInactive && (
                    <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
                      Details fetched from GST records. Check them, then add the contact details below.
                    </div>
                  )}
                  {gstInactive && (
                    <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                      <b>This GSTIN is {nc.gstStatus}</b> in GST records. You can still continue, but check with the client first.
                    </div>
                  )}
                  {nc.lookup === 'notFound' && (
                    <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                      <b>No business found for this GSTIN.</b> Check the number, or{' '}
                      <button type="button" onClick={enterManually} className="font-semibold underline">enter the details manually</button>.
                    </div>
                  )}
                  {nc.lookup === 'error' && (
                    <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                      <b>GST service not responding.</b>{' '}
                      <button type="button" onClick={fetchGstin} className="font-semibold underline">Try again</button> or{' '}
                      <button type="button" onClick={enterManually} className="font-semibold underline">enter the details manually</button>.
                    </div>
                  )}

                  {showClientFields && (
                    <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {nc.lookup === 'found' && nc.legalName && (
                        <Field label="Legal name" hint="From GST records">
                          <ReadOnly value={nc.legalName} />
                        </Field>
                      )}
                      <Field
                        label={nc.lookup === 'found' ? 'Trade name (shown on quotation)' : 'Client / company name'}
                        required
                        error={errors.client_name}
                        className={nc.lookup === 'found' && nc.legalName ? '' : 'sm:col-span-2'}
                      >
                        <input
                          value={nc.name}
                          onChange={setNewClient('name')}
                          placeholder="e.g. Sunrise Residency CHS"
                          data-form-error={Boolean(errors.client_name)}
                          className={cn(fieldClass, errors.client_name && errorFieldClass)}
                        />
                      </Field>
                      <Field
                        label="Billing address"
                        required
                        error={errors.client_billingAddress}
                        hint={nc.lookup === 'found' ? 'From GST records. You can edit it.' : undefined}
                        className="sm:col-span-2"
                      >
                        <input
                          value={nc.billingAddress}
                          onChange={setNewClient('billingAddress')}
                          onBlur={fillDeliveryFromBilling}
                          placeholder="Building, street, area, city, PIN"
                          data-form-error={Boolean(errors.client_billingAddress)}
                          className={cn(fieldClass, errors.client_billingAddress && errorFieldClass)}
                        />
                      </Field>
                      {nc.unregistered ? (
                        <Field
                          label="State"
                          required
                          error={errors.client_stateCode}
                          hint={nc.stateCode ? (isInterState ? 'Other state: IGST applies' : 'Same state: CGST + SGST') : 'Decides CGST + SGST or IGST'}
                        >
                          <select
                            value={nc.stateCode}
                            onChange={setNewClient('stateCode')}
                            data-form-error={Boolean(errors.client_stateCode)}
                            className={cn(fieldClass, errors.client_stateCode && errorFieldClass, !nc.stateCode && 'text-slate-400')}
                          >
                            <option value="">Select state</option>
                            {GST_STATES.map((st) => (
                              <option key={st.code} value={st.code} className="text-slate-800">{st.name}</option>
                            ))}
                          </select>
                        </Field>
                      ) : (
                        <Field label="State" hint={`From the GSTIN. ${isInterState ? 'Other state: IGST applies' : 'Same state: CGST + SGST'}`}>
                          <ReadOnly value={`${stateName(gstinState) || 'State'} (${gstinState})`} />
                        </Field>
                      )}
                      <Field label="Site / delivery address" hint="Leave empty if it is the same as billing">
                        <input value={form.siteAddress} onChange={onInput('siteAddress')} placeholder="Same as billing address" className={fieldClass} />
                      </Field>
                    </div>
                  )}

                  <p className="mb-2 text-[11px] font-semibold text-slate-600">
                    Contact details {!nc.unregistered && <span className="font-normal text-slate-400">(GST records don't include these)</span>}
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field label="Contact person" required error={errors.client_contactPerson}>
                      <input
                        value={nc.contactPerson}
                        onChange={setNewClient('contactPerson')}
                        placeholder="Full name"
                        data-form-error={Boolean(errors.client_contactPerson)}
                        className={cn(fieldClass, errors.client_contactPerson && errorFieldClass)}
                      />
                    </Field>
                    <Field label="Phone" required error={errors.client_phone}>
                      <input
                        type="tel"
                        value={nc.phone}
                        onChange={setNewClient('phone')}
                        placeholder="+91 98XXX XXXXX"
                        data-form-error={Boolean(errors.client_phone)}
                        className={cn(fieldClass, errors.client_phone && errorFieldClass)}
                      />
                    </Field>
                    <Field label="Email" error={errors.client_email} hint="Needed to send the quotation">
                      <input
                        type="email"
                        value={nc.email}
                        onChange={setNewClient('email')}
                        placeholder="name@company.com"
                        data-form-error={Boolean(errors.client_email)}
                        className={cn(fieldClass, errors.client_email && errorFieldClass)}
                      />
                    </Field>
                  </div>
                </>
              ) : client ? (
                <>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-slate-600">Client details</p>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Auto-filled from Clients</span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Contact person"><ReadOnly value={client.contactPerson} /></Field>
                    <Field label="Phone"><ReadOnly value={client.phone} /></Field>
                    <Field label="Email"><ReadOnly value={client.email} placeholder="No email on record" /></Field>
                    <Field label="GSTIN" hint={client.gstin && (isInterState ? 'Other state: IGST applies' : 'Same state: CGST + SGST')}>
                      <ReadOnly value={client.gstin} placeholder="Unregistered" />
                    </Field>
                    <Field label="Billing address" className="sm:col-span-2"><ReadOnly value={client.billingAddress} /></Field>
                    <div className="sm:col-span-2">
                      <span className="mb-1 block text-[11px] font-semibold text-slate-600">Site / delivery address</span>
                      {editSite ? (
                        <input autoFocus value={form.siteAddress} onChange={onInput('siteAddress')} placeholder="Enter site address" className={fieldClass} />
                      ) : (
                        <div className="flex min-h-[34px] items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          {form.siteAddress || 'Same as billing'}
                          <button type="button" onClick={() => setEditSite(true)} className="text-[11px] font-semibold text-brand-600 hover:underline">Change</button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-3 text-xs text-slate-500">
                  <User size={14} /> Select a client and their contact person, phone, email, GSTIN and address fill in here.
                  <span className="text-slate-400">Not in the list?</span>
                  <button type="button" onClick={() => switchClientMode('new')} className="font-semibold text-brand-600 hover:underline">Enter a new client</button>
                </div>
              )}
            </div>
          </Card>

          {/* 2. Items */}
          <div data-form-error={Boolean(errors.lines)}>
            <ItemsSection lines={form.lines} onChange={set('lines')} itemMaster={itemMaster} isInterState={isInterState} fieldError={errors.lines} />
          </div>

          {/* 3. Payment terms */}
          <div data-form-error={Boolean(errors.milestones)}>
            <PaymentTermsSection milestones={form.milestones} onChange={set('milestones')} baseAmount={totals.grandTotal} error={errors.milestones} />
          </div>

          {/* 4. Delivery, execution & warranty */}
          <Card title="Delivery, execution & warranty" subtitle="Timelines, warranty and the scope this quotation covers">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Delivery period" hint="From the purchase order date">
                <PeriodInput value={d.deliveryPeriod} unit={d.deliveryUnit} onValue={setDelivery('deliveryPeriod')} onUnit={setDelivery('deliveryUnit')} placeholder="e.g. 2" />
              </Field>
              <Field label="Mobilisation period" hint="Days to start work after site handover">
                <div className="relative">
                  <input type="number" min="0" value={d.mobilisationPeriod} onChange={onDeliveryInput('mobilisationPeriod')} placeholder="e.g. 3" className={cn(fieldClass, 'pr-12')} />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">Days</span>
                </div>
              </Field>
              <Field label="Execution period" hint="Installation, testing and commissioning">
                <PeriodInput value={d.executionPeriod} unit={d.executionUnit} onValue={setDelivery('executionPeriod')} onUnit={setDelivery('executionUnit')} placeholder="e.g. 1" />
              </Field>
              <Field label="Delivery location" hint={client?.billingAddress ? 'Filled from the client address. Change it if delivery goes elsewhere.' : undefined} className="sm:col-span-2 lg:col-span-3">
                <input value={d.deliveryLocation} onChange={onDeliveryInput('deliveryLocation')} placeholder="Client site address" className={fieldClass} />
              </Field>
              <Field label="Warranty period">
                <div className="relative">
                  <input type="number" min="0" value={d.warrantyMonths} onChange={onDeliveryInput('warrantyMonths')} className={cn(fieldClass, 'pr-16')} />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">Months</span>
                </div>
              </Field>
              <div>
                <Field label="Warranty starts from">
                  <select value={d.warrantyStartsFrom} onChange={onDeliveryInput('warrantyStartsFrom')} className={fieldClass}>
                    {warrantyStartOptions.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </Field>
                {/* Kept outside the <label> so a click on it doesn't also focus the select. */}
                <AddMoreButton onClick={() => setAddingScope('warrantyStart')} />
              </div>
              <Field label="Defect liability period">
                <div className="relative">
                  <input type="number" min="0" value={d.defectLiabilityMonths} onChange={onDeliveryInput('defectLiabilityMonths')} className={cn(fieldClass, 'pr-16')} />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">Months</span>
                </div>
              </Field>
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

          {/* 5. Terms & conditions + remarks */}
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
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3">
          <div className="min-w-0 text-xs">
            {errorCount > 0 ? (
              <p className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
                <AlertCircle size={14} /> Fix {errorCount} field{errorCount === 1 ? '' : 's'} before saving
              </p>
            ) : (
              <p className="text-slate-500">
                Quotation total <b className="text-slate-800">{formatINR(totals.grandTotal)}</b> · You can edit a draft until it is sent.
              </p>
            )}
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
            >
              <ChevronLeft size={15} /> Cancel
            </button>
            <button
              type="button"
              onClick={() => save(false)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
            >
              <Save size={15} /> Save as draft
            </button>
            <button
              type="button"
              onClick={() => save(true)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 sm:flex-none"
            >
              <Send size={15} /> Save &amp; send to client
            </button>
          </div>
        </div>
      </div>

      <AddOptionModal
        open={Boolean(addingScope)}
        title={ADD_OPTION_TEXT[addingScope]?.title}
        label={ADD_OPTION_TEXT[addingScope]?.label || ''}
        placeholder={ADD_OPTION_TEXT[addingScope]?.placeholder}
        existing={
          addingScope === 'warrantyStart'
            ? warrantyStartOptions.map((option) => option.label)
            : (addingScope === 'inclusion' ? inclusionOptions : exclusionOptions).map((option) => option.name)
        }
        onClose={closeScopeModal}
        onSave={addScopeOption}
      />
    </div>,
    document.body
  );
}
