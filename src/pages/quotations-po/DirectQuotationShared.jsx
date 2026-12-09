import { ChevronDown } from 'lucide-react';

import { cn } from '@/utils/helpers';
import {
  isInterStateClient,
  stateName,
  clientStateCode,
  MOCK_EXCLUSION_OPTIONS,
  MOCK_INCLUSION_OPTIONS,
  PERIOD_UNIT_LABELS,
  WARRANTY_START_LABELS,
  amountInWords,
  calcTotals,
  lineFigures,
  textToTerms,
} from '../../models/quotation/CreateQuotationModal';

/* Shared by QuotationsPage, DirectQuotationDetails and DirectQuotationInvoice. */

// Backend status → label used by StatusPill. Add "Sent" to STATUS_STYLES if it is not there yet.
export const STATUS_LABELS = { DRAFT: 'Draft', SENT: 'Sent', ACCEPTED: 'Accepted', REJECTED: 'Rejected', EXPIRED: 'Expired' };

export const fullCode = (q) => `${q.code}/R${String(q.revision || 0).padStart(2, '0')}`;

const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const daysUntil = (iso) => Math.round((new Date(iso) - startOfDay()) / 86400000);
export const formatDate = (iso) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
};
export const formatWhen = (iso) => {
  const d = new Date(iso);
  if (startOfDay(d).getTime() === startOfDay().getTime()) {
    return `Today, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  }
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};

// A sent quotation past its validity shows as Expired.
export const effectiveStatus = (q) => (q.status === 'SENT' && daysUntil(q.validUntil) < 0 ? 'EXPIRED' : q.status);

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const period = (value, unit) => (value === '' || value == null ? null : `${value} ${(PERIOD_UNIT_LABELS[unit] || unit || '').toLowerCase()}`);

/**
 * Turn a saved quotation (the shape CreateQuotationModal returns) into everything the
 * details page and PDF show: client, line figures, totals, milestone amounts, scope names, terms.
 */
export function hydrateQuotation(
  q,
  { clients = [], inclusionOptions = MOCK_INCLUSION_OPTIONS, exclusionOptions = MOCK_EXCLUSION_OPTIONS } = {}
) {
  // Saved quotations carry a copy of the client (q.client). Older rows only have clientId, so look those up.
  const fromMaster = clients.find((c) => String(c.id) === String(q.clientId));
  const base = q.client?.name ? q.client : fromMaster || q.client || {};
  const client = { ...base, stateName: stateName(clientStateCode(base)) };
  const isNewClient = q.clientMode === 'new' || (!q.clientId && Boolean(q.client?.name));
  const isInterState = isInterStateClient(client);
  const lines = (q.lines || []).map((line, i) => ({ ...line, rowId: line.rowId || `l${i}`, figures: lineFigures(line) }));
  const totals = calcTotals(lines, isInterState);
  const nameOf = (options) => (id) => options.find((o) => o.id === id)?.name || `Option #${id}`;
  const d = q.delivery || {};
  return {
    ...q,
    client,
    isNewClient,
    isInterState,
    lines,
    items: lines.filter((l) => l.lineType !== 'OTHER_CHARGE'),
    charges: lines.filter((l) => l.lineType === 'OTHER_CHARGE'),
    totals: { ...totals, inWords: amountInWords(totals.grandTotal) },
    milestones: (q.milestones || []).map((m) => ({ ...m, amount: round2((totals.grandTotal * (Number(m.percent) || 0)) / 100) })),
    deliveryText: {
      delivery: period(d.deliveryPeriod, d.deliveryUnit),
      mobilisation: d.mobilisationPeriod ? `${d.mobilisationPeriod} days` : null,
      execution: period(d.executionPeriod, d.executionUnit),
      location: d.deliveryLocation || null,
      warranty: d.warrantyMonths ? `${d.warrantyMonths} months from the ${(WARRANTY_START_LABELS[d.warrantyStartsFrom] || d.warrantyStartsFrom || 'date of handover').toLowerCase()}` : null,
      defectLiability: d.defectLiabilityMonths ? `${d.defectLiabilityMonths} months` : null,
    },
    inclusionNames: (q.inclusions || []).map(nameOf(inclusionOptions)),
    exclusionNames: (q.exclusions || []).map(nameOf(exclusionOptions)),
    terms: textToTerms(q.termsText),
    status: effectiveStatus(q),
  };
}

/* ------------------------------------------------------------------ */
/* UI building blocks (same look as ProspectQuotationDetails)          */
/* ------------------------------------------------------------------ */

// Card whose header expands and collapses the body. `action` sits outside the toggle button.
export function CollapsibleSection({ id, title, subtitle, icon: Icon, summary, action, open, onToggle, children, bodyClassName }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className={cn('flex items-center gap-2 bg-slate-50 pr-4 transition hover:bg-slate-100', open && 'border-b border-slate-200')}>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`${id}-body`}
          className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left"
        >
          <ChevronDown size={16} className={cn('shrink-0 text-brand-600 transition-transform', !open && '-rotate-90')} />
          {Icon && (
            <span className="hidden h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 sm:grid">
              <Icon size={14} />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">{title}</span>
            {subtitle && <span className="block truncate text-[11px] text-slate-500">{subtitle}</span>}
          </span>
          {summary && <span className="shrink-0 text-right">{summary}</span>}
        </button>
        {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      </div>
      {open && (
        <div id={`${id}-body`} className={cn('p-4', bodyClassName)}>
          {children}
        </div>
      )}
    </section>
  );
}

export function InfoItem({ label, children, className }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 break-words text-xs font-medium text-slate-800">{children || '—'}</dd>
    </div>
  );
}

export function SummaryFigure({ label, value }) {
  return (
    <>
      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="block text-sm font-semibold text-slate-900">{value}</span>
    </>
  );
}
