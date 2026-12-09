import { useState } from 'react';
import BOQExportActions from '../../../../pdf/Prospect/ProspectBOQ/BOQExportAction';
import { FloorBreakdownModal } from './FloorBreakdown';
import { formatQty } from './ProspectBOQTab';
import { gstPctText, labourGstPctText } from '../../../../utils/boqDocUtils';

/* Client (unpriced / technical) BOQ: no rate or amount anywhere. GST % of the material
   (master list) and of labour & installation are shown, never a GST amount.
   Desktop (lg and up): table. Mobile / tablet: one card per material.
   Preview & Print / Download Excel output this same client BOQ (see BOQExportActions).
   Receives already scoped + filtered rows from ProspectBOQTab. */

const COLUMNS = [
  { id: 'material', label: 'Material', align: 'left' },
  { id: 'brand', label: 'Brand', align: 'left' },
  { id: 'hsnCode', label: 'HSN Code', align: 'left' },
  { id: 'modelNo', label: 'Model No.', align: 'left' },
  { id: 'gstPct', label: 'GST %', align: 'right' },
  { id: 'labourGstPct', label: 'Labour & Inst. GST %', align: 'right' },
  { id: 'towers', label: 'Towers', align: 'left', allTowersOnly: true },
  { id: 'qty', label: 'Quantity', align: 'right' },
];

/** Total quantity grouped by unit, e.g. 70 Meter · 207 Nos (different units are not added together). */
function totalQtyByUnit(rows) {
  const map = new Map();
  rows.forEach((r) => map.set(r.unit, (map.get(r.unit) || 0) + r.qty));
  return [...map.entries()].map(([unit, qty]) => ({ unit, qty })).sort((a, b) => a.unit.localeCompare(b.unit));
}

function QtyWithUnit({ row }) {
  return (
    <>
      <span className="font-medium text-slate-800">{formatQty(row.qty)}</span>{' '}
      <span className="text-slate-500">{row.unit}</span>
    </>
  );
}

/** Towers column (All Towers scope only): one chip per tower with its quantity.
    `compact` drops the "Tower " prefix (A · 36) so the table stays narrow; hover shows the full name.
    Clicking a chip opens that tower's floor-wise quantity. */
function TowerChips({ row, compact = false, onOpenFloors }) {
  return (
    <div className="flex flex-wrap gap-1">
      {Object.entries(row.towerQty).map(([tower, q]) => (
        <button
          type="button"
          key={tower}
          onClick={() => onOpenFloors(row, tower)}
          title={`${tower}: ${formatQty(q)} ${row.unit} · click for floor-wise quantity`}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 ring-blue-300 transition hover:bg-blue-50 hover:text-blue-700 hover:ring-1"
        >
          {compact ? tower.replace(/^Tower\s+/i, '') : tower}
          <span className="text-slate-400">·</span>
          <span className="text-slate-800">{formatQty(q)}</span>
        </button>
      ))}
    </div>
  );
}

/** One tower in scope: the quantity itself opens the floor-wise quantity. */
function FloorsLink({ row, onOpenFloors }) {
  const tower = Object.keys(row.towerQty || {})[0];
  if (!tower) return <QtyWithUnit row={row} />;
  return (
    <button
      type="button"
      onClick={() => onOpenFloors(row, tower)}
      title={`Show ${tower} floor-wise`}
      className="rounded px-1 text-right underline decoration-dotted decoration-slate-400 underline-offset-2 hover:bg-blue-50 hover:decoration-blue-500"
    >
      <QtyWithUnit row={row} />
    </button>
  );
}

// BOQ rows carry the labour amount; the GST text only needs to know whether there is labour.
const clientGstRow = (row) => ({ ...row, hasLabour: Number(row.labour) > 0 });

/* ------------------------------ Desktop table cell ------------------------------ */

function Cell({ id, row, isConsolidated, onOpenFloors }) {
  switch (id) {
    case 'material':
      return (
        <div>
          <div className="text-[13px] font-semibold text-slate-800">{row.material}</div>
          <div className="text-[11px] text-slate-400">{row.sku} · {row.system}</div>
        </div>
      );
    case 'qty':
      return isConsolidated ? <QtyWithUnit row={row} /> : <FloorsLink row={row} onOpenFloors={onOpenFloors} />;
    case 'gstPct':
      return gstPctText(row);
    case 'labourGstPct':
      return labourGstPctText(clientGstRow(row));
    case 'towers':
      return <TowerChips row={row} compact onOpenFloors={onOpenFloors} />;
    default:
      return row[id] || <span className="text-slate-300">–</span>;
  }
}

/* ------------------------------ Mobile / tablet card ------------------------------ */

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-slate-400">{label}</div>
      <div className="break-words text-sm text-slate-700">{children}</div>
    </div>
  );
}

function MaterialCard({ row, isConsolidated, onOpenFloors }) {
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-[13px] font-semibold text-slate-800">{row.material}</h4>
          <p className="text-[11px] text-slate-400">{row.sku} · {row.system}</p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] text-slate-400">Quantity</div>
          <div className="text-sm">
            {isConsolidated ? <QtyWithUnit row={row} /> : <FloorsLink row={row} onOpenFloors={onOpenFloors} />}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-3 border-t border-slate-100 pt-3">
        <Field label="Brand">{row.brand || '–'}</Field>
        <Field label="HSN">{row.hsnCode || '–'}</Field>
        <Field label="Model No.">{row.modelNo || '–'}</Field>
        <Field label="GST %">{gstPctText(row)}</Field>
        <Field label="Labour & Inst. GST %">{labourGstPctText(clientGstRow(row))}</Field>
      </div>

      {isConsolidated && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <div className="mb-1 text-[11px] uppercase tracking-wide text-slate-400">Towers · tap for floors</div>
          <TowerChips row={row} onOpenFloors={onOpenFloors} />
        </div>
      )}
    </article>
  );
}

/* ------------------------------ Additional charges (unpriced) ------------------------------ */

/** Client view lists what is charged for, never the amount. */
function ChargesList({ charges, isConsolidated }) {
  return (
    <div className="border-t border-slate-200 px-4 py-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h4 className="text-[13px] font-semibold text-slate-900">Additional charges</h4>
        <span className="text-xs text-slate-500">Amounts are shared in the quotation</span>
      </div>
      <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {charges.map((c, i) => (
          <li key={c.key} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
            <span className="min-w-0">
              <span className="mr-2 text-slate-400">{i + 1}.</span>
              <span className="font-medium text-slate-800">{c.name}</span>
              {c.remarks && <span className="block pl-5 text-[11px] text-slate-400">{c.remarks}</span>}
            </span>
            {isConsolidated && (
              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{c.towerName}</span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------ Total quantity ------------------------------ */

/**
 * Total quantity of the scope, per unit (units are never added together).
 * All Towers: a unit × tower table so each tower's share is visible.
 */
function QuantitySummary({ rows, qtyTotals, scopeName, isConsolidated }) {
  const towers = [...new Set(rows.flatMap((r) => Object.keys(r.towerQty || {})))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );
  const qtyFor = (unit, tower) =>
    rows.filter((r) => r.unit === unit).reduce((sum, r) => sum + (Number(r.towerQty?.[tower]) || 0), 0);
  const linesFor = (unit) => rows.filter((r) => r.unit === unit).length;
  const showTowers = isConsolidated && towers.length > 1;

  return (
    <div className="mx-3 mb-3 overflow-hidden rounded-lg border border-slate-200 sm:mx-4 sm:mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div>
          <h4 className="text-[14px] font-semibold text-slate-900">Total quantity · {scopeName}</h4>
          <p className="text-[11px] text-slate-500">
            {rows.length} line item{rows.length === 1 ? '' : 's'} · {qtyTotals.length} unit{qtyTotals.length === 1 ? '' : 's'} (units are not added together)
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {qtyTotals.map((t) => (
            <span key={t.unit} className="rounded-md bg-white px-2.5 py-1 text-xs text-slate-600 ring-1 ring-slate-200">
              <b className="text-sm text-slate-900">{formatQty(t.qty)}</b> {t.unit}
            </span>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-2 text-left">Unit</th>
              <th className="px-3 py-2 text-right">Line items</th>
              {showTowers && towers.map((tower) => (
                <th key={tower} className="whitespace-nowrap px-3 py-2 text-right">{tower}</th>
              ))}
              <th className="px-4 py-2 text-right">Total quantity</th>
            </tr>
          </thead>
          <tbody>
            {qtyTotals.map((t) => (
              <tr key={t.unit} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-2 font-medium text-slate-800">{t.unit}</td>
                <td className="px-3 py-2 text-right text-slate-500">{linesFor(t.unit)}</td>
                {showTowers && towers.map((tower) => {
                  const q = qtyFor(t.unit, tower);
                  return (
                    <td key={tower} className={`px-3 py-2 text-right ${q ? 'text-slate-700' : 'text-slate-300'}`}>
                      {q ? formatQty(q) : '–'}
                    </td>
                  );
                })}
                <td className="px-4 py-2 text-right font-bold text-slate-900">
                  {formatQty(t.qty)} <span className="font-bold text-slate-900">{t.unit}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------ Component ------------------------------ */

export default function ClientView({ prospect, company, rows, charges = [], scopeName, isConsolidated, towerSections = [] }) {
  // The Towers column only makes sense when several towers are merged.
  const columns = COLUMNS.filter((c) => !c.allTowersOnly || isConsolidated);
  const qtyTotals = totalQtyByUnit(rows);

  // Floor-wise quantity of one material in one tower (modal).
  const [floorRequest, setFloorRequest] = useState(null);
  const openFloors = (row, towerName) =>
    setFloorRequest({
      material: row.material,
      unit: row.unit,
      towerName,
      towerQty: row.towerQty?.[towerName] || 0,
      floors: row.floorsByTower?.[towerName] || [],
    });

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white">
      {/* Card header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">{scopeName} · Client BOQ</h3>
          <p className="text-xs text-slate-500">Technical bill of quantities. Pricing is not included.</p>
        </div>
        <BOQExportActions
          prospect={prospect}
          company={company}
          towerSections={towerSections}
          scopeName={scopeName}
          isConsolidated={isConsolidated}
        />
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-16 text-center text-sm text-slate-500">No materials match these filters.</div>
      ) : (
        <>
          {/* Desktop: table (lg and up) */}
          <div className="hidden overflow-x-auto px-4 pb-4 pt-2 lg:block">
            <table className="w-full min-w-[920px] text-sm text-slate-600">
              <thead>
                <tr className="border-b border-slate-200">
                  {columns.map((c) => (
                    <th
                      key={c.id}
                      scope="col"
                      className={`whitespace-nowrap px-3 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 ${
                        c.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-b border-slate-100 hover:bg-slate-50/70">
                    {columns.map((c) => (
                      <td
                        key={c.id}
                        className={`px-3 py-3 align-top ${c.align === 'right' ? 'text-right' : 'text-left'} ${
                          c.id === 'material' ? 'min-w-[240px]' : c.id === 'towers' ? 'min-w-[120px]' : c.id === 'labourGstPct' ? 'min-w-[90px]' : 'whitespace-nowrap'
                        }`}
                      >
                        <Cell id={c.id} row={r} isConsolidated={isConsolidated} onOpenFloors={openFloors} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile / tablet: cards (below lg) */}
          <div className="space-y-3 p-3 lg:hidden">
            <div className="grid gap-3 md:grid-cols-2">
              {rows.map((r) => (
                <MaterialCard key={r.key} row={r} isConsolidated={isConsolidated} onOpenFloors={openFloors} />
              ))}
            </div>
          </div>

          <QuantitySummary rows={rows} qtyTotals={qtyTotals} scopeName={scopeName} isConsolidated={isConsolidated} />
        </>
      )}

      {charges.length > 0 && <ChargesList charges={charges} isConsolidated={isConsolidated} />}

      <FloorBreakdownModal request={floorRequest} onClose={() => setFloorRequest(null)} />
    </section>
  );
}
