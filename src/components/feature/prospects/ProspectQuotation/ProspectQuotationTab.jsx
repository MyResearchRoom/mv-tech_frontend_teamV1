import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
    Ban,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    Eye,
    FileText,
    Filter,
    GitBranch,
    Loader2,
    MoreVertical,
    Pencil,
    Plus,
    Printer,
    Send,
    Trash2,
    XCircle,
} from 'lucide-react';

import { showToast } from '@/store/slices/uiSlice';
import QuotationService, {
    acceptedQuotationSharingFloors,
    FINAL_QUOTATION_STATUS,
    getQuotationErrorMessage,
    OPEN_QUOTATION_STATUSES,
    QUOTATION_STATUS_LABELS as STATUS_LABELS,
    quotationFloorsLabel,
    REVISABLE_QUOTATION_STATUSES,
} from '@/services/quotationService';
import ProspectEstimationService from '@/services/prospectEstimationService';
import MasterDropdownService, { MASTER_TYPE_CODES } from '@/services/masterDropdownService';
import { getProspectTowers } from '@/data/estimationData';
import { Card, MetricCard, StatusPill } from '../ProspectEstimation/EstimationShared';
import CreateQuotationForm, { estimationToQuotationLines } from './CreateQuotationForm';
import ProspectQuotationDetails, { fromQuotationItems, toQuotationBoq } from './ProspectQuotationDetails';
import QuotationActionModal from './QuotationActionModal';
import QuotationInvoice from '@/pdf/Prospect/Quotations/QuotationInvoice';
import CompanyService from '@/services/companyService';
import { toBOQCompany } from '../prospectBOQ/boqData';
import { buildQuotationPdf } from './quotationPdfData';
import QuotationPdfPreview from './QuotationPdfPreview';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const ALL_STATUSES = Object.keys(STATUS_LABELS);
const SCOPE_TYPE_CODES = { inclusion: 'SCOPE_INCLUSION', exclusion: 'SCOPE_EXCLUSION' };
const WARRANTY_START_TYPE_CODE = MASTER_TYPE_CODES.WARRANTY_STARTS_FROM;

const PAGE_SIZE = 10;

const formatINR = (value) => '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const formatDate = (value) => {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime())
        ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        : '—';
};

const boqRefOf = (row) =>
    row.estimation?.estimationCode
        ? `${row.estimation.estimationCode} / V${String(row.estimation.version ?? 1).padStart(2, '0')}`
        : '—';

// What can be done with a quotation in its current status. Older versions are read-only:
// only the latest revision can be edited, sent, accepted, rejected or cancelled.
// Editing a DRAFT changes it; editing any other revisable status saves a new version.
// ACCEPTED is final and locked. lockedBy: code of another accepted quotation that shares a floor
// with this one; then this one can't be edited, sent or accepted (only rejected / cancelled / deleted).
const allowedActions = (row, latest = true, lockedBy = '') => ({
    edit: latest && !lockedBy && (row.status === 'DRAFT' || REVISABLE_QUOTATION_STATUSES.includes(row.status)),
    send: latest && !lockedBy && row.status === 'DRAFT',
    accept: latest && !lockedBy && row.status === 'SENT',
    reject: latest && row.status === 'SENT',
    cancel: latest && OPEN_QUOTATION_STATUSES.includes(row.status),
    delete: latest && row.status === 'DRAFT',
});

const editLabel = (row) => (row.status === 'DRAFT' ? 'Edit' : 'Edit (new version)');

// Marks every row of the full list (all versions):
//   isLatestVersion: highest revision of its quotation number (the only one that can be changed;
//                    what the list shows by default: a tower can have several quotations, one per set of floors)
//   towerLockedBy:   code of another ACCEPTED quotation sharing a floor with it (row is locked)
const markVersions = (rows) => {
    const topRevision = new Map();
    rows.forEach((row) => {
        const key = row.quotationNo || `#${row.id}`;
        topRevision.set(key, Math.max(topRevision.get(key) ?? -Infinity, Number(row.revision) || 0));
    });
    return rows.map((row) => ({
        ...row,
        isLatestVersion: (Number(row.revision) || 0) === topRevision.get(row.quotationNo || `#${row.id}`),
        towerLockedBy: acceptedQuotationSharingFloors(row, rows),
    }));
};

// All-versions view: versions of one quotation together, newest quotation and newest version first.
const byQuotationAndVersion = (a, b) =>
    String(b.quotationNo || '').localeCompare(String(a.quotationNo || '')) ||
    (Number(b.revision) || 0) - (Number(a.revision) || 0);

const ACTION_MESSAGES = {
    send: (q) => `${q.quotationCode} marked as sent.`,
    accept: (q) => `${q.quotationCode} accepted.`,
    reject: (q) => `${q.quotationCode} marked as rejected.`,
    cancel: (q) => `${q.quotationCode} cancelled.`,
    delete: (q) => `${q.quotationCode} deleted.`,
    revise: (q) => `Revision ${q.quotationCode} created as a draft.`,
};

// Close a popover on outside click or Escape.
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


function RowActions({ row, actions, busy }) {
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    const ref = useDismiss(open, close);
    const allowed = allowedActions(row, row.isLatestVersion !== false, row.towerLockedBy);

    const items = [
        { key: 'edit', label: editLabel(row), icon: row.status === 'DRAFT' ? Pencil : GitBranch, show: allowed.edit },
        { key: 'send', label: 'Mark as sent', icon: Send, show: allowed.send },
        { key: 'cancel', label: 'Cancel', icon: Ban, show: allowed.cancel, danger: true },
        { key: 'delete', label: 'Delete', icon: Trash2, show: allowed.delete, danger: true },
    ].filter((item) => item.show);

    return (
        <div className="relative inline-flex items-center gap-1" ref={ref}>
            <button
                type="button"
                onClick={(event) => {
                    event.stopPropagation();
                    actions.onView?.(row);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-brand-600 hover:bg-brand-50"
            >
                <Eye size={13} /> View
            </button>
            {actions.onPrint && (
                <button
                    type="button"
                    onClick={(event) => {
                        event.stopPropagation();
                        actions.onPrint(row);
                    }}
                    title={`Preview, print or download ${row.quotationCode}`}
                    aria-label={`Print ${row.quotationCode}`}
                    className="rounded-md border border-slate-200 p-1 text-slate-500 hover:bg-slate-50 hover:text-brand-600"
                >
                    <Printer size={14} />
                </button>
            )}
            {items.length > 0 && (
                <button
                    type="button"
                    aria-label={`More actions for ${row.quotationCode}`}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    disabled={busy}
                    onClick={(event) => {
                        event.stopPropagation();
                        setOpen((value) => !value);
                    }}
                    className="rounded-md border border-slate-200 p-1 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
                >
                    {busy ? <Loader2 size={14} className="animate-spin" /> : <MoreVertical size={14} />}
                </button>
            )}
            {open && (
                <div role="menu" className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-left shadow-lg">
                    {items.map(({ key, label, icon: Icon, danger }) => (
                        <button
                            key={key}
                            type="button"
                            role="menuitem"
                            onClick={(event) => {
                                event.stopPropagation();
                                close();
                                actions.onAction?.(key, row);
                            }}
                            className={`flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 ${danger ? 'text-rose-600' : 'text-slate-700'
                                }`}
                        >
                            <Icon size={13} /> {label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function StatusFilter({ selected, onChange }) {
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    const ref = useDismiss(open, close);
    const toggle = (status) =>
        onChange(selected.includes(status) ? selected.filter((s) => s !== status) : [...selected, status]);
    const activeCount = selected.length;

    return (
        <div className="relative shrink-0" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
                <Filter size={13} />
                <span className="hidden sm:inline">Filters</span>
                {activeCount > 0 && (
                    <span className="rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold leading-4 text-white">{activeCount}</span>
                )}
            </button>
            {open && (
                <div className="absolute right-0 z-20 mt-1 w-52 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
                    <div className="mb-1 flex items-center justify-between px-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Status</span>
                        {selected.length > 0 && (
                            <button type="button" onClick={() => onChange([])} className="text-[11px] font-semibold text-brand-600 hover:underline">
                                Clear
                            </button>
                        )}
                    </div>
                    {ALL_STATUSES.map((status) => (
                        <label key={status} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50">
                            <input
                                type="checkbox"
                                checked={selected.includes(status)}
                                onChange={() => toggle(status)}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                            />
                            {STATUS_LABELS[status]}
                        </label>
                    ))}
                </div>
            )}
        </div>
    );
}

// "Final" badge on the accepted quotation; "Latest" badge next to the code in the All versions view.
function VersionTag({ row, show }) {
    if (row.status === FINAL_QUOTATION_STATUS) {
        return (
            <span
                title="Accepted: the final version for its floors, locked"
                className="ml-1.5 inline-flex rounded-full bg-emerald-600 px-1.5 py-0.5 align-middle text-[10px] font-semibold text-white"
            >
                Final
            </span>
        );
    }
    if (!show || row.isLatestVersion === false) return null;
    return (
        <span className="ml-1.5 inline-flex rounded-full bg-emerald-50 px-1.5 py-0.5 align-middle text-[10px] font-semibold text-emerald-700">
            Latest
        </span>
    );
}

// Desktop (lg and up): table.
function QuotationTable({ rows, actions, busyId, allVersions }) {
    return (
        <div className="hidden lg:block">
            <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                    <tr className="border-b border-slate-200">
                        <th className="px-4 py-2.5">Quotation</th>
                        <th className="px-2 py-2.5">Tower</th>
                        <th className="px-2 py-2.5">BOQ ref.</th>
                        <th className="px-2 py-2.5 text-right">Amount</th>
                        <th className="px-2 py-2.5">Status</th>
                        <th className="px-2 py-2.5">Valid until</th>
                        <th className="px-2 py-2.5">Created</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => (
                        <tr key={row.id} className={`hover:bg-slate-50 ${allVersions && row.isLatestVersion === false ? 'bg-slate-50/60 text-slate-500' : ''}`}>
                            <td className="max-w-[260px] px-4 py-3">
                                <button type="button" onClick={() => actions.onView(row)} className="font-semibold text-brand-600 hover:underline">
                                    {row.quotationCode}
                                </button>
                                <VersionTag row={row} show={allVersions} />
                                <p className="truncate text-[11px] text-slate-500" title={row.title}>
                                    {row.title}
                                </p>
                            </td>
                            <td className="max-w-[200px] px-2 py-3 text-slate-700">
                                {row.tower?.name || '—'}
                                {quotationFloorsLabel(row) && (
                                    <p className="truncate text-[11px] text-slate-500" title={quotationFloorsLabel(row)}>
                                        {quotationFloorsLabel(row)}
                                    </p>
                                )}
                            </td>
                            <td className="px-2 py-3 text-slate-700">{boqRefOf(row)}</td>
                            <td className="px-2 py-3 text-right font-medium text-slate-800">{formatINR(row.grandTotal)}</td>
                            <td className="px-2 py-3">
                                <StatusPill status={STATUS_LABELS[row.status] || row.status} />
                            </td>
                            <td className="px-2 py-3 text-slate-600">{formatDate(row.validUntil)}</td>
                            <td className="px-2 py-3 text-slate-600">{formatDate(row.createdAt)}</td>
                            <td className="px-4 py-3 text-right">
                                <RowActions row={row} actions={actions} busy={busyId === row.id} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// Mobile and tablet (below lg): cards, 1 column on phones, 2 on tablets.
function QuotationCards({ rows, actions, busyId, allVersions }) {
    return (
        <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2 lg:hidden">
            {rows.map((row) => (
                <article
                    key={row.id}
                    className={`rounded-xl border border-slate-200 p-3 ${allVersions && row.isLatestVersion === false ? 'bg-slate-50/60' : 'bg-white'}`}
                >
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-brand-600">
                                {row.quotationCode}
                                <VersionTag row={row} show={allVersions} />
                            </p>
                            <p className="truncate text-[11px] text-slate-500">{row.title}</p>
                        </div>
                        <StatusPill status={STATUS_LABELS[row.status] || row.status} />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                        <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wide text-slate-400">Tower · BOQ</p>
                            <p className="truncate text-xs text-slate-700">
                                {row.tower?.name || '—'} · {boqRefOf(row)}
                            </p>
                            {quotationFloorsLabel(row) && (
                                <p className="truncate text-[11px] text-slate-500" title={quotationFloorsLabel(row)}>
                                    {quotationFloorsLabel(row)}
                                </p>
                            )}
                        </div>
                        <div className="text-right">
                            <p className="text-[10px] uppercase tracking-wide text-slate-400">Amount</p>
                            <p className="text-sm font-semibold text-slate-900">{formatINR(row.grandTotal)}</p>
                        </div>
                        <div className="col-span-2 text-[11px] text-slate-500">
                            {formatDate(row.quotationDate)} to {formatDate(row.validUntil)}
                        </div>
                    </div>
                    <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
                        <RowActions row={row} actions={actions} busy={busyId === row.id} />
                    </div>
                </article>
            ))}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

const towerKeyOf = (row) => String(row.tower?.id ?? row.towerId ?? '');

function QuotationList({ quotations, projectTowerCount = 0, loading, error, busyId, onRetry, onCreate, onView, onAction, onPrint }) {
    const [query] = useState('');
    const [statusFilter, setStatusFilter] = useState([]);
    const [allVersions, setAllVersions] = useState(false);
    const [towerFilter, setTowerFilter] = useState('');
    const [page, setPage] = useState(1);

    const actions = { onView, onAction, onPrint };

    // The tower filter is offered only when the prospect project has more than one tower.
    const showTowerFilter = projectTowerCount > 1;
    const towerOptions = useMemo(() => {
        const map = new Map();
        quotations.forEach((row) => {
            const key = towerKeyOf(row);
            if (key) map.set(key, row.tower?.name || `Tower ${key}`);
        });
        return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
    }, [quotations]);
    const activeTower = showTowerFilter && towerOptions.some(([id]) => id === towerFilter) ? towerFilter : '';

    // quotations holds every version; by default only the latest version of each quotation is listed.
    const towerLatest = useMemo(() => quotations.filter((row) => row.isLatestVersion), [quotations]);
    const olderCount = quotations.length - towerLatest.length;

    const count = (status) => towerLatest.filter((row) => row.status === status).length;
    const acceptedValue = towerLatest
        .filter((row) => row.status === 'ACCEPTED')
        .reduce((sum, row) => sum + (Number(row.grandTotal) || 0), 0);

    const filtered = useMemo(() => {
        const term = query.trim().toLowerCase();
        const base = allVersions ? [...quotations].sort(byQuotationAndVersion) : towerLatest;
        return base
            .filter((row) => (activeTower ? towerKeyOf(row) === activeTower : true))
            .filter((row) => (statusFilter.length ? statusFilter.includes(row.status) : true))
            .filter((row) =>
                !term
                    ? true
                    : [row.quotationCode, row.title, row.tower?.name, boqRefOf(row), STATUS_LABELS[row.status]]
                        .filter(Boolean)
                        .some((value) => String(value).toLowerCase().includes(term))
            );
    }, [quotations, towerLatest, allVersions, activeTower, query, statusFilter]);

    useEffect(() => setPage(1), [query, statusFilter, allVersions, activeTower]);

    const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const safePage = Math.min(page, pageCount);
    const start = (safePage - 1) * PAGE_SIZE;
    const rows = filtered.slice(start, start + PAGE_SIZE);

    const hasData = !loading && !error && quotations.length > 0;

    return (
        <div className="space-y-4">
            {hasData && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <MetricCard label="Quotations" value={towerLatest.length} hint="Latest version of each" icon={FileText} />
                    <MetricCard label="Drafts" value={count('DRAFT')} hint="Editable" icon={ClipboardCheck} />
                    <MetricCard label="Sent" value={count('SENT')} hint="Awaiting client response" icon={Send} />
                    <MetricCard label="Accepted" value={count('ACCEPTED')} hint={`${formatINR(acceptedValue)} won`} icon={CheckCircle2} />
                </div>
            )}

            <Card
                title="Quotations"
                subtitle="Made from a tower's approved BOQ, for all or some of its floors"
                bodyClassName={hasData ? 'p-0' : ''}
                action={
                    <div className="flex items-center gap-2">
                        {hasData && <StatusFilter selected={statusFilter} onChange={setStatusFilter} />}
                        <button
                            type="button"
                            onClick={onCreate}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Plus size={14} /> Create quotation
                        </button>
                    </div>
                }
            >
                {loading ? (
                    <p className="py-8 text-center text-xs text-slate-500">Loading quotations…</p>
                ) : error ? (
                    <div className="py-8 text-center text-xs text-red-600">
                        {error}
                        <button type="button" onClick={onRetry} className="ml-2 font-semibold text-brand-600 hover:underline">
                            Try again
                        </button>
                    </div>
                ) : !quotations.length ? (
                    <div className="py-8 text-center">
                        <p className="text-sm font-semibold text-slate-800">No quotation yet</p>
                        <p className="mt-1 text-xs text-slate-500">Create a quotation from an approved BOQ to send it to the client.</p>
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-3 py-2.5 sm:px-4">
                            {/* Latest (default, latest version per tower) / All versions */}
                            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="tablist" aria-label="Versions">
                                {[
                                    { value: false, label: 'Latest' },
                                    { value: true, label: 'All versions' },
                                ].map((option) => (
                                    <button
                                        key={option.label}
                                        type="button"
                                        role="tab"
                                        aria-selected={allVersions === option.value}
                                        onClick={() => setAllVersions(option.value)}
                                        className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                                            allVersions === option.value ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                                        }`}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>
                            {showTowerFilter && (
                                <select
                                    value={activeTower}
                                    onChange={(event) => setTowerFilter(event.target.value)}
                                    aria-label="Tower"
                                    disabled={!towerOptions.length}
                                    className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none disabled:opacity-50"
                                >
                                    <option value="">All towers</option>
                                    {towerOptions.map(([id, name]) => (
                                        <option key={id} value={id}>
                                            {name}
                                        </option>
                                    ))}
                                </select>
                            )}
                            {statusFilter.map((status) => (
                                <button
                                    key={status}
                                    type="button"
                                    onClick={() => setStatusFilter(statusFilter.filter((s) => s !== status))}
                                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                    {STATUS_LABELS[status]} <XCircle size={11} />
                                </button>
                            ))}
                        </div>

                        {rows.length === 0 ? (
                            <div className="py-8 text-center">
                                <p className="text-sm font-semibold text-slate-800">No quotations match</p>
                                {!allVersions && olderCount > 0 && (
                                    <p className="mt-1 text-xs text-slate-500">
                                        Older versions are hidden; choose “All versions” to include them.
                                    </p>
                                )}
                                {(statusFilter.length > 0 || activeTower) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setStatusFilter([]);
                                            setTowerFilter('');
                                        }}
                                        className="mt-2 text-xs font-semibold text-brand-600 hover:underline"
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </div>
                        ) : (
                            <>
                                <QuotationTable rows={rows} actions={actions} busyId={busyId} allVersions={allVersions} />
                                <QuotationCards rows={rows} actions={actions} busyId={busyId} allVersions={allVersions} />
                            </>
                        )}

                        {filtered.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500">
                                <span>
                                    Showing {start + 1}–{start + rows.length} of {filtered.length}{' '}
                                    {allVersions ? `version${filtered.length === 1 ? '' : 's'}` : `quotation${filtered.length === 1 ? '' : 's'}`}
                                </span>
                                {pageCount > 1 && (
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={safePage === 1}
                                            onClick={() => setPage(safePage - 1)}
                                            aria-label="Previous page"
                                            className="rounded-md border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                        >
                                            <ChevronLeft size={14} />
                                        </button>
                                        <span className="font-semibold text-slate-700">
                                            {safePage} / {pageCount}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={safePage === pageCount}
                                            onClick={() => setPage(safePage + 1)}
                                            aria-label="Next page"
                                            className="rounded-md border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                        >
                                            <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </Card>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Details loader: quotation + its reference BOQ lines + revisions     */
/* ------------------------------------------------------------------ */

// Also used read-only (no buildActions) in a client's Approved Quotations tab.
export function QuotationDetailsView({ quotationId, reloadKey, onLoaded, buildActions, lockedByOf, onOpenRevision, onBack, prospect }) {
    const [state, setState] = useState({ loading: true, error: '', quotation: null });
    // PDF preview (QuotationInvoice: Download PDF and Print) and the company block for its header
    const [pdfOpen, setPdfOpen] = useState(false);
    const [company, setCompany] = useState(null);
    const [boq, setBoq] = useState({ loading: true, error: '', lines: [], charges: [] });
    const [revisions, setRevisions] = useState([]);
    const [retry, setRetry] = useState(0);
    const [boqRetry, setBoqRetry] = useState(0);

    useEffect(() => {
        let active = true;
        setState((current) => ({ ...current, loading: true, error: '' }));
        QuotationService.getById(quotationId)
            .then((quotation) => {
                if (!active) return;
                setState({ loading: false, error: '', quotation });
                onLoaded?.(quotation);
            })
            .catch((error) => active && setState({ loading: false, error: getQuotationErrorMessage(error, 'Unable to load the quotation.'), quotation: null }));
        return () => {
            active = false;
        };
        // onLoaded is a stable callback from the tab
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [quotationId, reloadKey, retry]);

    const towerName = state.quotation?.tower?.name;
    const quotationNo = state.quotation?.quotationNo;
    const ownItems = state.quotation?.items;
    // A quotation keeps its own BOQ lines; one made before that uses its reference BOQ's lines.
    const estimationId = ownItems?.length ? null : state.quotation?.estimation?.id;

    useEffect(() => {
        if (ownItems?.length) setBoq({ loading: false, error: '', own: true, ...fromQuotationItems(ownItems, towerName) });
    }, [ownItems, towerName]);

    useEffect(() => {
        if (!estimationId) return undefined;
        let active = true;
        setBoq({ loading: true, error: '', lines: [], charges: [] });
        ProspectEstimationService.getItems(estimationId)
            .then((data) => active && setBoq({ loading: false, error: '', ...toQuotationBoq(data, towerName) }))
            .catch((error) =>
                active && setBoq({ loading: false, error: getQuotationErrorMessage(error, 'Unable to load the BOQ items.'), lines: [], charges: [] })
            );
        return () => {
            active = false;
        };
    }, [estimationId, towerName, boqRetry]);

    useEffect(() => {
        if (!quotationNo) return undefined;
        let active = true;
        QuotationService.getRevisions(quotationNo)
            .then((rows) => active && setRevisions(Array.isArray(rows) ? rows : []))
            .catch(() => active && setRevisions([]));
        return () => {
            active = false;
        };
    }, [quotationNo, reloadKey]);

    // Company details for the PDF header, loaded the first time the preview opens.
    // A failure keeps the name-only block (same as the BOQ PDF).
    const companyId = prospect?.companyId ?? prospect?.company?.id ?? null;
    useEffect(() => {
        if (!pdfOpen || !companyId || company) return undefined;
        let active = true;
        CompanyService.getCompanyDetailsById(companyId)
            .then((record) => active && setCompany(record))
            .catch((error) => console.error('Quotation PDF company details error:', error));
        return () => {
            active = false;
        };
    }, [pdfOpen, companyId, company]);

    const pdfDoc = useMemo(
        () =>
            pdfOpen && state.quotation
                ? buildQuotationPdf({ quotation: state.quotation, boq, prospect, company: toBOQCompany(company) })
                : null,
        [pdfOpen, state.quotation, boq, prospect, company]
    );

    if (state.loading && !state.quotation) {
        return <p className="rounded-xl border border-slate-200 bg-white py-10 text-center text-xs text-slate-500">Loading quotation…</p>;
    }
    if (!state.quotation) {
        return (
            <div className="rounded-xl border border-slate-200 bg-white py-10 text-center text-xs text-red-600">
                {state.error}
                <button type="button" onClick={() => setRetry((n) => n + 1)} className="ml-2 font-semibold text-brand-600 hover:underline">
                    Try again
                </button>
                <button type="button" onClick={onBack} className="ml-3 font-semibold text-slate-600 hover:underline">
                    Back to list
                </button>
            </div>
        );
    }

    // Only the newest revision can be revised.
    const latest = revisions.length ? revisions[revisions.length - 1].id === state.quotation.id : true;

    // Preview / Print / Download PDF: any status and version, once the BOQ lines are loaded.
    const pdfAction = {
        key: 'pdf',
        label: boq.loading ? 'Loading items…' : 'Preview & Print',
        icon: Printer,
        onClick: () => setPdfOpen(true),
        disabled: boq.loading || Boolean(boq.error) || !(boq.lines?.length || boq.charges?.length),
    };

    return (
        <>
            <ProspectQuotationDetails
                quotation={state.quotation}
                boq={{ ...boq, onRetry: () => setBoqRetry((n) => n + 1) }}
                revisions={revisions}
                actions={[pdfAction, ...(buildActions ? buildActions(state.quotation, latest) : [])]}
                lockedBy={lockedByOf ? lockedByOf(state.quotation) : ''}
                onOpenRevision={onOpenRevision}
                onBack={onBack}
            />
            <QuotationInvoice open={pdfOpen && Boolean(pdfDoc)} onClose={() => setPdfOpen(false)} doc={pdfDoc} />
        </>
    );
}

/* ------------------------------------------------------------------ */
/* Tab: list, create / edit form and details                           */
/* ------------------------------------------------------------------ */

// initialQuotationId: open that quotation's details first (a link from a client's approved quotations).
export default function ProspectQuotationTab({ prospect, initialQuotationId = null }) {
    const dispatch = useDispatch();
    const notify = useCallback((message, type = 'success') => dispatch(showToast({ type, message })), [dispatch]);
    const prospectId = prospect?.id;

    // 'list' | 'form' | 'details'
    const [view, setView] = useState(initialQuotationId ? 'details' : 'list');
    const [viewingId, setViewingId] = useState(initialQuotationId);
    const [detailsReload, setDetailsReload] = useState(0);
    // Edit mode: the DRAFT quotation being edited.
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [openingEditId, setOpeningEditId] = useState(null);

    // List (latest revision of each quotation)
    const [quotations, setQuotations] = useState([]);
    const [listLoading, setListLoading] = useState(true);
    const [listError, setListError] = useState('');
    const [listReload, setListReload] = useState(0);

    // Form options
    const [approved, setApproved] = useState([]);
    const [scopeOptions, setScopeOptions] = useState({ inclusion: [], exclusion: [] });
    const [warrantyStartOptions, setWarrantyStartOptions] = useState([]);
    const [optionsLoading, setOptionsLoading] = useState(false);
    const [optionsError, setOptionsError] = useState('');
    const [optionsReload, setOptionsReload] = useState(0);

    // Status action modal
    const [action, setAction] = useState(null); // { kind, quotation }
    // Quotation printed from the list (print icon): its PDF preview
    const [printingId, setPrintingId] = useState(null);
    const [actionBusy, setActionBusy] = useState(false);
    const [actionError, setActionError] = useState('');
    const [reviseBoqs, setReviseBoqs] = useState({ loading: false, options: [] });

    /* ---------------- list ---------------- */

    useEffect(() => {
        if (!prospectId) return undefined;
        let active = true;
        setListLoading(true);
        setListError('');
        // every version; the list shows the latest per tower unless "All versions" is chosen
        QuotationService.list({ prospectId, limit: 'all' })
            .then(({ data }) => active && setQuotations(markVersions(data)))
            .catch((error) => active && setListError(getQuotationErrorMessage(error, 'Unable to load the quotations.')))
            .finally(() => active && setListLoading(false));
        return () => {
            active = false;
        };
    }, [prospectId, listReload]);

    const refreshList = () => setListReload((n) => n + 1);

    // A floor can be in one ACCEPTED quotation: other quotations sharing its floors are locked.
    const lockedByOf = useCallback(
        (quotation) => acceptedQuotationSharingFloors(quotation, quotations),
        [quotations]
    );

    /* ---------------- form options ---------------- */

    useEffect(() => {
        if (view !== 'form' || !prospectId) return undefined;
        let active = true;
        setOptionsLoading(true);
        setOptionsError('');
        Promise.all([
            QuotationService.getApprovedEstimations({ prospectId }),
            MasterDropdownService.getGroupedByType([...Object.values(SCOPE_TYPE_CODES), WARRANTY_START_TYPE_CODE]),
        ])
            .then(([estimations, grouped]) => {
                if (!active) return;
                setApproved(Array.isArray(estimations) ? estimations : []);
                setScopeOptions({
                    inclusion: grouped[SCOPE_TYPE_CODES.inclusion] || [],
                    exclusion: grouped[SCOPE_TYPE_CODES.exclusion] || [],
                });
                setWarrantyStartOptions(grouped[WARRANTY_START_TYPE_CODE] || []);
            })
            .catch((error) => active && setOptionsError(getQuotationErrorMessage(error, 'Unable to load the towers, BOQs, scope and warranty options.')))
            .finally(() => active && setOptionsLoading(false));
        return () => {
            active = false;
        };
    }, [view, prospectId, optionsReload]);

    // Towers that have an approved BOQ. A tower is blocked only when an open (draft / sent) or
    // accepted quotation covers all of its floors; otherwise its remaining floors can be quoted
    // (the form's floor picker shows which floors are taken).
    const towerOptions = useMemo(() => {
        const wholeTowerBy = new Map(
            quotations
                .filter(
                    (row) =>
                        row.isLatestVersion &&
                        row.allFloors !== false &&
                        (OPEN_QUOTATION_STATUSES.includes(row.status) || row.status === FINAL_QUOTATION_STATUS)
                )
                // the accepted one wins when a tower has both
                .sort((a, b) => Number(a.status === FINAL_QUOTATION_STATUS) - Number(b.status === FINAL_QUOTATION_STATUS))
                .map((row) => [String(row.tower?.id), `${row.quotationCode} (${STATUS_LABELS[row.status].toLowerCase()}, all floors)`])
        );
        const towers = new Map();
        approved.forEach((estimation) => {
            if (towers.has(estimation.towerId)) return;
            towers.set(estimation.towerId, {
                id: estimation.towerId,
                name: estimation.towerName || `Tower ${estimation.towerId}`,
                blockedBy: wholeTowerBy.get(String(estimation.towerId)) || '',
            });
        });
        return [...towers.values()];
    }, [approved, quotations]);

    // Floors of an approved estimation's tower: per-floor quantities and which floors are taken.
    const editingId = editing?.id;
    const loadBoqFloors = useCallback(
        (estimationId) =>
            QuotationService.getEstimationFloors(estimationId, editingId).catch((error) => {
                throw new Error(getQuotationErrorMessage(error, 'Unable to load the floors of the BOQ.'));
            }),
        [editingId]
    );

    // BOQ lines of an approved estimation, for the form's editable BOQ items.
    const loadBoqLines = useCallback(
        (estimationId) =>
            ProspectEstimationService.getItems(estimationId)
                .then(estimationToQuotationLines)
                .catch((error) => {
                    throw new Error(getQuotationErrorMessage(error, 'Unable to load the BOQ items.'));
                }),
        []
    );

    const addScopeOption = useCallback(async (kind, name) => {
        try {
            const saved = await MasterDropdownService.addValue({ typeCode: SCOPE_TYPE_CODES[kind], name });
            const option = { id: saved.id, name: saved.name || name };
            setScopeOptions((current) => ({
                ...current,
                [kind]: [...current[kind], option].sort((a, b) => String(a.name).localeCompare(String(b.name))),
            }));
            return option;
        } catch (error) {
            throw new Error(getQuotationErrorMessage(error, 'Unable to save option.'));
        }
    }, []);
    /* ---------------- navigation ---------------- */

    const openList = () => {
        setView('list');
        setViewingId(null);
        setEditing(null);
    };
    const openDetails = (id) => {
        setViewingId(id);
        setView('details');
    };
    const openCreate = () => {
        setEditing(null);
        setView('form');
    };
    const openEdit = async (row) => {
        // The list rows have no payment terms / scope / terms: load the full quotation.
        if (row.paymentTerms) {
            setEditing(row);
            setView('form');
            return;
        }
        setOpeningEditId(row.id);
        try {
            const full = await QuotationService.getById(row.id);
            const lockedBy = lockedByOf(full);
            if (!allowedActions(full, true, lockedBy).edit) {
                notify(
                    full.status === FINAL_QUOTATION_STATUS
                        ? `${full.quotationCode} is accepted. It is the final version and can't be edited.`
                        : lockedBy
                            ? `${lockedBy} is already accepted for some of the same floors, so ${full.quotationCode} can't be edited.`
                            : `${full.quotationCode} is ${STATUS_LABELS[full.status]?.toLowerCase()} and can't be edited.`,
                    'error'
                );
                refreshList();
                return;
            }
            setEditing(full);
            setView('form');
        } catch (error) {
            notify(getQuotationErrorMessage(error, 'Unable to open the quotation.'), 'error');
        } finally {
            setOpeningEditId(null);
        }
    };

    const saveQuotation = async (body) => {
        setSaving(true);
        try {
            const { data, message } = editing
                ? await QuotationService.update(editing.id, body)
                : await QuotationService.create({ ...body, prospectId });
            notify(message || `Quotation ${data.quotationCode} saved as a draft.`);
            refreshList();
            setEditing(null);
            setDetailsReload((n) => n + 1);
            openDetails(data.id);
        } catch (error) {
            notify(getQuotationErrorMessage(error, 'Unable to save the quotation.'), 'error');
        } finally {
            setSaving(false);
        }
    };

    /* ---------------- status actions ---------------- */

    const startAction = (kind, quotation) => {
        if (kind === 'edit') return openEdit(quotation);
        setActionError('');
        setAction({ kind, quotation });
        if (kind === 'revise') {
            setReviseBoqs({ loading: true, options: [] });
            QuotationService.getApprovedEstimations({ prospectId, towerId: quotation.tower?.id })
                .then((options) => setReviseBoqs({ loading: false, options: Array.isArray(options) ? options : [] }))
                .catch((error) => {
                    setReviseBoqs({ loading: false, options: [] });
                    setActionError(getQuotationErrorMessage(error, 'Unable to load the approved BOQs.'));
                });
        }
        return undefined;
    };

    const closeAction = useCallback(() => {
        setAction(null);
        setActionError('');
    }, []);

    const confirmAction = async (values) => {
        if (!action) return;
        const { kind, quotation } = action;
        setActionBusy(true);
        setActionError('');
        try {
            const calls = {
                send: () => QuotationService.send(quotation.id),
                accept: () => QuotationService.accept(quotation.id, values.remarks),
                reject: () => QuotationService.reject(quotation.id, values.reason),
                cancel: () => QuotationService.cancel(quotation.id, values.remarks),
                delete: () => QuotationService.remove(quotation.id),
                revise: () => QuotationService.revise(quotation.id, values),
            };
            const { data, message } = await calls[kind]();
            notify(message || ACTION_MESSAGES[kind](data?.quotationCode ? data : quotation));
            setAction(null);
            refreshList();

            if (kind === 'delete') {
                // Deleting a draft revision brings back the one it replaced: open that, else go to the list.
                if (view === 'details' && quotation.previousQuotationId) openDetails(quotation.previousQuotationId);
                else openList();
            } else if (kind === 'revise') {
                openDetails(data.id);
            } else if (view === 'details') {
                setDetailsReload((n) => n + 1);
            }
        } catch (error) {
            setActionError(getQuotationErrorMessage(error));
        } finally {
            setActionBusy(false);
        }
    };

    // Buttons in the details header for the quotation's status.
    const buildActions = (quotation, latest) => {
        const allowed = allowedActions(quotation, latest, lockedByOf(quotation));
        const run = (kind) => () => startAction(kind, quotation);
        return [
            allowed.edit && {
                key: 'edit',
                label: openingEditId ? 'Opening…' : editLabel(quotation),
                icon: quotation.status === 'DRAFT' ? Pencil : GitBranch,
                onClick: run('edit'),
                disabled: Boolean(openingEditId),
            },
            allowed.send && { key: 'send', label: 'Mark as sent', icon: Send, tone: 'primary', onClick: run('send') },
            allowed.accept && { key: 'accept', label: 'Accept', icon: CheckCircle2, tone: 'success', onClick: run('accept') },
            allowed.reject && { key: 'reject', label: 'Reject', icon: XCircle, tone: 'danger', onClick: run('reject') },
            allowed.cancel && { key: 'cancel', label: 'Cancel quotation', icon: Ban, tone: 'danger', onClick: run('cancel') },
            allowed.delete && { key: 'delete', label: 'Delete', icon: Trash2, tone: 'danger', onClick: run('delete') },
        ].filter(Boolean);
    };

    const actionModal = (
        <QuotationActionModal
            open={Boolean(action)}
            kind={action?.kind}
            quotation={action?.quotation}
            boqOptions={reviseBoqs.options}
            boqLoading={reviseBoqs.loading}
            busy={actionBusy}
            error={actionError}
            onConfirm={confirmAction}
            onClose={closeAction}
        />
    );

    /* ---------------- render ---------------- */

    if (!prospectId) {
        return <p className="rounded-xl border border-slate-200 bg-white py-10 text-center text-xs text-slate-500">Prospect not loaded.</p>;
    }

    if (view === 'form') {
        return (
            <CreateQuotationForm
                key={editing?.id ?? 'new'}
                initialQuotation={editing}
                onLoadBoqLines={loadBoqLines}
                onLoadBoqFloors={loadBoqFloors}
                towerOptions={towerOptions}
                boqOptions={approved}
                inclusionOptions={scopeOptions.inclusion}
                exclusionOptions={scopeOptions.exclusion}
                warrantyStartOptions={warrantyStartOptions}                optionsLoading={optionsLoading}
                optionsError={optionsError}
                onRetryOptions={() => setOptionsReload((n) => n + 1)}
                onAddScopeOption={addScopeOption}
                saving={saving}
                onCancel={() => (editing ? openDetails(editing.id) : openList())}
                onSave={saveQuotation}
            />
        );
    }

    if (view === 'details' && viewingId) {
        return (
            <>
                <QuotationDetailsView
                    quotationId={viewingId}
                    reloadKey={detailsReload}
                    buildActions={buildActions}
                    lockedByOf={lockedByOf}
                    onOpenRevision={openDetails}
                    onBack={openList}
                    prospect={prospect}
                />
                {actionModal}
            </>
        );
    }

    return (
        <>
            <QuotationList
                quotations={quotations}
                projectTowerCount={getProspectTowers(prospect).length}
                loading={listLoading}
                error={listError}
                busyId={openingEditId}
                onRetry={refreshList}
                onCreate={openCreate}
                onView={(row) => openDetails(row.id)}
                onAction={startAction}
                onPrint={(row) => setPrintingId(row.id)}
            />
            {actionModal}
            {printingId && (
                <QuotationPdfPreview quotationId={printingId} prospect={prospect} onClose={() => setPrintingId(null)} />
            )}
        </>
    );
}
