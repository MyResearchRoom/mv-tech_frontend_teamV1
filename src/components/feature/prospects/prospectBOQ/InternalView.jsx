import { Fragment, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Layers,
  List,
  Package,
  Receipt,
  Wallet,
  Wrench,
} from 'lucide-react';
import { formatINR, formatQty } from './ProspectBOQTab';
import BOQExportActions from '../../../../pdf/Prospect/ProspectBOQ/BOQExportAction';
import { FloorTable } from './FloorBreakdown';



const cx = (...classes) => classes.filter(Boolean).join(' ');

/** Total quantity grouped by unit; units are never added together. */
function totalQtyByUnit(rows) {
  const map = new Map();
  rows.forEach((r) => map.set(r.unit, (map.get(r.unit) || 0) + r.qty));
  return [...map.entries()].map(([unit, qty]) => ({ unit, qty })).sort((a, b) => b.qty - a.qty);
}

const sumBy = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);

/* ------------------------------ Sorting ------------------------------ */

const SORTS = {
  material: (a, b) => a.material.localeCompare(b.material),
  qty: (a, b) => a.qty - b.qty,
  rate: (a, b) => a.rate - b.rate,
  taxable: (a, b) => a.taxable - b.taxable,
  labour: (a, b) => a.labour - b.labour,
  finalAmount: (a, b) => a.finalAmount - b.finalAmount,
};

function SortHeader({ id, label, sort, onSort, align = 'right' }) {
  const active = sort.key === id;
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onSort(id)}
      className={cx(
        'inline-flex items-center gap-1 uppercase tracking-wide transition hover:text-slate-800',
        align === 'right' && 'flex-row-reverse',
        active ? 'text-blue-700' : ''
      )}
    >
      {label}
      <Icon className={cx('h-3 w-3', active ? 'text-blue-600' : 'text-slate-300')} />
    </button>
  );
}

/* ------------------------------ Small pieces ------------------------------ */

function SummaryTile({ label, value, sub, Icon, highlight }) {
  return (
    <div
      className={cx(
        'rounded-lg border px-3 py-2.5',
        highlight ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cx('text-[11px] font-medium uppercase tracking-wide', highlight ? 'text-blue-100' : 'text-slate-500')}>
          {label}
        </span>
        <Icon className={cx('h-4 w-4', highlight ? 'text-blue-100' : 'text-slate-400')} />
      </div>
      <div className={cx('mt-1 text-lg font-bold', highlight ? 'text-white' : 'text-slate-900')}>{value}</div>
      {sub && <div className={cx('text-[11px]', highlight ? 'text-blue-100' : 'text-slate-400')}>{sub}</div>}
    </div>
  );
}

function Rate({ row }) {
  if (row.unpriced) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700">
        <AlertTriangle className="h-3 w-3" /> Not priced
      </span>
    );
  }
  return (
    <span className="whitespace-nowrap">
      {formatINR(row.rate)}
      {row.rateVaries && (
        <span
          title="Towers use different rates; weighted average shown. Expand the row for each tower's rate."
          className="ml-1 rounded bg-amber-50 px-1 py-0.5 text-[10px] font-semibold text-amber-700"
        >
          avg
        </span>
      )}
    </span>
  );
}

// Labour GST % text; null means the towers use different rates.
const labourGstText = (pct) => (pct == null ? 'mixed' : `${pct}%`);

/** Labour & installation of a line: amount, rate per unit, then its GST % and GST amount. */
function Labour({ row }) {
  if (!row.labour) return <span className="text-slate-300">–</span>;
  return (
    <>
      <div className="text-[13px] text-slate-700">{formatINR(row.labour)}</div>
      <div className="text-[11px] text-slate-400">
        {formatINR(row.labourRate)} / {row.unit || 'unit'}
        {row.labourVaries && (
          <span title="Towers use different labour rates; average shown" className="ml-1 rounded bg-amber-50 px-1 text-[10px] font-semibold text-amber-700">
            avg
          </span>
        )}
      </div>
      <div className="text-[11px] text-slate-500">
        GST {labourGstText(row.labourGstPct)} · {formatINR(row.labourGst)}
      </div>
    </>
  );
}

/** Towers column (All Towers scope only): one chip per tower with its quantity. */
function TowerChips({ row }) {
  return (
    <div className="flex flex-wrap gap-1">
      {Object.entries(row.towerQty).map(([tower, q]) => (
        <span
          key={tower}
          title={`${tower}: ${formatQty(q)} ${row.unit}`}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600"
        >
          {tower.replace(/^Tower\s+/i, '')}
          <span className="text-slate-400">·</span>
          <span className="text-slate-800">{formatQty(q)}</span>
        </span>
      ))}
    </div>
  );
}

/** Expanded row: tower-wise breakdown of one material. Click a tower for its floor-wise quantity. */
function TowerBreakdown({ row }) {
  const [openTower, setOpenTower] = useState(null);
  return (
    <div className="overflow-x-auto rounded-lg border border-blue-100 bg-white">
      <p className="border-b border-slate-100 px-3 py-1.5 text-[11px] text-slate-500">
        Click a tower to see the quantity on each floor.
      </p>
      <table className="w-full min-w-[640px] text-xs">
        <thead>
          <tr className="border-b border-slate-100 text-[10px] uppercase tracking-wide text-slate-400">
            <th className="px-3 py-1.5 text-left font-semibold">Tower</th>
            <th className="px-3 py-1.5 text-right font-semibold">Quantity</th>
            <th className="px-3 py-1.5 text-right font-semibold">Rate</th>
            <th className="px-3 py-1.5 text-right font-semibold">Amount</th>
            <th className="px-3 py-1.5 text-right font-semibold">GST ({row.gstPct}%)</th>
            <th className="px-3 py-1.5 text-right font-semibold">Labour &amp; inst.</th>
            <th className="px-3 py-1.5 text-right font-semibold">Final</th>
          </tr>
        </thead>
        <tbody>
          {row.towerBreakdown.map((t) => {
            const floorsOpen = openTower === t.towerName;
            return (
            <Fragment key={t.towerName}>
            <tr
              onClick={() => setOpenTower(floorsOpen ? null : t.towerName)}
              aria-expanded={floorsOpen}
              title={floorsOpen ? 'Hide floors' : `Show ${t.towerName} floor-wise`}
              className={cx(
                'cursor-pointer border-b border-slate-50 last:border-0',
                floorsOpen ? 'bg-blue-50/70' : 'hover:bg-slate-50'
              )}
            >
              <td className="px-3 py-1.5 font-medium text-blue-700">
                <span className="inline-flex items-center gap-1">
                  {floorsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                  {t.towerName}
                </span>
              </td>
              <td className="px-3 py-1.5 text-right text-slate-700">
                {formatQty(t.qty)} <span className="text-slate-400">{row.unit}</span>
              </td>
              <td className={cx('px-3 py-1.5 text-right', t.rate ? 'text-slate-700' : 'text-amber-700')}>{formatINR(t.rate)}</td>
              <td className="px-3 py-1.5 text-right text-slate-700">{formatINR(t.taxable)}</td>
              <td className="px-3 py-1.5 text-right text-slate-500">{formatINR(t.gstAmount)}</td>
              <td className="px-3 py-1.5 text-right text-slate-700">
                {formatINR(t.labour)}
                {t.labourRate > 0 && <span className="block text-[10px] text-slate-400">{formatINR(t.labourRate)} / {row.unit || 'unit'}</span>}
                {t.labour > 0 && (
                  <span className="block text-[10px] text-slate-500">
                    GST {t.labourGstPct}% · {formatINR(t.labourGst)}
                  </span>
                )}
              </td>
              <td className="px-3 py-1.5 text-right font-semibold text-slate-900">{formatINR(t.finalAmount)}</td>
            </tr>
            {floorsOpen && (
              <tr className="border-b border-slate-100 bg-blue-50/40">
                <td colSpan={7} className="px-3 pb-3 pl-8 pt-1">
                  <FloorTable floors={row.floorsByTower?.[t.towerName] || []} towerQty={t.qty} unit={row.unit} />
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

/* ------------------------------ Desktop table ------------------------------ */

function MaterialRow({ row, index, isConsolidated, open, onToggle, colCount }) {
  return (
    <>
      <tr
        onClick={onToggle}
        className={cx(
          'cursor-pointer border-b border-slate-100 transition',
          open ? 'bg-blue-50/60' : 'hover:bg-slate-50',
          row.unpriced && !open && 'bg-amber-50/30'
        )}
      >
        <td className="w-8 px-2 py-2.5 text-center align-top">
          {open ? <ChevronDown className="mx-auto h-4 w-4 text-blue-600" /> : <ChevronRight className="mx-auto h-4 w-4 text-slate-400" />}
        </td>
        <td className="w-8 px-1 py-2.5 align-top text-xs text-slate-400">{index}</td>
        <td className="min-w-[220px] px-3 py-2.5 align-top">
          <div className="text-[13px] font-semibold text-slate-900">{row.material}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-400">
            {row.sku && <span className="font-mono text-slate-500">{row.sku}</span>}
            {row.hsnCode && <span>· HSN {row.hsnCode}</span>}
          </div>
        </td>
        <td className="px-3 py-2.5 align-top">
          <div className="text-[13px] text-slate-700">{row.brand || '–'}</div>
          <div className="text-[11px] text-slate-400">{row.modelNo || '–'}</div>
        </td>
        {isConsolidated && (
          <td className="min-w-[110px] px-3 py-2.5 align-top">
            <TowerChips row={row} />
          </td>
        )}
        <td className="whitespace-nowrap px-3 py-2.5 text-right align-top">
          <span className="text-[13px] font-semibold text-slate-900">{formatQty(row.qty)}</span>{' '}
          <span className="text-xs text-slate-500">{row.unit}</span>
        </td>
        <td className="px-3 py-2.5 text-right align-top text-[13px] text-slate-700">
          <Rate row={row} />
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right align-top text-[13px] text-slate-700">{formatINR(row.taxable)}</td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right align-top">
          <div className="text-[13px] text-slate-700">{formatINR(row.gstAmount)}</div>
          <div className="text-[11px] text-slate-400">{row.gstPct}%</div>
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right align-top">
          <Labour row={row} />
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right align-top text-[13px] font-bold text-slate-900">
          {formatINR(row.finalAmount)}
        </td>
      </tr>
      {open && (
        <tr className="border-b border-slate-100 bg-blue-50/40">
          <td colSpan={colCount} className="px-4 pb-3 pl-14 pt-1">
            <TowerBreakdown row={row} />
          </td>
        </tr>
      )}
    </>
  );
}

/* ------------------------------ Mobile / tablet card ------------------------------ */

function Field({ label, children, strong }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`break-words text-sm ${strong ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{children}</div>
    </div>
  );
}

function MaterialCard({ row, open, onToggle }) {
  return (
    <article className={cx('rounded-lg border bg-white p-3', open ? 'border-blue-200' : 'border-slate-200')}>
      <button type="button" onClick={onToggle} className="flex w-full items-start justify-between gap-3 text-left">
        <div className="min-w-0">
          <h4 className="text-[13px] font-semibold text-slate-900">{row.material}</h4>
          <p className="text-[11px] text-slate-400">{[row.sku, row.system].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] text-slate-400">Final amount</div>
          <div className="text-sm font-bold text-slate-900">{formatINR(row.finalAmount)}</div>
        </div>
      </button>

      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
        <Field label="Brand / Model">{[row.brand, row.modelNo].filter(Boolean).join(' · ') || '–'}</Field>
        <Field label="Quantity">
          {formatQty(row.qty)} {row.unit}
        </Field>
        <Field label="Rate">
          <Rate row={row} />
        </Field>
        <Field label={`GST ${row.gstPct}%`}>{formatINR(row.gstAmount)}</Field>
        <Field label="Labour & inst.">
          {row.labour ? `${formatINR(row.labour)} (${formatINR(row.labourRate)}/${row.unit || 'unit'})` : '–'}
          {row.labour > 0 && (
            <span className="block text-[11px] text-slate-500">
              GST {labourGstText(row.labourGstPct)} · {formatINR(row.labourGst)}
            </span>
          )}
        </Field>
      </div>

      <button type="button" onClick={onToggle} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        Tower breakdown ({row.towerBreakdown.length})
      </button>
      {open && (
        <div className="mt-2 overflow-x-auto">
          <TowerBreakdown row={row} />
        </div>
      )}
    </article>
  );
}

/* ------------------------------ Additional charges ------------------------------ */

function ChargesTable({ charges, isConsolidated, totals }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="border-t border-slate-200">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
      >
        <span className="flex items-center gap-2">
          {open ? <ChevronDown className="h-4 w-4 text-blue-600" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
          <span className="text-[13px] font-semibold text-slate-900">Additional charges</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{charges.length}</span>
        </span>
        <span className="text-right">
          <span className="block text-[10px] uppercase tracking-wide text-slate-400">Total incl. GST</span>
          <span className="block text-sm font-bold text-slate-900">{formatINR(totals.chargesFinal)}</span>
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3 sm:px-4 sm:pb-4">
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 md:hidden">
            {charges.map((c, i) => (
              <li key={c.key} className="px-3 py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium capitalize text-slate-900">
                      <span className="mr-1 text-slate-400">{i + 1}.</span>
                      {c.name}
                    </p>
                    {(isConsolidated || c.remarks) && (
                      <p className="text-[11px] text-slate-400">{[isConsolidated && c.towerName, c.remarks].filter(Boolean).join(' · ')}</p>
                    )}
                  </div>
                  <p className="shrink-0 text-[13px] font-bold text-slate-900">{formatINR(c.finalAmount)}</p>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Amount {formatINR(c.taxable)} · GST {c.gstPct}% {formatINR(c.gstAmount)}
                </p>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 bg-slate-50 px-3 py-2.5 text-[13px] font-semibold text-slate-900">
              <span>Additional charges total</span>
              <span>{formatINR(totals.chargesFinal)}</span>
            </li>
          </ul>
          <div className="hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
            <table className="w-full min-w-[620px] text-sm text-slate-600">
              <thead className="bg-slate-50">
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="w-8 px-3 py-2 text-left">#</th>
                  <th className="px-3 py-2 text-left">Charge</th>
                  {isConsolidated && <th className="px-3 py-2 text-left">Tower</th>}
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-right">GST</th>
                  <th className="px-3 py-2 text-right">Final Amount</th>
                </tr>
              </thead>
              <tbody>
                {charges.map((c, i) => (
                  <tr key={c.key} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 text-xs text-slate-400">{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <div className="text-[13px] font-medium capitalize text-slate-900">{c.name}</div>
                      {c.remarks && <div className="text-[11px] text-slate-400">{c.remarks}</div>}
                    </td>
                    {isConsolidated && (
                      <td className="px-3 py-2.5">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{c.towerName}</span>
                      </td>
                    )}
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-[13px]">{formatINR(c.taxable)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <div className="text-[13px]">{formatINR(c.gstAmount)}</div>
                      <div className="text-[11px] text-slate-400">{c.gstPct}%</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-[13px] font-bold text-slate-900">{formatINR(c.finalAmount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 text-[13px] font-semibold text-slate-900">
                  <td className="px-3 py-2.5" colSpan={isConsolidated ? 3 : 2}>
                    Additional charges total
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatINR(totals.chargesTaxable)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-600">{formatINR(totals.chargesGst)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatINR(totals.chargesFinal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Grand total ------------------------------ */

function GrandSummary({ scopeName, totals, hasCharges }) {
  const lines = [
    ['Materials amount', totals.materialSubtotal],
    ['GST on materials', totals.materialGst],
    ['Labour & installation', totals.labour],
    ['GST on labour & installation', totals.labourGst],
    ...(hasCharges
      ? [
          ['Additional charges', totals.chargesTaxable],
          ['GST on additional charges', totals.chargesGst],
        ]
      : []),
  ];
  return (
    <div className="flex flex-col gap-4 border-t border-slate-200 bg-slate-50/60 px-4 py-4 md:flex-row md:items-end md:justify-between">
      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-500 sm:grid-cols-3">
        <span>
          Amount before GST <b className="block text-sm text-slate-900">{formatINR(totals.subtotal)}</b>
          <span className="text-[10px]">incl. labour & installation</span>
        </span>
        <span>
          Total GST <b className="block text-sm text-slate-900">{formatINR(totals.gst)}</b>
        </span>
      </div>
      <dl className="w-full space-y-1.5 text-sm md:max-w-sm">
        {lines.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-slate-500">{label}</dt>
            <dd className="font-medium text-slate-800">{formatINR(value)}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 rounded-lg bg-blue-600 px-3 py-2.5 text-white">
          <dt className="text-sm font-semibold">{scopeName} grand total</dt>
          <dd className="text-[15px] font-bold">{formatINR(totals.final)}</dd>
        </div>
      </dl>
    </div>
  );
}

/* ------------------------------ Component ------------------------------ */

export default function InternalView({ prospect, company, rows, charges = [], totals, scopeName, isConsolidated, towerSections = [] }) {
  // false = All items (default, item-wise list); true = By category (grouped under category headers).
  const [grouped, setGrouped] = useState(false);
  const [sort, setSort] = useState({ key: 'material', dir: 'asc' });
  const [openRows, setOpenRows] = useState(() => new Set());
  const [closedGroups, setClosedGroups] = useState(() => new Set());

  const toggleIn = (setter) => (key) =>
    setter((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const toggleRow = toggleIn(setOpenRows);
  const toggleGroup = toggleIn(setClosedGroups);

  const onSort = (key) =>
    setSort((current) =>
      current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'material' ? 'asc' : 'desc' }
    );

  const sortedRows = useMemo(() => {
    const compare = SORTS[sort.key] || SORTS.material;
    return [...rows].sort((a, b) => (sort.dir === 'asc' ? compare(a, b) : compare(b, a)));
  }, [rows, sort]);

  // Category groups (in sort order of their names) with subtotals.
  const groups = useMemo(() => {
    const map = new Map();
    sortedRows.forEach((r) => {
      if (!map.has(r.system)) map.set(r.system, []);
      map.get(r.system).push(r);
    });
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, list]) => ({ name, rows: list, taxable: sumBy(list, 'taxable'), final: sumBy(list, 'finalAmount') }));
  }, [sortedRows]);

  const qtyTotals = totalQtyByUnit(rows);
  const unpricedCount = rows.filter((r) => r.unpriced).length;
  const allOpen = rows.length > 0 && rows.every((r) => openRows.has(r.key));
  const colCount = isConsolidated ? 11 : 10;

  const expandAll = () => {
    setClosedGroups(new Set());
    setOpenRows(new Set(rows.map((r) => r.key)));
  };
  const collapseAll = () => setOpenRows(new Set());

  let serial = 0;
  const renderRow = (r) => {
    serial += 1;
    return (
      <MaterialRow
        key={r.key}
        row={r}
        index={serial}
        isConsolidated={isConsolidated}
        open={openRows.has(r.key)}
        onToggle={() => toggleRow(r.key)}
        colCount={colCount}
      />
    );
  };

  const thBase = 'sticky top-0 z-10 whitespace-nowrap bg-slate-50 px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 shadow-[inset_0_-1px_0_#e2e8f0]';

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">{scopeName} · Internal BOQ</h3>
          <p className="text-xs text-slate-500">Quantity × Rate = Amount · Amount + GST = Final amount · click a row for tower-wise details</p>
        </div>
        <BOQExportActions
          prospect={prospect}
          company={company}
          towerSections={towerSections}
          scopeName={scopeName}
          isConsolidated={isConsolidated}
          priced
        />
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-slate-50/60 p-3 sm:p-4 md:grid-cols-3 xl:grid-cols-5">
        <SummaryTile label="Materials" value={formatINR(totals.materialSubtotal)} sub={`${rows.length} lines · before GST`} Icon={Package} />
        <SummaryTile label="GST" value={formatINR(totals.gst)} sub="Materials + additional charges" Icon={Receipt} />
        <SummaryTile
          label="Labour & installation"
          value={formatINR(totals.labour)}
          sub={`${rows.filter((r) => r.labour > 0).length} line${rows.filter((r) => r.labour > 0).length === 1 ? '' : 's'}`}
          Icon={Wrench}
        />
        <SummaryTile
          label="Additional charges"
          value={formatINR(totals.chargesFinal)}
          sub={`${charges.length} charge${charges.length === 1 ? '' : 's'} · incl. GST`}
          Icon={Wallet}
        />
        <SummaryTile label="Grand total" value={formatINR(totals.final)} sub="Incl. GST, labour and charges" Icon={Layers} highlight />
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-16 text-center text-sm text-slate-500">No materials match these filters.</div>
      ) : (
        <>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                {[
                  { id: false, label: 'All items', Icon: List },
                  { id: true, label: 'By category', Icon: Layers },
                ].map(({ id, label, Icon }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setGrouped(id)}
                    className={cx(
                      'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition',
                      grouped === id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
              {unpricedCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5" /> {unpricedCount} item{unpricedCount === 1 ? '' : 's'} not priced
                </span>
              )}
            </div>
            <div className="flex gap-3 text-xs font-semibold text-blue-600">
              <button type="button" onClick={allOpen ? collapseAll : expandAll} className="hover:underline">
                {allOpen ? 'Collapse all rows' : 'Expand all rows'}
              </button>
              {grouped && (
                <button
                  type="button"
                  onClick={() =>
                    setClosedGroups(closedGroups.size ? new Set() : new Set(groups.map((g) => g.name)))
                  }
                  className="hover:underline"
                >
                  {closedGroups.size ? 'Open all categories' : 'Close all categories'}
                </button>
              )}
            </div>
          </div>

          {/* Desktop: table (lg and up) */}
          <div className="hidden px-4 pb-4 pt-3 lg:block">
            <div className="max-h-[620px] overflow-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[1180px] text-sm text-slate-600">
                <thead>
                  <tr>
                    <th className={cx(thBase, 'w-8')} />
                    <th className={cx(thBase, 'w-8 px-1 text-left')}>#</th>
                    <th className={cx(thBase, 'text-left')}>
                      <SortHeader id="material" label="Material" sort={sort} onSort={onSort} align="left" />
                    </th>
                    <th className={cx(thBase, 'text-left')}>Brand / Model</th>
                    {isConsolidated && <th className={cx(thBase, 'text-left')}>Towers</th>}
                    <th className={cx(thBase, 'text-right')}>
                      <SortHeader id="qty" label="Quantity" sort={sort} onSort={onSort} />
                    </th>
                    <th className={cx(thBase, 'text-right')}>
                      <SortHeader id="rate" label="Rate" sort={sort} onSort={onSort} />
                    </th>
                    <th className={cx(thBase, 'text-right')}>
                      <SortHeader id="taxable" label="Amount" sort={sort} onSort={onSort} />
                    </th>
                    <th className={cx(thBase, 'text-right')}>GST</th>
                    <th className={cx(thBase, 'text-right')}>
                      <SortHeader id="labour" label="Labour & inst." sort={sort} onSort={onSort} />
                    </th>
                    <th className={cx(thBase, 'text-right')}>
                      <SortHeader id="finalAmount" label="Final" sort={sort} onSort={onSort} />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {grouped
                    ? groups.map((g) => {
                        const groupOpen = !closedGroups.has(g.name);
                        return (
                          <GroupRows key={g.name}>
                            <tr
                              onClick={() => toggleGroup(g.name)}
                              className="cursor-pointer border-b border-slate-200 bg-slate-100/70 hover:bg-slate-100"
                            >
                              <td className="px-2 py-2 text-center">
                                {groupOpen ? (
                                  <ChevronDown className="mx-auto h-4 w-4 text-slate-600" />
                                ) : (
                                  <ChevronRight className="mx-auto h-4 w-4 text-slate-500" />
                                )}
                              </td>
                              <td colSpan={colCount - 3} className="px-1 py-2">
                                <span className="text-[13px] font-semibold text-slate-800">{g.name}</span>
                                <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">
                                  {g.rows.length} item{g.rows.length === 1 ? '' : 's'}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right text-[11px] text-slate-500" />
                              <td className="whitespace-nowrap px-3 py-2 text-right text-[13px] font-semibold text-slate-800">
                                {formatINR(g.final)}
                              </td>
                            </tr>
                            {groupOpen && g.rows.map(renderRow)}
                          </GroupRows>
                        );
                      })
                    : sortedRows.map(renderRow)}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile / tablet: cards (below lg) */}
          <div className="space-y-3 p-3 lg:hidden">
            {sortedRows.map((r) => (
              <MaterialCard key={r.key} row={r} open={openRows.has(r.key)} onToggle={() => toggleRow(r.key)} />
            ))}
          </div>

          {/* Materials total */}
          <div className="mx-3 mb-3 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 sm:mx-4 sm:mb-4 sm:px-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-slate-900">
                Materials total <span className="font-normal text-slate-500">· {rows.length} line items</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {qtyTotals.map((t) => (
                  <span key={t.unit} className="rounded-md bg-white px-2 py-0.5 text-[11px] text-slate-600 ring-1 ring-slate-200">
                    <b className="text-slate-900">{formatQty(t.qty)}</b> {t.unit}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500 md:text-right">
              <span>
                Amount <b className="block text-sm text-slate-900">{formatINR(totals.materialSubtotal)}</b>
              </span>
              <span>
                GST <b className="block text-sm text-slate-900">{formatINR(totals.materialGst)}</b>
              </span>
              <span>
                Labour <b className="block text-sm text-slate-900">{formatINR(totals.labour)}</b>
              </span>
              <span>
                Total <b className="block text-[15px] text-slate-900">{formatINR(totals.materialFinal)}</b>
              </span>
            </div>
          </div>
        </>
      )}

      {charges.length > 0 && <ChargesTable charges={charges} isConsolidated={isConsolidated} totals={totals} />}
      <GrandSummary scopeName={scopeName} totals={totals} hasCharges={charges.length > 0} />
    </section>
  );
}

// Fragment wrapper so a category header and its rows share one key.
function GroupRows({ children }) {
  return <>{children}</>;
}
