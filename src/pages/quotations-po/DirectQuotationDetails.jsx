import { useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  GitBranch,
  Package,
  Pencil,
  Percent,
  Printer,
  ScrollText,
  Send,
  Truck,
  User,
  XCircle,
} from 'lucide-react';

// Shared pieces from the Internal Estimation tab. Adjust this path to where EstimationShared.jsx lives.
import { StatusPill } from '@/components/feature/prospects/ProspectEstimation/EstimationShared';
import { formatINR } from '../../models/quotation/CreateQuotationModal';
import { CollapsibleSection, InfoItem, STATUS_LABELS, SummaryFigure, formatDate, fullCode } from './DirectQuotationShared';

const SECTION_IDS = ['client', 'items', 'payment', 'delivery', 'terms'];

const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50';
const btnPrimary = 'inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700';

/**
 * Details page for a direct (client) quotation.
 * `quotation` must be the result of hydrateQuotation().
 */
export default function DirectQuotationDetails({ quotation: q, onBack, onPrint, onEdit, onSend, onMarkAccepted, onMarkRejected, onRevise }) {
  // Client and items start open; the others open on demand.
  const [openSections, setOpenSections] = useState(() => new Set(['client', 'items']));
  const allOpen = openSections.size === SECTION_IDS.length;
  const toggle = (id) =>
    setOpenSections((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const { client, totals, deliveryText: dt } = q;
  const terms = q.terms || [];
  const milestoneTotal = q.milestones.reduce((sum, m) => sum + (Number(m.percent) || 0), 0);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start gap-3">
          <button type="button" onClick={onBack} aria-label="Back to quotations" className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50">
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">{fullCode(q)}</h2>
              <StatusPill status={STATUS_LABELS[q.status] || q.status} />
            </div>
            <p className="mt-0.5 text-xs text-slate-600">{q.title}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700">{client.name}</span>
              <span className="text-slate-300">•</span>
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={12} /> {formatDate(q.quotationDate)} to {formatDate(q.validUntil)}
              </span>
              {q.sentAt && (
                <>
                  <span className="text-slate-300">•</span>
                  <span>Sent {formatDate(q.sentAt)}</span>
                </>
              )}
            </p>
          </div>
          <div className="w-full text-left sm:w-auto sm:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Grand total</p>
            <p className="text-lg font-bold text-slate-900">{formatINR(totals.grandTotal)}</p>
          </div>
        </div>

        {/* Actions depend on status */}
        <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
          <button type="button" onClick={onPrint} className={btn}><Printer size={14} /> Print / PDF</button>
          {q.status === 'DRAFT' && (
            <>
              <button type="button" onClick={onEdit} className={btn}><Pencil size={14} /> Edit</button>
              <button type="button" onClick={onSend} className={btnPrimary}><Send size={14} /> Send to client</button>
            </>
          )}
          {q.status === 'SENT' && (
            <>
              <button type="button" onClick={onMarkRejected} className={btn}><XCircle size={14} /> Mark rejected</button>
              <button type="button" onClick={onMarkAccepted} className={btnPrimary}><CheckCircle2 size={14} /> Mark accepted</button>
            </>
          )}
          {q.status !== 'DRAFT' && (
            <button type="button" onClick={onRevise} className={btn}><GitBranch size={14} /> Create revision</button>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpenSections(allOpen ? new Set() : new Set(SECTION_IDS))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          {allOpen ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
          {allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>

      {/* 1. Basic details: client + quotation */}
      <CollapsibleSection
        id="client"
        title="Basic details"
        subtitle="Client and quotation information"
        icon={User}
        summary={<SummaryFigure label="Client" value={client.name} />}
        open={openSections.has('client')}
        onToggle={() => toggle('client')}
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <InfoItem label="Quotation title" className="sm:col-span-2 lg:col-span-4">{q.title}</InfoItem>
          <InfoItem label="Quotation no.">{fullCode(q)}</InfoItem>
          <InfoItem label="Quotation date">{formatDate(q.quotationDate)}</InfoItem>
          <InfoItem label="Valid until">{formatDate(q.validUntil)}</InfoItem>
          <InfoItem label="Sent on">{q.sentAt ? formatDate(q.sentAt) : 'Not sent yet'}</InfoItem>
        </dl>
        <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <InfoItem label="Client">
            {client.name}
            {q.isNewClient && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">Not in Clients master</span>}
          </InfoItem>
          {client.legalName && client.legalName !== client.name && <InfoItem label="Legal name">{client.legalName}</InfoItem>}
          <InfoItem label="Contact person">{client.contactPerson}</InfoItem>
          <InfoItem label="Phone">{client.phone}</InfoItem>
          <InfoItem label="Email">{client.email}</InfoItem>
          <InfoItem label="GSTIN">
            {client.gstin || `Unregistered${client.stateName ? ` · ${client.stateName}` : ''}`}
            {client.gstStatus && client.gstStatus !== 'Active' && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">{client.gstStatus}</span>}
            <span className="ml-1 text-[10px] text-slate-400">({q.isInterState ? 'IGST' : 'CGST + SGST'})</span>
          </InfoItem>
          <InfoItem label="Billing address" className="sm:col-span-2 lg:col-span-3">{client.billingAddress}</InfoItem>
          <InfoItem label="Site / delivery address" className="sm:col-span-2 lg:col-span-4">{q.siteAddress || 'Same as billing'}</InfoItem>
        </dl>
      </CollapsibleSection>

      {/* 2. Items */}
      <CollapsibleSection
        id="items"
        title="Items"
        subtitle={`${q.items.length} item${q.items.length === 1 ? '' : 's'}${q.charges.length ? ` · ${q.charges.length} charge${q.charges.length === 1 ? '' : 's'}` : ''}`}
        icon={Package}
        summary={<SummaryFigure label="Grand total" value={formatINR(totals.grandTotal)} />}
        open={openSections.has('items')}
        onToggle={() => toggle('items')}
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-xs">
            <thead className="bg-slate-50 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-4 py-2.5">#</th>
                <th className="px-3 py-2.5">Material / charge</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Rate</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
                <th className="px-3 py-2.5 text-right">GST</th>
                <th className="px-4 py-2.5 text-right">Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {q.lines.map((l, i) => {
                const isCharge = l.lineType === 'OTHER_CHARGE';
                return (
                  <tr key={l.rowId}>
                    <td className="px-4 py-3 text-slate-500">{i + 1}</td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900">
                        {l.name}
                        {isCharge && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">Charge</span>}
                      </p>
                      {!isCharge && (
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          <span className="font-mono">{l.itemCode}</span>
                          {l.brand && ` · ${l.brand}`}
                          {l.modelNumber && ` · ${l.modelNumber}`}
                          {l.hsnCode && ` · HSN ${l.hsnCode}`}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right"><b>{l.quantity}</b> {l.unit}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">{formatINR(l.unitPrice)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">{formatINR(l.figures.amount)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-slate-600">
                      {formatINR(l.figures.gst)}
                      <span className="block text-[10px] text-slate-400">@ {l.gstRate}%</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">{formatINR(l.figures.final)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 px-4 py-4 lg:grid-cols-[1fr_320px]">
          <div className="self-end text-[11px] text-slate-500">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Amount in words</p>
            <p className="mt-0.5 text-xs text-slate-700">{totals.inWords}</p>
          </div>
          <div className="space-y-1 text-xs text-slate-700">
            <Row label="Material & charges" value={totals.amount} />
            {q.isInterState ? <Row label="IGST" value={totals.igst} /> : (<><Row label="CGST" value={totals.cgst} /><Row label="SGST" value={totals.sgst} /></>)}
            <div className="mt-2 flex items-center justify-between rounded-lg bg-brand-600 px-3 py-2.5 text-sm font-bold text-white">
              <span>Grand total</span>
              <span>{formatINR(totals.grandTotal)}</span>
            </div>
          </div>
        </div>
      </CollapsibleSection>

      {/* 3. Payment terms */}
      <CollapsibleSection
        id="payment"
        title="Payment terms"
        subtitle={`${q.milestones.length} milestone${q.milestones.length === 1 ? '' : 's'} · ${milestoneTotal}% of grand total`}
        icon={Percent}
        open={openSections.has('payment')}
        onToggle={() => toggle('payment')}
        bodyClassName="p-0"
      >
        {q.milestones.length ? (
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-4 py-2.5">#</th>
                <th className="px-3 py-2.5">Milestone</th>
                <th className="px-3 py-2.5 text-right">Percent</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {q.milestones.map((m, i) => (
                <tr key={m.id || i}>
                  <td className="px-4 py-2.5 text-slate-500">{i + 1}</td>
                  <td className="px-3 py-2.5 text-slate-800">{m.name}</td>
                  <td className="px-3 py-2.5 text-right">{m.percent}%</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-slate-900">{formatINR(m.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="px-4 py-4 text-xs text-slate-500">No payment milestones added.</p>
        )}
      </CollapsibleSection>

      {/* 4. Delivery, execution & warranty */}
      <CollapsibleSection
        id="delivery"
        title="Delivery, execution & warranty"
        subtitle={[dt.delivery && `Delivery ${dt.delivery}`, dt.warranty && `Warranty ${dt.warranty.split(' from')[0]}`].filter(Boolean).join(' · ') || 'Not specified'}
        icon={Truck}
        open={openSections.has('delivery')}
        onToggle={() => toggle('delivery')}
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoItem label="Delivery period">{dt.delivery || '—'}</InfoItem>
          <InfoItem label="Mobilisation">{dt.mobilisation || '—'}</InfoItem>
          <InfoItem label="Execution period">{dt.execution || '—'}</InfoItem>
          <InfoItem label="Delivery location" className="sm:col-span-2 lg:col-span-3">{dt.location || q.siteAddress || 'Site address'}</InfoItem>
          <InfoItem label="Warranty">{dt.warranty || '—'}</InfoItem>
          <InfoItem label="Defect liability period">{dt.defectLiability || '—'}</InfoItem>
        </dl>
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <ScopeList label="Scope inclusions" items={q.inclusionNames} tone="text-emerald-600" mark="✓" />
          <ScopeList label="Scope exclusions" items={q.exclusionNames} tone="text-rose-500" mark="✕" />
        </div>
      </CollapsibleSection>

      {/* 5. Terms & remarks */}
      <CollapsibleSection
        id="terms"
        title="Terms & conditions"
        subtitle={`${terms.length} term${terms.length === 1 ? '' : 's'}${q.remarks ? ' · has remarks' : ''}`}
        icon={ScrollText}
        open={openSections.has('terms')}
        onToggle={() => toggle('terms')}
      >
        {terms.length ? (
          <ol className="list-decimal space-y-1 pl-4 text-xs text-slate-700">
            {terms.map((t, i) => <li key={i}>{t}</li>)}
          </ol>
        ) : (
          <p className="text-xs text-slate-500">No terms added.</p>
        )}
        {q.remarks && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Remarks</p>
            <p className="mt-1 whitespace-pre-line text-xs text-slate-700">{q.remarks}</p>
          </div>
        )}
      </CollapsibleSection>
    </div>
  );
}

function ScopeList({ label, items, tone, mark }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      {items.length ? (
        <ul className="mt-1 space-y-1 text-xs text-slate-700">
          {items.map((name) => (
            <li key={name} className="flex gap-1.5"><span className={tone}>{mark}</span>{name}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-slate-500">None</p>
      )}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span className="tabular-nums">{value < 0 ? '− ' + formatINR(-value) : formatINR(value)}</span>
    </div>
  );
}
