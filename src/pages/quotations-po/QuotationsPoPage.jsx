import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FilePen,
  FileText,
  GitBranch,
  MoreVertical,
  Pencil,
  Plus,
  Printer,
  Search,
  Send,
  X,
  XCircle,
} from 'lucide-react';

import { cn } from '@/utils/helpers';
import { showToast } from '@/store/slices/uiSlice';
// Shared pieces from the Internal Estimation tab. Adjust this path to where EstimationShared.jsx lives.
import { MetricCard, StatusPill, inputClass } from '@/components/feature/prospects/ProspectEstimation/EstimationShared';
import CreateQuotationModal, { MOCK_CLIENTS, MOCK_ITEM_MASTER, formatINR } from '../../models/quotation/CreateQuotationModal';
import DirectQuotationDetails from './DirectQuotationDetails';
import DirectQuotationInvoice, { buildDirectQuotationDocData } from '../../pdf/QuotationMain/DirectQuotationInvoice';
import { CollapsibleSection, STATUS_LABELS, daysUntil, formatDate, fullCode, hydrateQuotation } from './DirectQuotationShared';

/* ------------------------------------------------------------------ */
/* Mock data (replace with API data)                                   */
/* ------------------------------------------------------------------ */

// Saved quotations in the same shape CreateQuotationModal returns. Totals are worked out from the lines.
const fromMaster = (itemId, quantity, overrides = {}) => {
  const item = MOCK_ITEM_MASTER.find((i) => i.id === itemId);
  return {
    lineType: 'ITEM',
    itemId,
    name: item.name,
    itemCode: item.itemCode,
    brand: item.brand,
    modelNumber: item.modelNumber,
    hsnCode: item.hsnCode,
    unit: item.unit,
    quantity,
    unitPrice: item.rate,
    gstRate: item.gstRate,
    ...overrides,
  };
};
const charge = (name, amount, gstRate = 18) => ({ lineType: 'OTHER_CHARGE', itemId: '', name, unit: '', quantity: 1, unitPrice: amount, gstRate });
const DELIVERY = { deliveryPeriod: '1', deliveryUnit: 'WEEKS', deliveryLocation: '', mobilisationPeriod: '3', executionPeriod: '1', executionUnit: 'WEEKS', warrantyMonths: '12', warrantyStartsFrom: 'HANDOVER', defectLiabilityMonths: '12' };
const HALF_HALF = [{ id: 'm1', name: 'Advance with purchase order', percent: 50 }, { id: 'm2', name: 'On delivery / installation', percent: 50 }];
const TERMS = '1. Prices are ex-warehouse unless transport is listed as a charge.\n2. Warranty as per manufacturer.\n3. Payment shall be made according to the agreed milestones.';
const base = { siteAddress: '', remarks: '', milestones: HALF_HALF, delivery: DELIVERY, inclusions: [101, 102], exclusions: [201, 202], termsText: TERMS };

export const MOCK_DIRECT_QUOTATIONS = [
  // A client typed in through "New client": no clientId, details kept on the quotation only.
  { ...base, id: 'dq13', code: 'QTN-0013', revision: 0, clientMode: 'new', clientId: '', client: { name: 'Shanti Nagar CHS', contactPerson: 'Mr. A. Patil (Secretary)', phone: '+91 98901 22334', email: 'shantinagarchs@example.com', gstin: '', stateCode: '27', billingAddress: 'Shanti Nagar, Kalyani Nagar, Pune 411006' }, title: 'Extinguisher refilling – 18 nos', status: 'DRAFT', sentAt: null, quotationDate: '2026-12-08', validUntil: '2027-01-07', createdAt: '2026-12-08', lines: [fromMaster('i62', 18, { unitPrice: 650, name: 'ABC extinguisher 6 kg – refilling' })], inclusions: [101], exclusions: [] },
  { ...base, id: 'dq12', code: 'QTN-0012', revision: 0, clientId: 'c1', title: 'Annual maintenance contract – 40 extinguishers', status: 'DRAFT', sentAt: null, quotationDate: '2026-12-05', validUntil: '2027-01-06', createdAt: '2026-12-05', lines: [fromMaster('s04', 1)], inclusions: [101], exclusions: [] },
  { ...base, id: 'dq11', code: 'QTN-0011', revision: 1, clientId: 'c2', title: 'Smoke detector replacement, Level 2', status: 'SENT', sentAt: '2026-12-05', quotationDate: '2026-12-05', validUntil: '2027-01-04', createdAt: '2026-12-04', lines: [fromMaster('i20', 60)] },
  { ...base, id: 'dq10', code: 'QTN-0010', revision: 0, clientId: 'c3', title: 'Hose reel supply – 12 nos', status: 'SENT', sentAt: '2026-12-03', quotationDate: '2026-12-03', validUntil: '2026-12-10', createdAt: '2026-12-03', lines: [fromMaster('i70', 12)], milestones: [{ id: 'm1', name: '100% advance', percent: 100 }] },
  { ...base, id: 'dq09', code: 'QTN-0009', revision: 0, clientId: 'c4', title: 'Sprinkler heads – supply & installation', status: 'ACCEPTED', sentAt: '2026-11-28', quotationDate: '2026-11-27', validUntil: '2026-12-28', createdAt: '2026-11-27', lines: [fromMaster('i80', 400, { unitPrice: 399 }), charge('Transport to Sanand', 3500)], siteAddress: 'Warehouse 3, Sanand GIDC, Ahmedabad', milestones: [{ id: 'm1', name: 'Advance with purchase order', percent: 30 }, { id: 'm2', name: 'On delivery of material at site', percent: 40 }, { id: 'm3', name: 'On testing & commissioning', percent: 30 }], delivery: { ...DELIVERY, deliveryPeriod: '3', executionPeriod: '2', deliveryLocation: 'Warehouse 3, Sanand GIDC, Ahmedabad' }, inclusions: [101, 102, 103], exclusions: [201, 202, 203], remarks: 'Rates held for orders placed within the validity period.' },
  { ...base, id: 'dq08', code: 'QTN-0008', revision: 2, clientId: 'c5', title: 'Fire alarm panel servicing', status: 'REJECTED', sentAt: '2026-11-20', quotationDate: '2026-11-20', validUntil: '2026-12-20', createdAt: '2026-11-18', lines: [fromMaster('s05', 1)] },
  { ...base, id: 'dq07', code: 'QTN-0007', revision: 0, clientId: 'c5', title: 'ABC extinguishers 6 kg – 25 nos', status: 'ACCEPTED', sentAt: '2026-11-18', quotationDate: '2026-11-17', validUntil: '2026-12-18', createdAt: '2026-11-17', lines: [fromMaster('i62', 25)] },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const STATUS_CHIPS = ['ALL', 'DRAFT', 'SENT', 'ACCEPTED', 'REJECTED'];
const DATE_RANGES = { ALL: 'All time', D30: 'Last 30 days', MONTH: 'This month' };
const PAGE_SIZE = 10;

const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const nextNumber = (rows, prefix, pad) => {
  const max = rows.reduce((top, r) => Math.max(top, Number(String(r.code).match(/(\d+)$/)?.[1]) || 0), 0);
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
};

const btnSmall = 'inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50';
const btnPrimarySmall = 'inline-flex items-center gap-1 rounded-md bg-brand-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-700';

/* ------------------------------------------------------------------ */
/* Row "more" menu                                                     */
/* ------------------------------------------------------------------ */

function RowMenu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  if (items.length === 0) return null;
  return (
    <div ref={ref} className="relative inline-block">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="More actions" className="inline-flex items-center rounded-md border border-slate-200 p-1 text-slate-500 hover:bg-slate-50">
        <MoreVertical size={14} />
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-slate-200 bg-white py-1 text-left shadow-lg">
          {items.map(({ label, icon: Icon, onClick, danger }) => (
            <button
              key={label}
              type="button"
              onClick={() => { setOpen(false); onClick(); }}
              className={cn('flex w-full items-center gap-2 px-3 py-1.5 text-xs hover:bg-slate-50', danger ? 'text-red-600' : 'text-slate-700')}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function QuotationsPage({ clients = MOCK_CLIENTS, itemMaster = MOCK_ITEM_MASTER }) {
  const dispatch = useDispatch();
  const notify = (message, type = 'success') => dispatch(showToast({ type, message }));

  // Replace with QuotationService.listDirect() once the API exists.
  const [quotations, setQuotations] = useState(MOCK_DIRECT_QUOTATIONS);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [clientFilter, setClientFilter] = useState('');
  const [dateRange, setDateRange] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Modal state: { quotation? }
  const [modal, setModal] = useState(null);

  const clientsById = useMemo(() => Object.fromEntries(clients.map((c) => [c.id, c])), [clients]);

  // Rows with client, item names and totals worked out (see hydrateQuotation).
  const rows = useMemo(
    () => quotations.map((q) => hydrateQuotation(q, { clients })),
    [quotations, clients],
  );
  const rawById = (id) => quotations.find((q) => q.id === id);

  // Which page is showing, and which quotation the print preview has open.
  const [detailsId, setDetailsId] = useState(null);
  const [printId, setPrintId] = useState(null);
  const printRow = rows.find((q) => q.id === printId);
  const printDoc = useMemo(() => (printRow ? buildDirectQuotationDocData(printRow) : null), [printRow]);

  // The section starts open; its header bar collapses it.
  const [listOpen, setListOpen] = useState(true);

  /* ---------- metrics ---------- */
  const metrics = useMemo(() => {
    const count = (s) => rows.filter((q) => q.status === s).length;
    const accepted = rows.filter((q) => q.status === 'ACCEPTED');
    const expiring = rows.filter((q) => q.status === 'SENT' && daysUntil(q.validUntil) <= 7);
    return {
      drafts: count('DRAFT'),
      sent: count('SENT'),
      accepted: accepted.length,
      acceptedValue: accepted.reduce((s, q) => s + q.totals.grandTotal, 0),
      expiring: expiring.length,
    };
  }, [rows]);

  /* ---------- filtering ---------- */
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const now = startOfDay();
    return rows
      .filter((q) => statusFilter === 'ALL' || q.status === statusFilter)
      .filter((q) => !clientFilter || q.clientId === clientFilter)
      .filter((q) => {
        if (dateRange === 'ALL') return true;
        const d = new Date(q.createdAt);
        if (dateRange === 'D30') return (now - d) / 86400000 <= 30;
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
      .filter((q) => {
        if (!term) return true;
        return [fullCode(q), q.title, q.client.name, q.client.contactPerson].some((v) => v?.toLowerCase().includes(term));
      })
      .sort((a, b) => b.code.localeCompare(a.code));
  }, [rows, statusFilter, clientFilter, dateRange, search]);

  useEffect(() => setPage(1), [statusFilter, clientFilter, dateRange, search]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const chipCount = (s) => (s === 'ALL' ? rows.length : rows.filter((q) => q.status === s).length);

  /* ---------- actions ---------- */
  const setStatus = (id, status, message) => {
    setQuotations((list) => list.map((q) => (q.id === id ? { ...q, status, sentAt: status === 'SENT' ? new Date().toISOString().slice(0, 10) : q.sentAt } : q)));
    notify(message);
  };

  // Always reopen the saved record, not the display row.
  const openEdit = (id) => {
    const q = rawById(id);
    setModal({ quotation: q });
  };
  const openRevision = (id) => {
    const q = rawById(id);
    setModal({ quotation: { ...q, revision: (q.revision || 0) + 1, isRevision: true } });
  };

  const handleSave = (payload, { send }) => {
    const status = send ? 'SENT' : 'DRAFT';
    const { isRevision: _isRevision, ...form } = payload;
    // Keep the whole form on the row so Edit / Revise can reopen it.
    const row = {
      ...form,
      id: payload.id || `dq-${Date.now()}`,
      status,
      sentAt: send ? new Date().toISOString().slice(0, 10) : null,
      createdAt: payload.createdAt || new Date().toISOString().slice(0, 10),
    };
    setQuotations((list) => (list.some((r) => r.id === row.id) ? list.map((r) => (r.id === row.id ? row : r)) : [row, ...list]));
    setModal(null);
    notify(send ? `${fullCode(row)} sent to ${row.client?.name || clientsById[row.clientId]?.name}` : `${fullCode(row)} saved as draft`);
  };

  const viewQuotation = (q) => setDetailsId(q.id);
  const printQuotation = (q) => setPrintId(q.id);

  /* ---------- modals (shared by list and details) ---------- */
  const modals = (
    <>
      <CreateQuotationModal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        onSave={handleSave}
        clients={clients}
        itemMaster={itemMaster}
        initialQuotation={modal?.quotation || null}
        quotationCode={nextNumber(quotations, 'QTN-', 4)}
      />
      <DirectQuotationInvoice
        open={Boolean(printDoc)}
        doc={printDoc}
        onClose={() => setPrintId(null)}
        onSend={
          printRow?.status === 'DRAFT'
            ? () => {
                setStatus(printRow.id, 'SENT', `${fullCode(printRow)} sent to ${printRow.client.name}`);
                setPrintId(null);
              }
            : undefined
        }
      />
    </>
  );

  /* ---------- details page ---------- */
  const detailsRow = detailsId && rows.find((q) => q.id === detailsId);
  if (detailsRow) {
    const label = fullCode(detailsRow);
    return (
      <>
        <DirectQuotationDetails
          quotation={detailsRow}
          onBack={() => setDetailsId(null)}
          onPrint={() => setPrintId(detailsRow.id)}
          onEdit={() => openEdit(detailsRow.id)}
          onSend={() => setStatus(detailsRow.id, 'SENT', `${label} sent to ${detailsRow.client.name}`)}
          onMarkAccepted={() => setStatus(detailsRow.id, 'ACCEPTED', `${label} marked accepted`)}
          onMarkRejected={() => setStatus(detailsRow.id, 'REJECTED', `${label} marked rejected`)}
          onRevise={() => openRevision(detailsRow.id)}
        />
        {modals}
      </>
    );
  }

  /* ---------- list page ---------- */
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quotations</h1>
          <p className="mt-1 text-sm text-slate-500">Quotations created directly for clients. Project quotations (Estimation → BOQ → Quotation) stay inside each Prospect.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setModal({})} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700">
            <Plus size={14} /> New quotation
          </button>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <MetricCard label="Total quotations" value={rows.length} hint="Latest revision of each" icon={FileText} />
        <MetricCard label="Drafts" value={metrics.drafts} hint="Created, not sent yet" icon={FilePen} />
        <MetricCard label="Sent to client" value={metrics.sent} hint="Awaiting client response" icon={Send} />
        <MetricCard label="Accepted" value={metrics.accepted} hint={`${formatINR(metrics.acceptedValue, 0)} won`} icon={CheckCircle2} />
        <MetricCard label="Expiring soon" value={metrics.expiring} hint="Valid for 7 days or less" icon={Clock} />
      </div>

      {/* Quotations */}
      <CollapsibleSection
        id="quotations"
        icon={FileText}
        open={listOpen}
        onToggle={() => setListOpen((o) => !o)}
        title={
          <span className="inline-flex items-center gap-2">
            All quotations
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{rows.length}</span>
          </span>
        }
        subtitle="Direct quotations created for clients"
        bodyClassName="p-0"
        action={
          <button type="button" onClick={() => notify('Export coming soon', 'info')} className={btnSmall}>
            <Download size={12} /> Export list
          </button>
        }
      >
        <div className="flex flex-col gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_CHIPS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs',
                  statusFilter === s ? 'border-brand-600 bg-brand-600 font-semibold text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
                )}
              >
                {s === 'ALL' ? 'All' : STATUS_LABELS[s]} · {chipCount(s)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search quotation, client…"
                className="h-8 w-56 rounded-md border border-slate-300 pl-8 pr-2 text-xs placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>
            <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} aria-label="Client" className={cn(inputClass, 'h-8 py-1 text-xs')}>
              <option value="">All clients</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={dateRange} onChange={(e) => setDateRange(e.target.value)} aria-label="Date range" className={cn(inputClass, 'h-8 py-1 text-xs')}>
              {Object.entries(DATE_RANGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>

        {pageRows.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-slate-500">
            No quotations match these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-xs">
              <thead className="text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Quotation</th>
                  <th className="px-3 py-2.5">Client</th>
                  <th className="px-3 py-2.5">Title</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Sent on</th>
                  <th className="px-3 py-2.5">Valid until</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageRows.map((q) => {
                  const { client, status } = q;
                  const days = daysUntil(q.validUntil);
                  const validClass = status === 'SENT' && days <= 7 ? 'font-semibold text-amber-700' : ['REJECTED', 'EXPIRED'].includes(status) ? 'text-slate-400' : 'text-slate-700';
                  const menu = [
                    ...(status === 'SENT' ? [
                      { label: 'Mark accepted', icon: CheckCircle2, onClick: () => setStatus(q.id, 'ACCEPTED', `${fullCode(q)} marked accepted`) },
                      { label: 'Mark rejected', icon: XCircle, onClick: () => setStatus(q.id, 'REJECTED', `${fullCode(q)} marked rejected`), danger: true },
                    ] : []),
                    ...(status !== 'DRAFT' ? [{ label: 'Create revision', icon: GitBranch, onClick: () => openRevision(q.id) }] : []),
                  ];
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/60">
                      <td className="whitespace-nowrap px-4 py-3">
                        <button type="button" onClick={() => viewQuotation(q)} className="font-semibold text-brand-600 hover:underline">{fullCode(q)}</button>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-900">{client?.name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{client?.contactPerson}</p>
                      </td>
                      <td className="max-w-[260px] px-3 py-3 text-slate-700">{q.title}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-slate-900">{formatINR(q.totals.grandTotal, 0)}</td>
                      <td className="px-3 py-3"><StatusPill status={STATUS_LABELS[status] || status} /></td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-700">{q.sentAt ? formatDate(q.sentAt) : <span className="text-slate-400">—</span>}</td>
                      <td className={cn('whitespace-nowrap px-3 py-3', validClass)}>{formatDate(q.validUntil)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {status === 'DRAFT' ? (
                            <>
                              <button type="button" onClick={() => openEdit(q.id)} className={btnSmall}><Pencil size={12} /> Edit</button>
                              <button type="button" onClick={() => setStatus(q.id, 'SENT', `${fullCode(q)} sent to ${client?.name}`)} className={btnPrimarySmall}><Send size={12} /> Send</button>
                            </>
                          ) : (
                            <>
                              <button type="button" onClick={() => viewQuotation(q)} className={cn(btnSmall, 'text-brand-600')}><Eye size={12} /> View</button>
                              <button type="button" onClick={() => printQuotation(q)} aria-label="Print" className={cn(btnSmall, 'px-1.5 text-brand-600')}><Printer size={12} /></button>
                            </>
                          )}
                          <RowMenu items={menu} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-600">
          <span>
            Showing {filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} quotations
          </span>
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={page === 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page" className="rounded-md border border-slate-200 bg-white p-1 disabled:opacity-40"><ChevronLeft size={14} /></button>
            <span className="rounded-md bg-brand-600 px-2 py-0.5 font-semibold text-white">{page}</span>
            <button type="button" disabled={page === pageCount} onClick={() => setPage((p) => p + 1)} aria-label="Next page" className="rounded-md border border-slate-200 bg-white p-1 disabled:opacity-40"><ChevronRight size={14} /></button>
          </div>
        </div>
      </CollapsibleSection>

      {modals}
    </div>
  );
}
