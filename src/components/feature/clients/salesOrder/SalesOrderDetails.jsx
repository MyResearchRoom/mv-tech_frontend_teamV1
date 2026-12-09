import { Fragment, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardList,
  CreditCard,
  Download,
  FileText,
  MapPin,
  Package,
  Truck,
} from 'lucide-react';

import { cn } from '@/utils/helpers';
import useActiveCompany from '@/hooks/useActiveCompany';
import { toBOQCompany } from '@/components/feature/prospects/prospectBOQ/boqData';
import { BOQ_COMPANY } from '@/utils/boqDocUtils';
import { SALES_ORDER_STATUS } from '@/data/clientsData';
import SalesOrderPdfPreview from '@/pdf/Client/SalesOrder/SalesOrderPdf';
import { buildSalesOrderDoc } from './salesOrderDoc';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const money = (value) =>
  '₹' + Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

// Same per-quantity figures as the quotation (GST on amount; labour without GST).
const figuresFor = (line, qty) => {
  const amount = round2(qty * line.rate);
  const gst = round2((amount * (line.gstPct || 0)) / 100);
  const labour = round2(qty * (line.labourRate || 0));
  return { amount, gst, labour, final: round2(amount + gst + labour) };
};

/* ------------------------------------------------------------------ */
/* Building blocks (same look as the Approved Quotation tab)           */
/* ------------------------------------------------------------------ */

function StatusBadge({ status }) {
  const style = SALES_ORDER_STATUS[status] || { label: status, className: 'border-slate-200 bg-slate-100 text-slate-600' };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.className}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {style.label}
    </span>
  );
}

function CollapsibleSection({ id, title, subtitle, icon: Icon, summary, open, onToggle, children, bodyClassName }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`${id}-body`}
        className={cn('flex w-full items-center gap-3 bg-slate-50 px-4 py-3 text-left transition hover:bg-slate-100', open && 'border-b border-slate-200')}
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

function AddressCard({ title, name, lines = [] }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      <p className="mt-1 text-sm font-semibold text-slate-900">{name || '—'}</p>
      <div className="mt-1 space-y-0.5 text-xs text-slate-600">
        {lines.filter(([, value]) => value).map(([label, value]) => (
          <p key={label} className="break-words">
            {label ? <span className="font-medium text-slate-500">{label}: </span> : null}
            {value}
          </p>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Order items: rows expand to show the tower split                    */
/* ------------------------------------------------------------------ */

function TowerSplit({ line }) {
  const towers = line.towers?.length ? line.towers : [{ towerName: '—', qty: line.qty }];
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full min-w-[600px] text-xs">
        <thead className="text-[10px] uppercase tracking-wide text-slate-500">
          <tr className="border-b border-slate-200">
            <th className="px-3 py-2 text-left">Tower</th>
            <th className="px-3 py-2 text-right">Quantity</th>
            <th className="px-3 py-2 text-right">Amount</th>
            <th className="px-3 py-2 text-right">GST ({line.gstPct}%)</th>
            <th className="px-3 py-2 text-right">Labour & inst.</th>
            <th className="px-3 py-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {towers.map((tower) => {
            const f = figuresFor(line, tower.qty);
            return (
              <tr key={tower.towerName}>
                <td className="px-3 py-2.5 font-medium text-slate-800">{tower.towerName}</td>
                <td className="px-3 py-2.5 text-right text-brand-600">
                  {tower.qty} <span className="text-slate-400">{line.unit}</span>
                </td>
                <td className="px-3 py-2.5 text-right text-slate-700">{money(f.amount)}</td>
                <td className="px-3 py-2.5 text-right text-slate-500">{money(f.gst)}</td>
                <td className="px-3 py-2.5 text-right text-slate-700">{money(f.labour)}</td>
                <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{money(f.final)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function OrderItemsTable({ lines }) {
  const [expanded, setExpanded] = useState(() => new Set());
  const toggle = (id) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full min-w-[960px] text-left text-xs">
        <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          <tr className="border-b border-slate-200">
            <th className="w-8 px-2 py-2.5" aria-label="Expand" />
            <th className="w-8 px-2 py-2.5">#</th>
            <th className="px-2 py-2.5">Material</th>
            <th className="px-2 py-2.5">Make / model</th>
            <th className="px-2 py-2.5 text-right">Quantity</th>
            <th className="px-2 py-2.5 text-right">Rate</th>
            <th className="px-2 py-2.5 text-right">Amount</th>
            <th className="px-2 py-2.5 text-right">GST</th>
            <th className="px-2 py-2.5 text-right">Labour & inst.</th>
            <th className="px-3 py-2.5 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {lines.map((line, index) => {
            const open = expanded.has(line.id);
            return (
              <Fragment key={line.id}>
                <tr onClick={() => toggle(line.id)} aria-expanded={open} className={cn('cursor-pointer align-top hover:bg-slate-50', open && 'bg-slate-50')}>
                  <td className="px-2 py-3 text-slate-400">
                    <ChevronRight size={14} className={cn('transition-transform', open && 'rotate-90 text-brand-600')} />
                  </td>
                  <td className="px-2 py-3 text-slate-500">{index + 1}</td>
                  <td className="px-2 py-3">
                    <p className="font-semibold text-slate-900">{line.material}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      <span className="font-mono">{line.itemCode}</span> · HSN {line.hsn || '—'}
                    </p>
                  </td>
                  <td className="px-2 py-3">
                    <p className="text-slate-800">{line.brand || '—'}</p>
                    <p className="text-[11px] text-slate-400">{line.model || '—'}</p>
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 text-right">
                    <span className="font-semibold text-slate-900">{line.qty}</span> <span className="text-slate-500">{line.unit}</span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 text-right text-slate-700">{money(line.rate)}</td>
                  <td className="whitespace-nowrap px-2 py-3 text-right text-slate-700">{money(line.amount)}</td>
                  <td className="whitespace-nowrap px-2 py-3 text-right text-slate-700">
                    {money(line.gst)}
                    <span className="block text-[10px] text-slate-400">{line.gstPct}%</span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 text-right text-slate-700">
                    {money(line.labour)}
                    <span className="block text-[10px] text-slate-400">
                      {money(line.labourRate)} / {line.unit}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-slate-900">{money(line.final)}</td>
                </tr>
                {open && (
                  <tr className="bg-slate-50">
                    <td colSpan={10} className="px-4 pb-3 pt-0 sm:pl-14">
                      <TowerSplit line={line} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ChargesTable({ rows, totals }) {
  if (!rows.length) return null;
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-semibold text-slate-800">Additional charges</p>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[480px] text-xs">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
            <tr className="border-b border-slate-200">
              <th className="w-10 px-3 py-2.5 text-left">#</th>
              <th className="px-3 py-2.5 text-left">Charge</th>
              <th className="px-3 py-2.5 text-right">Amount</th>
              <th className="px-3 py-2.5 text-right">GST</th>
              <th className="px-3 py-2.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, index) => (
              <tr key={row.id ?? row.name}>
                <td className="px-3 py-2.5 text-slate-500">{index + 1}</td>
                <td className="px-3 py-2.5 font-medium text-slate-800">{row.name}</td>
                <td className="px-3 py-2.5 text-right text-slate-700">{money(row.amount)}</td>
                <td className="px-3 py-2.5 text-right text-slate-700">
                  {money(row.gst)}
                  <span className="block text-[10px] text-slate-400">{row.gstPct}%</span>
                </td>
                <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{money(row.final)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-slate-50 font-semibold text-slate-900">
            <tr className="border-t border-slate-200">
              <td colSpan={2} className="px-3 py-2.5">Additional charges total</td>
              <td className="px-3 py-2.5 text-right">{money(totals.amount)}</td>
              <td className="px-3 py-2.5 text-right">{money(totals.gst)}</td>
              <td className="px-3 py-2.5 text-right">{money(totals.final)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function OrderTotals({ doc }) {
  const t = doc.totals;
  const rows = [
    ['Material amount', t.materials.amount],
    ['Labour & installation', t.materials.labour],
    ['Additional charges', t.extra.amount],
    ['Total before GST', t.beforeGst],
    ...(t.intraState ? [['CGST', t.cgst], ['SGST', t.sgst]] : [['IGST', t.igst]]),
  ];
  return (
    <div className="mt-4 flex flex-col gap-4 border-t border-slate-200 pt-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 md:max-w-md">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(doc.qtyByUnit).map(([unit, value]) => (
            <span key={unit} className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600">
              <span className="font-semibold text-slate-900">{value}</span> {unit}
            </span>
          ))}
        </div>
        <p className="mt-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Order value in words</p>
        <p className="mt-0.5 text-xs font-semibold text-slate-800">{doc.amountInWords}</p>
        <p className="mt-1 text-[10px] text-slate-400">
          GST on material and additional charges ({t.intraState ? 'CGST + SGST' : 'IGST'}); labour & installation carry no GST.
        </p>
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
          <span className="text-sm font-semibold">Order value</span>
          <span className="text-base font-bold">{money(t.grandTotal)}</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

const SECTION_IDS = ['basic', 'parties', 'items', 'payment', 'delivery', 'scope', 'terms'];

export default function SalesOrderDetails({ client, order, onBack }) {
  const { activeCompany } = useActiveCompany();
  // Our company (logo and name on the printed sales order); falls back to the default company block.
  const company = useMemo(() => (activeCompany ? toBOQCompany(activeCompany) : BOQ_COMPANY), [activeCompany]);
  const doc = useMemo(() => buildSalesOrderDoc({ client, order, company }), [client, order, company]);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [openSections, setOpenSections] = useState(() => new Set(['basic', 'items']));
  const allOpen = openSections.size === SECTION_IDS.length;
  const toggleSection = (id) =>
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () => setOpenSections(allOpen ? new Set() : new Set(SECTION_IDS));

  const ref = doc.references;
  const delivery = doc.delivery;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700"
        >
          <Download size={14} /> Download sales order
        </button>
      </div>

      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to sales orders"
              className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">{doc.soNumber}</h2>
              <StatusBadge status={doc.status} />
            </div>
            <p className="mt-0.5 text-xs text-slate-600">{doc.title}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
              <span>{doc.towerName || '—'}</span>
              <span className="text-slate-300">•</span>
              <span>PO {ref.poNumber || '—'}</span>
              <span className="text-slate-300">•</span>
              <span>{ref.quotationCode}</span>
              <span className="text-slate-300">•</span>
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={12} /> {formatDate(doc.soDate)}
              </span>
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:justify-end">
            <div className="text-left sm:text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Order value</p>
              <p className="text-lg font-bold text-slate-900">{money(doc.totals.grandTotal)}</p>
            </div>
          </div>
        </div>
      </div>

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
        title="Order details"
        subtitle="Sales order, customer PO and the approved quotation it is created from"
        icon={FileText}
        open={openSections.has('basic')}
        onToggle={() => toggleSection('basic')}
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoItem label="Sales order no.">{doc.soNumber}</InfoItem>
          <InfoItem label="Sales order date">{formatDate(doc.soDate)}</InfoItem>
          <InfoItem label="Status">{SALES_ORDER_STATUS[doc.status]?.label || doc.status}</InfoItem>
          <InfoItem label="Customer PO no.">{ref.poNumber}</InfoItem>
          <InfoItem label="Customer PO date">{formatDate(ref.poDate)}</InfoItem>
          <InfoItem label="Tower / area">{doc.towerName}</InfoItem>
          <InfoItem label="Approved quotation">{ref.quotationCode}</InfoItem>
          <InfoItem label="Quotation approved on">{formatDate(ref.quotationApprovedOn)}</InfoItem>
          <InfoItem label="Reference BOQ">{ref.boqRef}</InfoItem>
          <InfoItem label="Approved estimation">{ref.estimationRef}</InfoItem>
          <InfoItem label="Source prospect">{ref.prospectCode}</InfoItem>
          <InfoItem label="Order title" className="sm:col-span-2 lg:col-span-1">{doc.title}</InfoItem>
        </dl>
      </CollapsibleSection>

      {/* 2. Customer and addresses */}
      <CollapsibleSection
        id="parties"
        title="Customer & delivery address"
        subtitle={`${doc.customer.name} · place of supply ${doc.placeOfSupply || '—'}`}
        icon={MapPin}
        open={openSections.has('parties')}
        onToggle={() => toggleSection('parties')}
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <AddressCard
            title="Bill to (customer)"
            name={doc.customer.name}
            lines={[
              ['', doc.customer.billingAddress],
              ['GSTIN', doc.customer.gstin],
              ['PAN', doc.customer.pan],
              ['Contact', [doc.customer.contactPerson, doc.customer.designation].filter(Boolean).join(', ')],
              ['Phone', [doc.customer.phone, doc.customer.email].filter(Boolean).join(' · ')],
            ]}
          />
          <AddressCard
            title="Ship to (site)"
            name={doc.shipTo.name}
            lines={[
              ['', doc.shipTo.address],
              ['Tower / area', doc.towerName],
              ['Site contact', doc.shipTo.contact],
              ['Place of supply', doc.placeOfSupply],
            ]}
          />
        </div>
      </CollapsibleSection>

      {/* 3. Items */}
      <CollapsibleSection
        id="items"
        title="Order items"
        subtitle={`${doc.lines.length} materials · tap a row to see the tower split`}
        icon={Package}
        open={openSections.has('items')}
        onToggle={() => toggleSection('items')}
        summary={<SummaryFigure label="Order value" value={money(doc.totals.grandTotal)} />}
      >
        {doc.lines.length ? (
          <>
            <OrderItemsTable lines={doc.lines} />
            <ChargesTable rows={doc.chargeRows} totals={doc.totals.extra} />
            <OrderTotals doc={doc} />
          </>
        ) : (
          <p className="py-6 text-center text-xs text-slate-500">No items on this sales order.</p>
        )}
      </CollapsibleSection>

      {/* 4. Payment terms */}
      <CollapsibleSection
        id="payment"
        title="Payment terms"
        subtitle={`${doc.paymentTerms.length} milestone${doc.paymentTerms.length === 1 ? '' : 's'} · ${doc.paymentPercent}% of order value`}
        icon={CreditCard}
        open={openSections.has('payment')}
        onToggle={() => toggleSection('payment')}
      >
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[480px] text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="w-10 px-3 py-2.5 text-left">#</th>
                <th className="px-3 py-2.5 text-left">Milestone</th>
                <th className="px-3 py-2.5 text-right">Percentage</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {doc.paymentTerms.map((term, index) => (
                <tr key={`${term.milestone}-${index}`}>
                  <td className="px-3 py-2.5 text-slate-500">{index + 1}</td>
                  <td className="px-3 py-2.5 font-medium text-slate-800">{term.milestone}</td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{term.percent}%</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{money(term.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      {/* 5. Delivery */}
      <CollapsibleSection
        id="delivery"
        title="Delivery, execution & warranty"
        subtitle={[delivery.deliveryPeriod && `Delivery ${delivery.deliveryPeriod}`, delivery.executionPeriod && `Execution ${delivery.executionPeriod}`]
          .filter(Boolean)
          .join(' · ')}
        icon={Truck}
        open={openSections.has('delivery')}
        onToggle={() => toggleSection('delivery')}
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoItem label="Delivery period">{delivery.deliveryPeriod}</InfoItem>
          <InfoItem label="Delivery location" className="lg:col-span-2">{delivery.deliveryLocation}</InfoItem>
          <InfoItem label="Mobilisation">{delivery.mobilisationPeriod}</InfoItem>
          <InfoItem label="Execution period">{delivery.executionPeriod}</InfoItem>
          <InfoItem label="Warranty">
            {delivery.warrantyMonths ? `${delivery.warrantyMonths} months from ${String(delivery.warrantyStartsFrom || '').toLowerCase()}` : ''}
          </InfoItem>
          <InfoItem label="Defect liability">{delivery.defectLiabilityMonths ? `${delivery.defectLiabilityMonths} months` : ''}</InfoItem>
        </dl>
      </CollapsibleSection>

      {/* 6. Scope */}
      <CollapsibleSection
        id="scope"
        title="Scope of work"
        subtitle={`${doc.scopeInclusions.length} included · ${doc.scopeExclusions.length} excluded`}
        icon={ClipboardList}
        open={openSections.has('scope')}
        onToggle={() => toggleSection('scope')}
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Included</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
              {doc.scopeInclusions.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">Excluded (customer’s scope)</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
              {doc.scopeExclusions.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </CollapsibleSection>

      {/* 7. Terms */}
      <CollapsibleSection
        id="terms"
        title="Terms & conditions"
        subtitle={`${doc.conditions.length} conditions`}
        icon={FileText}
        open={openSections.has('terms')}
        onToggle={() => toggleSection('terms')}
      >
        <ol className="list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-700">
          {doc.conditions.map((condition) => (
            <li key={condition}>{condition}</li>
          ))}
        </ol>
      </CollapsibleSection>

      <SalesOrderPdfPreview open={previewOpen} onClose={() => setPreviewOpen(false)} doc={doc} />
    </div>
  );
}
