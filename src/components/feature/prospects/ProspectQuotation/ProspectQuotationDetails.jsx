import { Fragment, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleCheck,
  CircleX,
  ClipboardList,
  CreditCard,
  FileText,
  Package,
  Truck,
} from 'lucide-react';

import { cn } from '@/utils/helpers';
import { QUOTATION_STATUS_LABELS as STATUS_LABELS, quotationFloorsLabel } from '@/services/quotationService';
import { StatusPill } from '../ProspectEstimation/EstimationShared';
import { PERIOD_UNIT_LABELS } from './CreateQuotationForm';


const num = (value) => Number(value) || 0;


export const toQuotationBoq = (itemsData, towerName) => ({
  lines: (itemsData?.items || []).map((item) => {
    const master = item.masterListItem || {};
    const qty = num(item.quantity);
    return {
      id: item.id,
      itemCode: master.itemCode || '',
      hsn: master.hsnCode || '—',
      material: item.masterListName || master.productName || item.name || `Item #${item.masterListId ?? item.id}`,
      brand: master.brand || '—',
      model: master.modelNumber || '',
      unit: master.unit || item.unit || 'Nos',
      qty,
      rate: num(item.unitPrice),
      gstPct: num(item.gstRate ?? master.gstRate),
      labourRate: num(item.labourInstallationCharge),
      labourGstPct: num(item.labourInstallationGstPercent ?? master.gstForLabourAndInstallationCharges),
      towers: [{ towerName: towerName || '—', qty }],
    };
  }),
  charges: (itemsData?.otherCharges || []).map((charge) => ({
    id: charge.id,
    name: charge.name || 'Additional charge',
    amount: charge.taxableAmount != null ? num(charge.taxableAmount) : (num(charge.quantity) || 1) * num(charge.unitPrice),
    gstPct: num(charge.gstRate),
  })),
});


export const fromQuotationItems = (items, towerName) => ({
  lines: (items || [])
    .filter((item) => item.lineType !== 'OTHER_CHARGE')
    .map((item) => {
      const qty = num(item.quantity);
      return {
        id: item.id,
        itemCode: item.itemCode || '',
        hsn: item.hsnCode || '—',
        material: item.name || `Item #${item.masterListId ?? item.id}`,
        brand: item.brand || '—',
        model: item.modelNumber || '',
        unit: item.unit || 'Nos',
        qty,
        rate: num(item.unitPrice),
        gstPct: num(item.gstRate),
        labourRate: num(item.labourInstallationCharge),
        labourGstPct: num(item.labourInstallationGstPercent),
        towers: [{ towerName: towerName || '—', qty }],
      };
    }),
  charges: (items || [])
    .filter((item) => item.lineType === 'OTHER_CHARGE')
    .map((item) => ({
      id: item.id,
      name: item.name || 'Additional charge',
      amount: num(item.taxableAmount),
      gstPct: num(item.gstRate),
    })),
});

const period = (value, unit) =>
  value === null || value === undefined || value === '' ? '' : `${value} ${PERIOD_UNIT_LABELS[unit] || unit || ''}`.trim();


const money = (value) =>
  '₹' + Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

const round2 = (value) => Math.round(value * 100) / 100;

// Amount, GST, labour and final for a quantity of one BOQ line.
const lineFigures = (item, qty = item.qty) => {
  const amount = round2(qty * item.rate);
  const gst = round2((amount * (item.gstPct || 0)) / 100);
  const labour = round2(qty * (item.labourRate || 0));
  const labourGst = round2((labour * (item.labourGstPct || 0)) / 100);
  return { amount, gst, labour, labourGst, final: round2(amount + gst + labour + labourGst) };
};

const buildTotals = (items, charges) => {
  const lines = items.map((item) => ({ ...item, ...lineFigures(item) }));
  const sum = (rows, key) => round2(rows.reduce((total, row) => total + (row[key] || 0), 0));

  const chargeRows = charges.map((charge) => {
    const gst = round2((charge.amount * (charge.gstPct || 0)) / 100);
    return { ...charge, gst, final: round2(charge.amount + gst) };
  });

  // Quantity per unit, e.g. { Nos: 27, nos: 11 }.
  const qtyByUnit = lines.reduce((acc, line) => ({ ...acc, [line.unit]: (acc[line.unit] || 0) + line.qty }), {});

  const materials = {
    amount: sum(lines, 'amount'),
    gst: sum(lines, 'gst'),
    labour: sum(lines, 'labour'),
    labourGst: sum(lines, 'labourGst'),
    final: sum(lines, 'final'),
  };
  const extra = { amount: sum(chargeRows, 'amount'), gst: sum(chargeRows, 'gst'), final: sum(chargeRows, 'final') };

  return {
    lines,
    chargeRows,
    qtyByUnit,
    materials,
    extra,
    beforeGst: round2(materials.amount + materials.labour + extra.amount),
    totalGst: round2(materials.gst + materials.labourGst + extra.gst),
    grandTotal: round2(materials.final + extra.final),
  };
};

/* ------------------------------------------------------------------ */
/* Building blocks                                                     */
/* ------------------------------------------------------------------ */

// Card-style section whose header bar expands and collapses the body.
function CollapsibleSection({ id, title, subtitle, icon: Icon, summary, open, onToggle, children, bodyClassName }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`${id}-body`}
        className={cn(
          'flex w-full items-center gap-3 bg-slate-50 px-4 py-3 text-left transition hover:bg-slate-100',
          open && 'border-b border-slate-200'
        )}
      >
        <ChevronDown size={16} className={cn('shrink-0 text-brand-600 transition-transform', !open && '-rotate-90')} />
        {Icon && (
          <span className="hidden h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 sm:grid">
            <Icon size={14} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-800">{title}</span>
          {subtitle && <span className="block truncate text-[11px] text-slate-500">{subtitle}</span>}
        </span>
        {summary && <span className="shrink-0 text-right">{summary}</span>}
      </button>
      {open && (
        <div id={`${id}-body`} className={cn('p-4', bodyClassName)}>
          {children}
        </div>
      )}
    </section>
  );
}

function SummaryFigure({ label, value }) {
  return (
    <>
      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="block text-sm font-semibold text-slate-900">{value}</span>
    </>
  );
}

function InfoItem({ label, children, className }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 break-words text-xs font-medium text-slate-800">{children || '—'}</dd>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* BOQ items                                                           */
/* ------------------------------------------------------------------ */

// Same rows and columns as the quotation PDF: per item a heading row, its material supply row
// and its installation row (own GST %), then additional charges and a TOTAL row.
const amt = (value) =>
  (Number(value) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pctText = (value) => `${Number(value) || 0}%`;

function QuotationLineTable({ lines, chargeRows }) {
  const sum = (rows, key) => round2(rows.reduce((total, row) => total + (row[key] || 0), 0));
  const taxable = round2(sum(lines, 'amount') + sum(lines, 'labour') + sum(chargeRows, 'amount'));
  const gst = round2(sum(lines, 'gst') + sum(lines, 'labourGst') + sum(chargeRows, 'gst'));
  const total = round2(sum(lines, 'final') + sum(chargeRows, 'final'));

  const cell = 'border-r border-slate-100 px-3 py-2.5';
  const num = 'whitespace-nowrap text-right';
  const Row = ({ label, hsn, qty, rate, taxableValue, gstPct, gstAmt, rowTotal }) => (
    <tr className="border-b border-slate-100">
      <td className={cell}>{label}</td>
      <td className={cell}>{hsn}</td>
      <td className={cn(cell, num)}>{qty}</td>
      <td className={cn(cell, num)}>{amt(rate)}</td>
      <td className={cn(cell, num)}>{amt(taxableValue)}</td>
      <td className={cn(cell, num)}>{pctText(gstPct)}</td>
      <td className={cn(cell, num)}>{amt(gstAmt)}</td>
      <td className={cn('px-3 py-2.5 font-semibold text-slate-900', num)}>{amt(rowTotal)}</td>
    </tr>
  );

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full min-w-[820px] text-left text-xs text-slate-700">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
          <tr className="border-b border-slate-200">
            <th className="px-3 py-2.5">Description</th>
            <th className="w-20 px-3 py-2.5">HSN</th>
            <th className="w-24 px-3 py-2.5 text-right">Qty</th>
            <th className="w-28 px-3 py-2.5 text-right">Rate</th>
            <th className="w-32 px-3 py-2.5 text-right">Taxable</th>
            <th className="w-16 px-3 py-2.5 text-right">GST %</th>
            <th className="w-28 px-3 py-2.5 text-right">GST amt.</th>
            <th className="w-32 px-3 py-2.5 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((row, index) => {
            const qty = `${row.qty} ${row.unit}`;
            const detail = [row.brand && row.brand !== '—' ? row.brand : '', row.model].filter(Boolean).join(' / ');
            return (
              <Fragment key={row.id ?? index}>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  <td colSpan={8} className="px-3 py-2">
                    <span className="font-semibold text-slate-900">
                      {index + 1}. {row.material}
                    </span>
                    {detail && <span className="text-slate-500"> · {detail}</span>}
                  </td>
                </tr>
                <Row
                  label="Material supply"
                  hsn={row.hsn && row.hsn !== '—' ? row.hsn : '—'}
                  qty={qty}
                  rate={row.rate}
                  taxableValue={row.amount}
                  gstPct={row.gstPct}
                  gstAmt={row.gst}
                  rowTotal={row.amount + row.gst}
                />
                {row.labourRate > 0 && (
                  <Row
                    label="Installation"
                    hsn="—"
                    qty={qty}
                    rate={row.labourRate}
                    taxableValue={row.labour}
                    gstPct={row.labourGstPct}
                    gstAmt={row.labourGst}
                    rowTotal={row.labour + row.labourGst}
                  />
                )}
              </Fragment>
            );
          })}
          {chargeRows.map((row, index) => (
            <Row
              key={row.id ?? row.name}
              label={`${lines.length + index + 1}. ${row.name}`}
              hsn="—"
              qty="1 Lot"
              rate={row.amount}
              taxableValue={row.amount}
              gstPct={row.gstPct}
              gstAmt={row.gst}
              rowTotal={row.final}
            />
          ))}
        </tbody>
        <tfoot className="bg-slate-50 font-semibold text-slate-900">
          <tr className="border-t border-slate-200">
            <td colSpan={4} className="px-3 py-2.5">TOTAL</td>
            <td className="whitespace-nowrap px-3 py-2.5 text-right">{amt(taxable)}</td>
            <td />
            <td className="whitespace-nowrap px-3 py-2.5 text-right">{amt(gst)}</td>
            <td className="whitespace-nowrap px-3 py-2.5 text-right">{amt(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function GrandSummary({ towerName, t }) {
  const rows = [
    ['Materials amount', t.materials.amount],
    ['GST on materials', t.materials.gst],
    ['Labour & installation', t.materials.labour],
    ['GST on labour & installation', t.materials.labourGst],
    ['Additional charges', t.extra.amount],
    ['GST on additional charges', t.extra.gst],
  ];
  return (
    <div className="mt-4 flex flex-col-reverse gap-4 border-t border-slate-200 pt-4 md:flex-row md:items-end md:justify-between">
      <div className="flex gap-6">
        <div>
          <p className="text-[11px] text-slate-500">Amount before GST</p>
          <p className="text-sm font-semibold text-slate-900">{money(t.beforeGst)}</p>
          <p className="text-[10px] text-slate-400">incl. labour & installation</p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Total GST</p>
          <p className="text-sm font-semibold text-slate-900">{money(t.totalGst)}</p>
        </div>
      </div>
      <div className="w-full md:max-w-sm">
        <dl className="space-y-1.5 text-xs">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-slate-600">{label}</dt>
              <dd className="font-medium text-slate-900">{money(value)}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-center justify-between gap-4 rounded-lg bg-brand-600 px-4 py-2.5 text-white">
          <span className="text-sm font-semibold">{towerName ? `${towerName} grand total` : 'Grand total'}</span>
          <span className="text-base font-bold">{money(t.grandTotal)}</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

const SECTION_IDS = ['basic', 'boq', 'payment', 'delivery', 'terms'];

const formatDateTime = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';
};

const ACTION_TONES = {
  primary: 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700',
  success: 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700',
  danger: 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50',
  default: 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
};

// Who did what and when: created, sent, accepted / rejected.
function StatusTimeline({ quotation }) {
  const events = [
    { label: 'Created', at: quotation.createdAt, by: quotation.createdBy?.name },
    { label: 'Sent to client', at: quotation.sentAt, by: quotation.sentBy?.name },
    { label: 'Accepted', at: quotation.acceptedAt, by: quotation.acceptedBy?.name },
    { label: 'Rejected', at: quotation.rejectedAt, by: quotation.rejectedBy?.name, note: quotation.rejectedReason },
  ].filter((event) => event.at);
  if (!events.length) return null;
  return (
    <ol className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
      {events.map((event) => (
        <li key={event.label} className="min-w-0">
          <span className="font-semibold text-slate-700">{event.label}</span> {formatDateTime(event.at)}
          {event.by && <span> · {event.by}</span>}
          {event.note && <span className="block text-rose-600">Reason: {event.note}</span>}
        </li>
      ))}
    </ol>
  );
}

/**
 * quotation: GET /quotation/getById/:id
 * boq:       { loading, error, lines, charges, onRetry } from the reference BOQ (GET /prospectEstimation/:id/items)
 * revisions: GET /quotation/revisions/:quotationNo (oldest first)
 * actions:   [{ key, label, icon, tone: 'primary' | 'success' | 'danger' | 'default', onClick }]
 * lockedBy:  code of another quotation already accepted for this tower ('' when none)
 */
export default function ProspectQuotationDetails({
  quotation,
  boq = { loading: false, error: '', lines: [], charges: [] },
  revisions = [],
  actions = [],
  lockedBy = '',
  onOpenRevision,
  onBack,
}) {
  // Basic details and BOQ items start open; the user expands the other sections as needed.
  const [openSections, setOpenSections] = useState(() => new Set(['basic', 'boq']));
  const allOpen = openSections.size === SECTION_IDS.length;
  const toggleSection = (id) =>
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () => setOpenSections(allOpen ? new Set() : new Set(SECTION_IDS));

  const totals = useMemo(() => buildTotals(boq.lines || [], boq.charges || []), [boq.lines, boq.charges]);

  const towerName = quotation.tower?.name || '';
  const estimation = quotation.estimation || {};
  const boqRef = estimation.estimationCode
    ? `${estimation.estimationCode} / V${String(estimation.version ?? 1).padStart(2, '0')}`
    : '';
  // The saved quotation amount (snapshot of the approved BOQ, less any discount).
  const grandTotal = Number(quotation.grandTotal) || totals.grandTotal;
  const discount = Number(quotation.discountAmount) || 0;
  const payment = quotation.paymentTerms || [];
  const paymentPercent = round2(payment.reduce((sum, term) => sum + (Number(term.percent) || 0), 0));
  const delivery = quotation.delivery || {};
  const code = quotation.quotationCode || '—';
  const terms = (quotation.termsAndConditions || []).map((term) => term.termText);
  const inclusions = (quotation.scopeInclusions || []).map((scope) => scope.name);
  const exclusions = (quotation.scopeExclusions || []).map((scope) => scope.name);
  // boq.own: the lines are this version's own (quantities / rates may differ from the BOQ).
  // Otherwise they are the estimation as saved now; show a note if its total differs from the quotation snapshot.
  const boqDiffers = !boq.own && !boq.loading && totals.lines.length > 0 && Math.abs(totals.grandTotal - Number(quotation.estimationTotal || 0)) > 1;
  const changedFromBoq = boq.own && Math.abs(totals.grandTotal - Number(quotation.estimationTotal || 0)) > 1;
  const estimationChanged = estimation.currentStatus && estimation.currentStatus !== 'APPROVED';
  // Older versions are read-only; only the latest one can be changed.
  const latestRevision = revisions.length ? revisions[revisions.length - 1] : null;
  const olderVersion = latestRevision && latestRevision.id !== quotation.id;
  // Accepted = the final version for the tower, locked.
  const isFinal = quotation.status === 'ACCEPTED';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to quotations"
              className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-all text-base font-semibold text-slate-900">{code}</h2>
              <StatusPill status={STATUS_LABELS[quotation.status] || quotation.status} />
            </div>
            <p className="mt-0.5 text-xs text-slate-600">{quotation.title}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
              <span>{towerName || '—'}</span>
              <span className="text-slate-300">•</span>
              <span>{boqRef || '—'}</span>
              <span className="text-slate-300">•</span>
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={12} /> {formatDate(quotation.quotationDate)} to {formatDate(quotation.validUntil)}
              </span>
            </p>
          </div>
          <div className="w-full text-left sm:w-auto sm:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Grand total</p>
            <p className="text-lg font-bold text-slate-900">{money(grandTotal)}</p>
            {discount > 0 && <p className="text-[10px] text-slate-500">after {money(discount)} discount</p>}
          </div>
        </div>

        <StatusTimeline quotation={quotation} />

        {actions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 [&>button]:flex-1 sm:[&>button]:flex-none">
            {actions.map(({ key, label, icon: Icon, tone = 'default', onClick, disabled }) => (
              <button
                key={key}
                type="button"
                onClick={onClick}
                disabled={disabled}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
                  ACTION_TONES[tone]
                )}
              >
                {Icon && <Icon size={14} />} {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {isFinal && (
        <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 size={14} className="mt-px shrink-0" />
          <span>
            <strong>{code}</strong> is accepted. It is the final version for {towerName || 'this tower'} and is locked: it can't be
            edited or revised, and no other quotation can be made for this tower.
          </span>
        </p>
      )}

      {!isFinal && lockedBy && (
        <p className="flex items-start gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          <AlertCircle size={14} className="mt-px shrink-0 text-slate-500" />
          <span>
            <strong>{lockedBy}</strong> is already accepted for {towerName || 'this tower'}. This quotation is read-only.
          </span>
        </p>
      )}

      {olderVersion && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          <AlertCircle size={14} className="shrink-0 text-slate-500" />
          <span className="min-w-0 flex-1">
            This is an older version and is read-only. The latest version is <strong>{latestRevision.quotationCode}</strong>.
          </span>
          {onOpenRevision && (
            <button type="button" onClick={() => onOpenRevision(latestRevision.id)} className="font-semibold text-brand-600 hover:underline">
              Open latest version
            </button>
          )}
        </div>
      )}

      {estimationChanged && !isFinal && !lockedBy && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertCircle size={14} className="mt-px shrink-0" />
          The reference BOQ {boqRef} is now {String(estimation.currentStatus).toLowerCase()}. Amounts on this quotation are
          the ones saved when it was made. Create a revision to quote the latest approved BOQ.
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={toggleAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          {allOpen ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
          {allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>

      {/* 1. Basic details */}
      <CollapsibleSection
        id="basic"
        title="Basic details"
        subtitle="Quotation information and the BOQ it is based on"
        icon={FileText}
        open={openSections.has('basic')}
        onToggle={() => toggleSection('basic')}
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoItem label="Tower">{towerName}</InfoItem>
          <InfoItem label="Floors">{quotationFloorsLabel(quotation)}</InfoItem>
          <InfoItem label="Quotation date">{formatDate(quotation.quotationDate)}</InfoItem>
          <InfoItem label="Valid until">{formatDate(quotation.validUntil)}</InfoItem>
          <InfoItem label="Quotation title" className="sm:col-span-2 lg:col-span-3">{quotation.title}</InfoItem>
          <InfoItem label="Reference BOQ">{boqRef ? `${boqRef} · ${money(quotation.estimationTotal)}` : ''}</InfoItem>
          <InfoItem label="Quotation no.">{code}</InfoItem>
          <InfoItem label="Created">
            {formatDate(quotation.createdAt)}
            {quotation.createdBy?.name ? ` · ${quotation.createdBy.name}` : ''}
          </InfoItem>
          {quotation.remarks && (
            <InfoItem label="Remarks" className="sm:col-span-2 lg:col-span-3">{quotation.remarks}</InfoItem>
          )}
        </dl>

        {revisions.length > 1 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Versions ({revisions.length})</p>
            <div className="flex flex-wrap gap-2">
              {revisions.map((revision) => {
                const current = revision.id === quotation.id;
                return (
                  <button
                    key={revision.id}
                    type="button"
                    disabled={current}
                    onClick={() => onOpenRevision?.(revision.id)}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px]',
                      current ? 'border-brand-300 bg-brand-50' : 'border-slate-200 bg-white hover:bg-slate-50'
                    )}
                  >
                    <span className="font-semibold text-slate-800">R{revision.revision}</span>
                    <StatusPill status={STATUS_LABELS[revision.status] || revision.status} />
                    <span className="text-slate-500">{money(revision.grandTotal)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </CollapsibleSection>

      {/* 2. BOQ items */}
      <CollapsibleSection
        id="boq"
        title="BOQ items"
        subtitle={`${totals.lines.length} materials · ${boqRef}`}
        icon={Package}
        open={openSections.has('boq')}
        onToggle={() => toggleSection('boq')}
        summary={<SummaryFigure label="Grand total" value={money(grandTotal)} />}
      >
        {boq.loading ? (
          <p className="py-6 text-center text-xs text-slate-500">Loading BOQ items…</p>
        ) : boq.error ? (
          <div className="py-6 text-center text-xs text-rose-600">
            {boq.error}
            {boq.onRetry && (
              <button type="button" onClick={boq.onRetry} className="ml-2 font-semibold text-brand-600 hover:underline">
                Try again
              </button>
            )}
          </div>
        ) : totals.lines.length ? (
          <>
            {changedFromBoq && (
              <p className="mb-3 flex items-start gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-800">
                <AlertCircle size={13} className="mt-px shrink-0" />
                Quantities or rates on this version were changed. Reference BOQ {boqRef} is {money(quotation.estimationTotal)};
                this version is {money(totals.grandTotal)}.
              </p>
            )}
            {boqDiffers && (
              <p className="mb-3 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                <AlertCircle size={13} className="mt-px shrink-0" />
                The lines below are the BOQ as it is now ({money(totals.grandTotal)}). The quotation keeps the amount saved
                when it was made ({money(quotation.estimationTotal)}).
              </p>
            )}
            <QuotationLineTable lines={totals.lines} chargeRows={totals.chargeRows} />
            <GrandSummary towerName={towerName} t={totals} />
          </>
        ) : (
          <p className="py-6 text-center text-xs text-slate-500">No BOQ items on this quotation.</p>
        )}
      </CollapsibleSection>

      {/* 3. Payment terms */}
      <CollapsibleSection
        id="payment"
        title="Payment terms"
        subtitle={`${payment.length} milestone${payment.length === 1 ? '' : 's'}`}
        icon={CreditCard}
        open={openSections.has('payment')}
        onToggle={() => toggleSection('payment')}
      >
        {payment.length ? (
          <>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <div className="hidden grid-cols-[40px_minmax(0,1fr)_110px_140px] gap-3 border-b border-slate-200 bg-slate-100 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:grid">
                <span>#</span>
                <span>Milestone</span>
                <span className="text-right">Percentage</span>
                <span className="text-right">Amount</span>
              </div>
              <div className="divide-y divide-slate-100">
                {payment.map((term, index) => (
                  <div
                    key={term.id ?? index}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-3 py-2.5 text-xs sm:grid-cols-[40px_minmax(0,1fr)_110px_140px] sm:px-4"
                  >
                    <span className="hidden text-slate-500 sm:block">{index + 1}</span>
                    <span className="font-semibold text-slate-800">{term.milestoneName}</span>
                    <span className="text-right text-slate-500 sm:text-slate-700">{term.percent}%</span>
                    <span className="col-span-2 text-[11px] text-slate-500 sm:col-span-1 sm:text-right sm:text-xs sm:font-medium sm:text-slate-900">
                      {money(term.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className={cn('inline-flex items-center gap-1.5 text-xs font-semibold', paymentPercent === 100 ? 'text-emerald-700' : 'text-amber-700')}>
                <CheckCircle2 size={14} /> {paymentPercent}% {paymentPercent === 100 ? 'complete' : 'allocated'}
              </p>
              <div className="text-right">
                <p className="text-[11px] text-slate-500">Total amount</p>
                <p className="text-base font-semibold text-slate-900">
                  {money(payment.reduce((sum, term) => sum + (Number(term.amount) || 0), 0))}
                </p>
              </div>
            </div>
          </>
        ) : (
          <p className="py-6 text-center text-xs text-slate-500">No payment terms added.</p>
        )}
      </CollapsibleSection>

      {/* 4. Delivery, execution & warranty */}
      <CollapsibleSection
        id="delivery"
        title="Delivery, execution & warranty"
        subtitle="Timelines, warranty and the scope this quotation covers"
        icon={Truck}
        open={openSections.has('delivery')}
        onToggle={() => toggleSection('delivery')}
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoItem label="Delivery period">{period(delivery.deliveryPeriodValue, delivery.deliveryPeriodUnit)}</InfoItem>
          <InfoItem label="Mobilisation period">{period(delivery.mobilisationDays, 'DAYS')}</InfoItem>
          <InfoItem label="Execution period">{period(delivery.executionPeriodValue, delivery.executionPeriodUnit)}</InfoItem>
          <InfoItem label="Delivery location" className="sm:col-span-2 lg:col-span-3">{delivery.deliveryLocation}</InfoItem>
          <InfoItem label="Warranty period">{delivery.warrantyMonths ? `${delivery.warrantyMonths} months` : ''}</InfoItem>
          <InfoItem label="Warranty starts from">
            {delivery.warrantyStartsFrom}
          </InfoItem>
          <InfoItem label="Defect liability period">
            {delivery.defectLiabilityMonths ? `${delivery.defectLiabilityMonths} months` : ''}
          </InfoItem>
        </dl>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 lg:grid-cols-2">
          {[
            { label: 'Scope inclusions', items: inclusions, Icon: CircleCheck, tone: 'text-emerald-600', box: 'border-emerald-100 bg-emerald-50/40' },
            { label: 'Scope exclusions', items: exclusions, Icon: CircleX, tone: 'text-rose-500', box: 'border-rose-100 bg-rose-50/40' },
          ].map(({ label, items, Icon, tone, box }) => (
            <div key={label} className={cn('rounded-xl border p-3', box)}>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {label} <span className="text-slate-400">({items.length})</span>
              </p>
              {items.length ? (
                <ul className="space-y-1.5">
                  {items.map((item, index) => (
                    <li key={`${index}-${item}`} className="flex items-start gap-2 text-xs text-slate-700">
                      <Icon size={14} className={cn('mt-px shrink-0', tone)} />
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">None selected</p>
              )}
            </div>
          ))}
        </div>
      </CollapsibleSection>

      {/* 5. Terms & conditions */}
      <CollapsibleSection
        id="terms"
        title="Terms & conditions"
        subtitle={`${terms.length} term${terms.length === 1 ? '' : 's'}`}
        icon={ClipboardList}
        open={openSections.has('terms')}
        onToggle={() => toggleSection('terms')}
      >
        {terms.length ? (
          <ol className="space-y-2">
            {terms.map((term, index) => (
              <li key={`${index}-${term}`} className="flex gap-2.5 text-xs leading-relaxed text-slate-700">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600">
                  {index + 1}
                </span>
                {term}
              </li>
            ))}
          </ol>
        ) : (
          <p className="py-6 text-center text-xs text-slate-500">No terms added.</p>
        )}
      </CollapsibleSection>
    </div>
  );
}
