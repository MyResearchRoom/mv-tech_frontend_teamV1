import { cn } from '@/utils/helpers';
import { amountInWords, formatDate, money, quotationCode } from './purchaseOrderData';

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

function SectionTitle({ number, children }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-800">
      {number && (
        <span className="grid h-5 w-5 place-items-center rounded bg-slate-800 text-[10px] text-white">{number}</span>
      )}
      {children}
    </h3>
  );
}

function PartyBlock({ title, party, extra }) {
  return (
    <div className="min-w-0 border-slate-300 p-3 sm:p-4">
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">{title}</p>
      <p className="mt-1 text-sm font-semibold text-slate-900">{party.name}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
        {[party.address, [party.city, party.state].filter(Boolean).join(', '), party.pinCode].filter(Boolean).join(', ')}
      </p>
      <dl className="mt-2 space-y-0.5 text-[11px] text-slate-600">
        {party.gstin && (
          <div className="flex gap-1">
            <dt className="w-14 shrink-0 font-semibold text-slate-500">GSTIN</dt>
            <dd className="font-mono text-slate-800">{party.gstin}</dd>
          </div>
        )}
        {party.pan && (
          <div className="flex gap-1">
            <dt className="w-14 shrink-0 font-semibold text-slate-500">PAN</dt>
            <dd className="font-mono text-slate-800">{party.pan}</dd>
          </div>
        )}
        {party.contactPerson && (
          <div className="flex gap-1">
            <dt className="w-14 shrink-0 font-semibold text-slate-500">Contact</dt>
            <dd className="min-w-0 break-words text-slate-800">
              {party.contactPerson}
              {party.designation ? `, ${party.designation}` : ''}
            </dd>
          </div>
        )}
        {(party.phone || party.email) && (
          <div className="flex gap-1">
            <dt className="w-14 shrink-0 font-semibold text-slate-500">Phone</dt>
            <dd className="min-w-0 break-words text-slate-800">{[party.phone, party.email].filter(Boolean).join(' · ')}</dd>
          </div>
        )}
        {extra}
      </dl>
    </div>
  );
}

function MetaRow({ label, children }) {
  return (
    <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2 border-b border-slate-200 px-3 py-1.5 last:border-b-0 sm:grid-cols-[140px_minmax(0,1fr)]">
      <dt className="text-[11px] font-semibold text-slate-500">{label}</dt>
      <dd className="break-words text-[11px] font-semibold text-slate-900">{children || '—'}</dd>
    </div>
  );
}

function TotalRow({ label, value, strong, muted }) {
  return (
    <div className={cn('flex justify-between gap-4 px-3 py-1.5 text-xs', strong && 'bg-slate-800 py-2 text-sm font-bold text-white')}>
      <span className={cn(!strong && (muted ? 'text-slate-500' : 'text-slate-700'))}>{label}</span>
      <span className={cn('whitespace-nowrap', !strong && 'font-semibold text-slate-900')}>{value}</span>
    </div>
  );
}

const th = 'border border-slate-300 bg-slate-100 px-2 py-2 text-[10px] font-bold uppercase tracking-wide text-slate-700';
const td = 'border border-slate-300 px-2 py-2 align-top text-[11px] text-slate-800';

/* ------------------------------------------------------------------ */
/* Purchase order document (standard template)                         */
/* ------------------------------------------------------------------ */

// purchaseOrder: { poNumber, poDate, projectName, siteAddress, quotation, preparedBy, approvedBy, generalConditions }
// buyer: client issuing the PO; vendor: our company; totals: from buildPurchaseOrderTotals()
export default function PurchaseOrderDocument({ purchaseOrder, buyer, vendor, totals }) {
  const quotation = purchaseOrder.quotation || {};
  const delivery = quotation.delivery || {};
  const qtnCode = quotationCode(quotation);
  const payment = (quotation.paymentTerms || []).map((term) => ({
    ...term,
    amount: term.amount ?? Math.round(((totals.grandTotal * (Number(term.percent) || 0)) / 100) * 100) / 100,
  }));
  const gstRateNote = totals.intraState ? 'CGST + SGST' : 'IGST';
  const quotationTerms = quotation.termsAndConditions || [];
  const generalConditions = purchaseOrder.generalConditions || [];

  return (
    <article className="mx-auto w-full max-w-5xl rounded-xl border border-slate-300 bg-white shadow-sm">
      {/* ── Letterhead: the client (buyer) issues this PO ───────────────── */}
      <header className="flex flex-col gap-3 border-b-2 border-slate-800 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="min-w-0">
          <p className="text-lg font-bold uppercase tracking-wide text-slate-900">{buyer.name}</p>
          <p className="mt-0.5 text-xs text-slate-600">
            {[buyer.address, buyer.city, buyer.state, buyer.pinCode].filter(Boolean).join(', ')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {[buyer.gstin && `GSTIN: ${buyer.gstin}`, buyer.pan && `PAN: ${buyer.pan}`, buyer.email].filter(Boolean).join('  ·  ')}
          </p>
        </div>
        <div className="shrink-0 sm:text-right">
          <p className="text-xl font-extrabold tracking-[0.2em] text-slate-900">PURCHASE ORDER</p>
          <p className="mt-1 text-xs text-slate-600">
            PO No. <span className="font-mono font-semibold text-slate-900">{purchaseOrder.poNumber}</span>
          </p>
          <p className="text-xs text-slate-600">
            Date <span className="font-semibold text-slate-900">{formatDate(purchaseOrder.poDate)}</span>
          </p>
        </div>
      </header>

      <div className="space-y-6 px-4 py-5 sm:px-6">
        {/* ── Vendor + order details ─────────────────────────────────────── */}
        <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-slate-300 md:grid-cols-2">
          <div className="border-b border-slate-300 md:border-b-0 md:border-r">
            <PartyBlock title="To (Vendor / Supplier)" party={vendor} />
          </div>
          <dl className="text-xs">
            <MetaRow label="PO number">{purchaseOrder.poNumber}</MetaRow>
            <MetaRow label="PO date">{formatDate(purchaseOrder.poDate)}</MetaRow>
            <MetaRow label="Quotation ref.">
              {qtnCode} dated {formatDate(quotation.quotationDate)}
            </MetaRow>
            <MetaRow label="BOQ ref.">{quotation.boqRef}</MetaRow>
            <MetaRow label="Project">{purchaseOrder.projectName}</MetaRow>
            <MetaRow label="Tower / area">{quotation.towerName}</MetaRow>
            <MetaRow label="Delivery period">{delivery.deliveryPeriod}</MetaRow>
            <MetaRow label="Order value">{money(totals.grandTotal)}</MetaRow>
          </dl>
        </div>

        {/* ── Bill to / Ship to ──────────────────────────────────────────── */}
        <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-slate-300 md:grid-cols-2">
          <div className="border-b border-slate-300 md:border-b-0 md:border-r">
            <PartyBlock title="Bill to" party={buyer} />
          </div>
          <div className="p-3 sm:p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Ship to / Site address</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{purchaseOrder.projectName}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              {purchaseOrder.siteAddress || delivery.deliveryLocation || '—'}
            </p>
            <dl className="mt-2 space-y-0.5 text-[11px] text-slate-600">
              <div className="flex gap-1">
                <dt className="w-24 shrink-0 font-semibold text-slate-500">Site contact</dt>
                <dd className="text-slate-800">
                  {buyer.contactPerson || '—'}
                  {buyer.phone ? ` · ${buyer.phone}` : ''}
                </dd>
              </div>
              <div className="flex gap-1">
                <dt className="w-24 shrink-0 font-semibold text-slate-500">Place of supply</dt>
                <dd className="text-slate-800">{buyer.state || '—'}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* ── Opening statement ──────────────────────────────────────────── */}
        <div className="space-y-2 text-xs leading-relaxed text-slate-700">
          <p>
            <span className="font-semibold text-slate-900">Subject:</span> Purchase Order for {quotation.title || 'supply and installation'}
            {quotation.towerName ? ` – ${quotation.towerName}` : ''}, {purchaseOrder.projectName}.
          </p>
          <p>Dear Sir / Madam,</p>
          <p>
            With reference to your quotation no. <span className="font-semibold text-slate-900">{qtnCode}</span> dated{' '}
            {formatDate(quotation.quotationDate)} against BOQ {quotation.boqRef} and the subsequent discussions, we are pleased to
            place this Purchase Order on you for the supply, installation, testing and commissioning of the items listed below at
            the rates, terms and conditions mentioned in this order.
          </p>
        </div>

        {/* ── 1. Schedule of items ───────────────────────────────────────── */}
        <section>
          <SectionTitle number="1">Schedule of items</SectionTitle>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr>
                  <th className={cn(th, 'w-10 text-center')}>Sr.</th>
                  <th className={th}>Description of material</th>
                  <th className={cn(th, 'w-20')}>HSN</th>
                  <th className={cn(th, 'w-20 text-right')}>Qty</th>
                  <th className={cn(th, 'w-24 text-right')}>Rate</th>
                  <th className={cn(th, 'w-28 text-right')}>Amount</th>
                  <th className={cn(th, 'w-24 text-right')}>GST</th>
                  <th className={cn(th, 'w-28 text-right')}>Labour & inst.</th>
                  <th className={cn(th, 'w-28 text-right')}>Total</th>
                </tr>
              </thead>
              <tbody>
                {totals.lines.map((line, index) => (
                  <tr key={line.id}>
                    <td className={cn(td, 'text-center text-slate-500')}>{index + 1}</td>
                    <td className={td}>
                      <p className="font-semibold text-slate-900">{line.material}</p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {[line.itemCode, line.brand && `Make: ${line.brand}`, line.model && `Model: ${line.model}`]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </td>
                    <td className={cn(td, 'font-mono')}>{line.hsn || '—'}</td>
                    <td className={cn(td, 'whitespace-nowrap text-right')}>
                      {line.qty} <span className="text-slate-500">{line.unit}</span>
                    </td>
                    <td className={cn(td, 'whitespace-nowrap text-right')}>{money(line.rate)}</td>
                    <td className={cn(td, 'whitespace-nowrap text-right')}>{money(line.amount)}</td>
                    <td className={cn(td, 'whitespace-nowrap text-right')}>
                      {money(line.gst)}
                      <span className="block text-[10px] text-slate-500">@ {line.gstPct}%</span>
                    </td>
                    <td className={cn(td, 'whitespace-nowrap text-right')}>
                      {money(line.labour)}
                      <span className="block text-[10px] text-slate-500">
                        @ {money(line.labourRate)} / {line.unit}
                      </span>
                    </td>
                    <td className={cn(td, 'whitespace-nowrap text-right font-semibold text-slate-900')}>{money(line.final)}</td>
                  </tr>
                ))}

                {totals.chargeRows.map((charge, index) => (
                  <tr key={charge.id ?? charge.name} className="bg-slate-50">
                    <td className={cn(td, 'text-center text-slate-500')}>{totals.lines.length + index + 1}</td>
                    <td className={td}>
                      <p className="font-semibold text-slate-900">{charge.name}</p>
                      <p className="mt-0.5 text-[10px] text-slate-500">Additional charge</p>
                    </td>
                    <td className={cn(td, 'text-slate-400')}>—</td>
                    <td className={cn(td, 'text-right text-slate-400')}>—</td>
                    <td className={cn(td, 'text-right text-slate-400')}>—</td>
                    <td className={cn(td, 'whitespace-nowrap text-right')}>{money(charge.amount)}</td>
                    <td className={cn(td, 'whitespace-nowrap text-right')}>
                      {money(charge.gst)}
                      <span className="block text-[10px] text-slate-500">@ {charge.gstPct}%</span>
                    </td>
                    <td className={cn(td, 'text-right text-slate-400')}>—</td>
                    <td className={cn(td, 'whitespace-nowrap text-right font-semibold text-slate-900')}>{money(charge.final)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-semibold">
                  <td className={cn(td, 'font-bold')} colSpan={5}>
                    Total
                  </td>
                  <td className={cn(td, 'whitespace-nowrap text-right font-bold')}>{money(totals.taxableValue)}</td>
                  <td className={cn(td, 'whitespace-nowrap text-right font-bold')}>{money(totals.totalGst)}</td>
                  <td className={cn(td, 'whitespace-nowrap text-right font-bold')}>{money(totals.materials.labour)}</td>
                  <td className={cn(td, 'whitespace-nowrap text-right font-bold')}>{money(totals.grandTotal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Totals summary */}
          <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 md:max-w-md">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Order value in words</p>
              <p className="mt-1 text-xs font-semibold text-slate-900">{amountInWords(totals.grandTotal)}</p>
              <p className="mt-2 text-[10px] text-slate-500">
                GST is charged on material and additional-charge amounts ({gstRateNote}). Labour & installation are shown
                without GST, as in the accepted quotation.
              </p>
            </div>
            <div className="w-full overflow-hidden rounded-lg border border-slate-300 md:max-w-sm">
              <TotalRow label="Material amount" value={money(totals.materials.amount)} />
              <TotalRow label="Labour & installation" value={money(totals.materials.labour)} />
              <TotalRow label="Additional charges" value={money(totals.extra.amount)} />
              <TotalRow label="Total before GST" value={money(totals.beforeGst)} />
              {totals.intraState ? (
                <>
                  <TotalRow label="CGST" value={money(totals.cgst)} muted />
                  <TotalRow label="SGST" value={money(totals.sgst)} muted />
                </>
              ) : (
                <TotalRow label="IGST" value={money(totals.igst)} muted />
              )}
              <TotalRow label="Total order value" value={money(totals.grandTotal)} strong />
            </div>
          </div>
        </section>

        {/* ── 2. Payment terms ───────────────────────────────────────────── */}
        {payment.length > 0 && (
          <section>
            <SectionTitle number="2">Payment terms</SectionTitle>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left">
                <thead>
                  <tr>
                    <th className={cn(th, 'w-10 text-center')}>Sr.</th>
                    <th className={th}>Milestone</th>
                    <th className={cn(th, 'w-24 text-right')}>Percentage</th>
                    <th className={cn(th, 'w-32 text-right')}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payment.map((term, index) => (
                    <tr key={`${term.milestone}-${index}`}>
                      <td className={cn(td, 'text-center text-slate-500')}>{index + 1}</td>
                      <td className={td}>{term.milestone}</td>
                      <td className={cn(td, 'text-right')}>{term.percent}%</td>
                      <td className={cn(td, 'whitespace-nowrap text-right font-semibold')}>{money(term.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Payments shall be released within 30 days of receipt of a correct tax invoice, after certification by the
              buyer&apos;s site engineer.
            </p>
          </section>
        )}

        {/* ── 3. Delivery, execution and warranty ────────────────────────── */}
        <section>
          <SectionTitle number="3">Delivery, execution & warranty</SectionTitle>
          <dl className="grid grid-cols-1 overflow-hidden rounded-lg border border-slate-300 sm:grid-cols-2">
            <MetaRow label="Delivery period">{delivery.deliveryPeriod && `${delivery.deliveryPeriod} from the PO date`}</MetaRow>
            <MetaRow label="Delivery location">{delivery.deliveryLocation}</MetaRow>
            <MetaRow label="Mobilisation">{delivery.mobilisationPeriod && `Within ${delivery.mobilisationPeriod} of site readiness`}</MetaRow>
            <MetaRow label="Execution period">{delivery.executionPeriod}</MetaRow>
            <MetaRow label="Warranty">
              {delivery.warrantyMonths ? `${delivery.warrantyMonths} months from ${String(delivery.warrantyStartsFrom || '').toLowerCase()}` : ''}
            </MetaRow>
            <MetaRow label="Defect liability">
              {delivery.defectLiabilityMonths ? `${delivery.defectLiabilityMonths} months` : ''}
            </MetaRow>
          </dl>
        </section>

        {/* ── 4. Scope of work ───────────────────────────────────────────── */}
        {(quotation.scopeInclusions?.length > 0 || quotation.scopeExclusions?.length > 0) && (
          <section>
            <SectionTitle number="4">Scope of work</SectionTitle>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-slate-300 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Included in vendor&apos;s scope</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-slate-700">
                  {(quotation.scopeInclusions || []).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-300 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-rose-700">Excluded (buyer&apos;s scope)</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-slate-700">
                  {(quotation.scopeExclusions || []).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}

        {/* ── 5. Terms and conditions ────────────────────────────────────── */}
        <section>
          <SectionTitle number="5">Terms & conditions</SectionTitle>
          <ol className="list-decimal space-y-1.5 pl-5 text-[11px] leading-relaxed text-slate-700">
            {generalConditions.map((condition) => (
              <li key={condition}>{condition}</li>
            ))}
            {quotationTerms.map((term) => (
              <li key={`q-${term}`}>{term}</li>
            ))}
            <li>
              All other terms and conditions shall be as per the accepted quotation no. {qtnCode} dated{' '}
              {formatDate(quotation.quotationDate)}. In case of any conflict, the terms of this Purchase Order shall prevail.
            </li>
          </ol>
        </section>

        {/* ── Signatures ─────────────────────────────────────────────────── */}
        <section className="grid grid-cols-1 gap-4 border-t border-slate-300 pt-5 md:grid-cols-2">
          <div className="rounded-lg border border-slate-300 p-4">
            <p className="text-xs font-semibold text-slate-900">For {buyer.name}</p>
            <div className="mt-10 border-t border-dashed border-slate-400 pt-1.5 text-[11px] text-slate-600">
              <p className="font-semibold text-slate-800">Authorised Signatory</p>
              <p>
                {purchaseOrder.approvedBy?.name}
                {purchaseOrder.approvedBy?.designation ? `, ${purchaseOrder.approvedBy.designation}` : ''}
              </p>
              <p className="mt-1 text-slate-500">
                Prepared by: {purchaseOrder.preparedBy?.name || '—'}
                {purchaseOrder.preparedBy?.designation ? `, ${purchaseOrder.preparedBy.designation}` : ''}
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-slate-300 p-4">
            <p className="text-xs font-semibold text-slate-900">Accepted by vendor – For {vendor.name}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              We accept this Purchase Order with all the terms and conditions mentioned above.
            </p>
            <div className="mt-6 border-t border-dashed border-slate-400 pt-1.5 text-[11px] text-slate-600">
              <p className="font-semibold text-slate-800">Authorised Signatory & Company Seal</p>
              <p>Name / Date: ____________________</p>
            </div>
          </div>
        </section>
      </div>

      <footer className="rounded-b-xl border-t border-slate-300 bg-slate-50 px-4 py-2 text-center text-[10px] text-slate-500 sm:px-6">
        Please quote PO no. {purchaseOrder.poNumber} on all invoices, delivery challans and correspondence.
      </footer>
    </article>
  );
}
