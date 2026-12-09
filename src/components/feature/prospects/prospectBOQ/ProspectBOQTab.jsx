import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  Lock, Eye, Search, X, Building2, ListChecks, Layers, Calculator, Info, Loader2, AlertCircle, Landmark,
  PencilLine, Send, CircleCheck, CircleX, CircleDashed, History, ClipboardList,
} from 'lucide-react';
import InternalView from './InternalView';
import ClientView from './ClientView';
import { useProspectBOQ, floorsForItem } from './boqData';
import { estimationLabel } from '@/utils/boqDocUtils';
import { showToast } from '@/store/slices/uiSlice';
import ProspectEstimationService, { getEstimationErrorMessage } from '@/services/prospectEstimationService';
import MarkAsSentModal from '../ProspectEstimation/MarkAsSentModal';

/* ------------------------------------------------------------------ */
/* Data: latest estimation version of every tower of the prospect's    */
/* CURRENT project (see boqData.js). Other projects are never loaded.  */
/* Each line = one master list item of one tower (already summed over  */
/* its floors / rooms by the backend).                                 */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Aggregation helpers (exported so both views and exports reuse them) */
/* ------------------------------------------------------------------ */

export const ALL_TOWERS = 'ALL';
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
export const formatINR = (n) => `₹${inr.format(Number(n) || 0)}`;
export const formatAmount = (n) => inr.format(Number(n) || 0);
export const formatQty = (n) => qtyFormatter.format(Number(n) || 0);
export const today = () => new Date().toISOString().slice(0, 10);

/* ------------------------------------------------------------------ */
/* Estimation status (backend status of each tower's latest version)   */
/* ------------------------------------------------------------------ */

export const ESTIMATION_STATUS = {
  DRAFT: {
    label: 'Draft', hint: 'Being prepared · not shared yet', Icon: PencilLine,
    pill: 'border-amber-300 bg-amber-100 text-amber-800', card: 'border-amber-200 bg-amber-50/70', accent: 'bg-amber-500',
  },
  SENT: {
    label: 'Shared', hint: 'Shared with client · awaiting response', Icon: Send,
    pill: 'border-blue-300 bg-blue-100 text-blue-800', card: 'border-blue-200 bg-blue-50/70', accent: 'bg-blue-500',
  },
  APPROVED: {
    label: 'Approved', hint: 'Approved by client · read only', Icon: CircleCheck,
    pill: 'border-emerald-300 bg-emerald-100 text-emerald-800', card: 'border-emerald-200 bg-emerald-50/70', accent: 'bg-emerald-500',
  },
  REJECTED: {
    label: 'Rejected', hint: 'Rejected · next edit creates a new version', Icon: CircleX,
    pill: 'border-rose-300 bg-rose-100 text-rose-800', card: 'border-rose-200 bg-rose-50/70', accent: 'bg-rose-500',
  },
  SUPERSEDED: {
    label: 'Old version', hint: 'Replaced by a newer version', Icon: History,
    pill: 'border-slate-300 bg-slate-100 text-slate-700', card: 'border-slate-200 bg-slate-50', accent: 'bg-slate-400',
  },
};

// Tower of the project without any estimation yet.
const NOT_STARTED = {
  label: 'Not started', hint: 'No estimation yet', Icon: CircleDashed,
  pill: 'border-slate-300 bg-white text-slate-600', card: 'border-dashed border-slate-300 bg-white', accent: 'bg-slate-300',
};

// Order of the count chips in the status board header.
const STATUS_ORDER = ['APPROVED', 'SENT', 'DRAFT', 'REJECTED'];

export const statusLabel = (status) => ESTIMATION_STATUS[status]?.label || status || '';

export function EstimationStatusPill({ status, size = 'md' }) {
  const cfg = ESTIMATION_STATUS[status] || NOT_STARTED;
  const { Icon } = cfg;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-semibold ${
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      } ${cfg.pill}`}
    >
      <Icon className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      {cfg.label}
    </span>
  );
}

// Same master list item + same GST % = same BOQ line. Fallback: brand + model + unit.
function lineKey(l) {
  const base = l.itemId || [l.brand, l.modelNo, l.unit].map((v) => String(v ?? '').trim().toLowerCase()).join('|');
  return `${base}|gst:${Number(l.gstPct) || 0}`;
}

const towersInScope = (estimation, scope) =>
  (estimation?.towers ?? []).filter((t) => scope === ALL_TOWERS || t.towerId === scope);

/**
 * Turn estimation data into BOQ rows for a scope.
 *   scope = towerId    -> one tower
 *   scope = ALL_TOWERS -> every tower merged into one consolidated BOQ
 */
export function buildBOQ(estimation, scope) {
  const map = new Map();

  for (const tower of towersInScope(estimation, scope)) {
    for (const l of tower.lines ?? []) {
      const qty = Number(l.qty) || 0;
      if (qty <= 0) continue;
      const rate = Number(l.rate) || 0;
      const key = lineKey(l);

      let row = map.get(key);
      if (!row) {
        row = {
          key,
          itemId: l.itemId ?? null,
          material: l.material,
          brand: l.brand ?? '',
          sku: l.sku ?? '',
          modelNo: l.modelNo ?? '',
          hsnCode: l.hsnCode ?? '',
          unit: l.unit ?? 'Nos',
          system: l.system ?? 'General',
          gstPct: Number(l.gstPct) || 0,
          qty: 0,
          taxable: 0,
          labour: 0,
          labourGst: 0,
          labourGstPcts: new Set(),
          towerQty: {},
          // towerName -> floor-wise quantity of this item in that tower (bottom floor first)
          floorsByTower: {},
          byTower: new Map(), // towerName -> { qty, taxable, labour, labourGst, labourGstPct }
        };
        map.set(key, row);
      }
      const labour = Number(l.labour) || 0;
      const labourGst = Number(l.labourGst) || 0;
      const labourGstPct = Number(l.labourGstPct) || 0;
      row.qty += qty;
      row.taxable += qty * rate;
      row.labour += labour;
      row.labourGst += labourGst;
      if (labour) row.labourGstPcts.add(labourGstPct);
      row.towerQty[tower.towerName] = (row.towerQty[tower.towerName] || 0) + qty;
      if (!row.floorsByTower[tower.towerName]) {
        row.floorsByTower[tower.towerName] = floorsForItem(tower, l.masterListId);
      }
      const part = row.byTower.get(tower.towerName) || { qty: 0, taxable: 0, labour: 0, labourGst: 0, labourGstPct };
      part.qty += qty;
      part.taxable += qty * rate;
      part.labour += labour;
      part.labourGst += labourGst;
      row.byTower.set(tower.towerName, part);
    }
  }

  return [...map.values()]
    .map(({ byTower, labourGstPcts, ...r }) => {
      const taxable = round2(r.taxable);
      const gstAmount = round2((taxable * r.gstPct) / 100);
      // Per-tower breakdown (expandable row in Internal View).
      const towerBreakdown = [...byTower.entries()].map(([towerName, part]) => {
        const towerTaxable = round2(part.taxable);
        const towerGst = round2((towerTaxable * r.gstPct) / 100);
        const towerLabour = round2(part.labour);
        const towerLabourGst = round2(part.labourGst);
        return {
          towerName,
          qty: round2(part.qty),
          rate: part.qty ? round2(towerTaxable / part.qty) : 0,
          taxable: towerTaxable,
          gstAmount: towerGst,
          labourRate: part.qty ? round2(towerLabour / part.qty) : 0,
          labour: towerLabour,
          labourGstPct: part.labourGstPct,
          labourGst: towerLabourGst,
          finalAmount: round2(towerTaxable + towerGst + towerLabour + towerLabourGst),
        };
      });
      const labour = round2(r.labour);
      const labourGst = round2(r.labourGst);
      const pcts = [...labourGstPcts];
      return {
        ...r,
        qty: round2(r.qty),
        rate: r.qty ? round2(taxable / r.qty) : 0,
        taxable,
        gstAmount,
        // Labour & installation carries its own GST: Final = Amount + GST + Labour + Labour GST.
        labourRate: r.qty ? round2(labour / r.qty) : 0,
        labour,
        labourGstPct: pcts.length === 1 ? pcts[0] : pcts.length ? null : 0, // null: towers use different rates
        labourGst,
        finalAmount: round2(taxable + gstAmount + labour + labourGst),
        towerBreakdown,
        // Towers price this item differently (the rate shown is the weighted average).
        rateVaries: new Set(towerBreakdown.map((t) => t.rate)).size > 1,
        labourVaries: new Set(towerBreakdown.map((t) => t.labourRate)).size > 1,
        unpriced: taxable <= 0,
      };
    })
    .sort((a, b) => a.system.localeCompare(b.system) || a.material.localeCompare(b.material));
}

/** Additional charges of the towers in scope (kept per tower; not merged). */
export function buildCharges(estimation, scope) {
  return towersInScope(estimation, scope).flatMap((t) => t.charges ?? []);
}

export function filterRows(rows, { search, brand, system }) {
  const q = search.trim().toLowerCase();
  return rows.filter((r) => {
    if (brand && r.brand !== brand) return false;
    if (system && r.system !== system) return false;
    if (!q) return true;
    return [r.material, r.modelNo, r.hsnCode, r.sku, r.brand].some((v) => String(v).toLowerCase().includes(q));
  });
}

/** Materials (incl. labour & installation) + additional charges. `final` is the BOQ grand total. */
export function computeTotals(rows, charges = []) {
  const m = rows.reduce(
    (a, r) => ({
      subtotal: a.subtotal + r.taxable,
      gst: a.gst + r.gstAmount,
      labour: a.labour + (Number(r.labour) || 0),
      labourGst: a.labourGst + (Number(r.labourGst) || 0),
      final: a.final + r.finalAmount,
    }),
    { subtotal: 0, gst: 0, labour: 0, labourGst: 0, final: 0 }
  );
  const c = charges.reduce((a, r) => ({ taxable: a.taxable + r.taxable, gst: a.gst + r.gstAmount, final: a.final + r.finalAmount }), { taxable: 0, gst: 0, final: 0 });
  return {
    materialSubtotal: round2(m.subtotal),
    materialGst: round2(m.gst),
    labour: round2(m.labour),
    labourGst: round2(m.labourGst),
    materialFinal: round2(m.final),
    chargesTaxable: round2(c.taxable),
    chargesGst: round2(c.gst),
    chargesFinal: round2(c.final),
    // Before GST: material amount + labour + charges. GST: materials + labour + charges.
    subtotal: round2(m.subtotal + m.labour + c.taxable),
    gst: round2(m.gst + m.labourGst + c.gst),
    final: round2(m.final + c.final),
  };
}

export function buildTowerSections(estimation, scope, filters) {
  return towersInScope(estimation, scope)
    .map((t) => {
      const rows = filterRows(buildBOQ(estimation, t.towerId), filters);
      const charges = t.charges ?? [];
      return {
        towerId: t.towerId,
        towerName: t.towerName,
        estimationCode: t.estimationCode,
        version: t.version,
        status: t.status,
        rows,
        charges,
        totals: computeTotals(rows, charges),
      };
    })
    .filter((s) => s.rows.length > 0 || s.charges.length > 0);
}

const uniqSorted = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));

const VIEWS = [
  { id: 'internal', label: 'Internal View', hint: 'With pricing', Icon: Lock },
  { id: 'client', label: 'Client View', hint: 'Unpriced', Icon: Eye },
];

const controlCls =
  'h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600';

function Stat({ label, value, sub, Icon }) {
  return (
    <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-start justify-between">
        <span className="text-xs text-slate-500">{label}</span>
        <Icon className="h-4 w-4 text-slate-400" />
      </div>
      <div className="mt-1 truncate text-lg font-semibold text-slate-900" title={typeof value === 'string' ? value : undefined}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>}
    </div>
  );
}

/** Master project / legal entity card: { title, subtitle, lines, details: [[label, value]] } (boqData.js). */
function InfoCard({ label, box = {}, Icon }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</span>
        <Icon className="h-4 w-4 text-slate-400" />
      </div>
      <p className="text-[15px] font-semibold text-slate-900">{box.title || '—'}</p>
      {box.subtitle && <p className="text-xs font-medium text-slate-600">{box.subtitle}</p>}
      {(box.lines || []).map((line) => (
        <p key={line} className="text-xs text-slate-500">{line}</p>
      ))}
      {(box.details || []).length > 0 && (
        <dl className="mt-3 space-y-1 border-t border-slate-100 pt-2 text-xs">
          {box.details.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="shrink-0 text-slate-500">{k}</dt>
              <dd className="min-w-0 truncate text-right font-semibold text-slate-800" title={v}>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function Notice({ children, tone = 'slate' }) {
  const tones = {
    slate: 'border-dashed border-slate-300 bg-white text-slate-500',
    red: 'border-red-200 bg-red-50 text-red-700',
  };
  return <div className={`rounded-xl border p-10 text-center text-sm ${tones[tone]}`}>{children}</div>;
}


/**
 * Highlighted status of every tower's estimation (latest version).
 * Clicking a tower card shows only that tower in the BOQ; clicking it again shows all towers.
 */
function EstimationStatusBoard({ towers, pendingTowers = [], activeScope, onSelect, onMarkSent, sendingId }) {
  const counts = STATUS_ORDER.map((s) => [s, towers.filter((t) => t.status === s).length]).filter(([, n]) => n > 0);
  const allApproved = towers.length > 0 && pendingTowers.length === 0 && towers.every((t) => t.status === 'APPROVED');

  return (
    <section aria-label="Estimation status" className="rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-col gap-2 border-b border-slate-100 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-800">Estimation status</h3>
          <span className="hidden text-[11px] text-slate-400 sm:inline">Latest version of each tower</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {allApproved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white">
              <CircleCheck className="h-3.5 w-3.5" /> All towers approved
            </span>
          )}
          {counts.map(([s, n]) => (
            <span key={s} className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${ESTIMATION_STATUS[s].pill}`}>
              {n} {ESTIMATION_STATUS[s].label}
            </span>
          ))}
          {pendingTowers.length > 0 && (
            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${NOT_STARTED.pill}`}>
              {pendingTowers.length} {NOT_STARTED.label}
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {towers.map((t) => {
          const cfg = ESTIMATION_STATUS[t.status] || NOT_STARTED;
          const selected = activeScope === t.towerId;
          return (
            <div
              key={t.towerId}
              className={`relative overflow-hidden rounded-lg border transition-shadow hover:shadow-md ${cfg.card} ${
                selected ? 'shadow-md ring-2 ring-blue-600 ring-offset-1' : ''
              }`}
            >
              <span className={`absolute inset-y-0 left-0 w-1.5 ${cfg.accent}`} aria-hidden="true" />
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(selected ? ALL_TOWERS : t.towerId)}
                title={selected ? 'Show all towers' : `Show only ${t.towerName}`}
                className="block w-full py-2.5 pl-4 pr-3 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-slate-900">{t.towerName}</span>
                  <EstimationStatusPill status={t.status} size="sm" />
                </div>
                <p className="mt-1 truncate text-[11px] font-medium text-slate-700">{estimationLabel(t) || '—'}</p>
                <p className="truncate text-[11px] text-slate-500">{cfg.hint}</p>
              </button>
              {onMarkSent && selected && t.status === 'DRAFT' && t.estimationId && (
                <div className="px-3 pb-2.5 pl-4">
                  <MarkSentButton tower={t} onMarkSent={onMarkSent} sendingId={sendingId} />
                </div>
              )}
            </div>
          );
        })}

        {pendingTowers.map((name) => (
          <div key={`pending-${name}`} className={`relative overflow-hidden rounded-lg border py-2.5 pl-4 pr-3 ${NOT_STARTED.card}`}>
            <span className={`absolute inset-y-0 left-0 w-1.5 ${NOT_STARTED.accent}`} aria-hidden="true" />
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-semibold text-slate-500">{name}</span>
              <EstimationStatusPill status={null} size="sm" />
            </div>
            <p className="mt-1 text-[11px] text-slate-400">{NOT_STARTED.hint} · not in this BOQ</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Mark a tower's DRAFT estimation as sent to the client (opens the confirmation). */
function MarkSentButton({ tower, onMarkSent, sendingId, className = '' }) {
  const busy = sendingId === tower.estimationId;
  return (
    <button
      type="button"
      onClick={() => onMarkSent(tower)}
      disabled={sendingId != null}
      title={`Mark ${tower.towerName} as sent to the client`}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
      Mark as sent
    </button>
  );
}

/** Draft towers in the current scope, each with its Mark as sent button. */
function DraftEstimationsBar({ towers, onMarkSent, sendingId }) {
  if (!towers.length) return null;
  return (
    <section aria-label="Draft estimations" className="rounded-xl border border-amber-200 bg-amber-50">
      <div className="flex items-center gap-2 border-b border-amber-200/70 px-3 py-2">
        <PencilLine className="h-4 w-4 text-amber-700" />
        <h3 className="text-sm font-semibold text-amber-900">
          {towers.length === 1 ? 'Draft estimation' : `${towers.length} draft estimations`}
        </h3>
        <span className="hidden text-[11px] text-amber-700 sm:inline">Not sent to the client yet</span>
      </div>
      <ul className="divide-y divide-amber-200/70">
        {towers.map((t) => (
          <li key={t.towerId} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                {t.towerName}
                <EstimationStatusPill status={t.status} size="sm" />
              </p>
              <p className="truncate text-[11px] text-slate-600">{estimationLabel(t) || '—'}</p>
            </div>
            <MarkSentButton tower={t} onMarkSent={onMarkSent} sendingId={sendingId} className="w-full sm:w-auto" />
          </li>
        ))}
      </ul>
    </section>
  );
}

const EMPTY_FILTERS = { search: '', brand: '', system: '' };

export default function ProspectBOQTab({ prospect }) {
  const { loading, error, reload, project, estimation, boqProspect, company } = useProspectBOQ(prospect);
  const dispatch = useDispatch();
  const notify = (message, type = 'success') => dispatch(showToast({ type, message }));

  // Mark as sent: { tower, estimation, loading, error } while the confirmation is open.
  const [sendModal, setSendModal] = useState(null);
  const [sendingId, setSendingId] = useState(null);
  const openMarkSent = (tower) => {
    setSendingId(tower.estimationId);
    setSendModal({ tower, estimation: null, loading: true, error: '' });
    // The BOQ lines have no per-item prices check, so load the estimation for the modal.
    ProspectEstimationService.getById(tower.estimationId)
      .then((data) => {
        setSendModal((m) => (m?.tower.estimationId === tower.estimationId ? { ...m, estimation: data?.estimation || data, loading: false } : m));
      })
      .catch((loadError) => {
        setSendModal((m) =>
          m?.tower.estimationId === tower.estimationId
            ? { ...m, loading: false, error: getEstimationErrorMessage(loadError, 'Unable to load the estimation.') }
            : m
        );
      })
      .finally(() => setSendingId(null));
  };
  const confirmMarkSent = async () => {
    const { tower } = sendModal;
    await ProspectEstimationService.send(tower.estimationId);
    notify(`${tower.towerName} estimation marked as sent to the client.`);
    reload();
  };

  const [view, setView] = useState('internal');
  const [scope, setScope] = useState(ALL_TOWERS);
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const towers = estimation.towers;
  // A tower that disappeared after a reload falls back to All Towers.
  const activeScope = scope === ALL_TOWERS || towers.some((t) => t.towerId === scope) ? scope : ALL_TOWERS;

  const scopedRows = useMemo(() => buildBOQ(estimation, activeScope), [estimation, activeScope]);
  const rows = useMemo(() => filterRows(scopedRows, filters), [scopedRows, filters]);
  const charges = useMemo(() => buildCharges(estimation, activeScope), [estimation, activeScope]);
  const totals = useMemo(() => computeTotals(rows, charges), [rows, charges]);
  const brands = useMemo(() => uniqSorted(scopedRows.map((r) => r.brand)), [scopedRows]);
  const systems = useMemo(() => uniqSorted(scopedRows.map((r) => r.system)), [scopedRows]);
  const towerSections = useMemo(() => buildTowerSections(estimation, activeScope, filters), [estimation, activeScope, filters]);

  if (!project?.id) {
    return <Notice>This prospect has no project yet. Add a project and its towers to generate a BOQ.</Notice>;
  }
  if (loading && !towers.length) {
    return (
      <Notice>
        <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-blue-600" />
        Loading BOQ…
      </Notice>
    );
  }
  if (error) {
    return (
      <Notice tone="red">
        <AlertCircle className="mx-auto mb-2 h-5 w-5" />
        {error}
        <button type="button" onClick={reload} className="ml-2 font-semibold text-blue-700 underline underline-offset-2">
          Try again
        </button>
      </Notice>
    );
  }
  if (!towers.length) {
    return <Notice>Complete the Internal Estimation tab to generate a BOQ for {boqProspect.name || 'this project'}.</Notice>;
  }

  const isConsolidated = activeScope === ALL_TOWERS;
  const scopeTower = towers.find((t) => t.towerId === activeScope);
  const scopeName = isConsolidated ? 'All Towers (Consolidated)' : scopeTower?.towerName ?? activeScope;
  const isFiltered = rows.length !== scopedRows.length;
  const hasFilters = filters.search || filters.brand || filters.system;

  const changeScope = (next) => {
    setScope(next);
    // Keep brand/system filters only if they still exist in the new scope.
    const nextRows = buildBOQ(estimation, next);
    setFilters((f) => ({
      ...f,
      brand: nextRows.some((r) => r.brand === f.brand) ? f.brand : '',
      system: nextRows.some((r) => r.system === f.system) ? f.system : '',
    }));
  };
  const setFilter = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  // Props both views receive.
  const viewProps = { prospect: boqProspect, company, rows, charges, totals, scopeName, isConsolidated, isFiltered, towerSections };

  return (
    <div className="space-y-4 bg-[#F8FAFC] p-3 sm:p-4">

      {/* 1. View switcher */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="tablist" aria-label="BOQ view" className="flex w-full rounded-lg border border-slate-200 bg-white p-1 sm:inline-flex sm:w-auto">
          {VIEWS.map(({ id, label, hint, Icon }) => {
            const active = view === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setView(id)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors sm:flex-none sm:px-4 ${
                  active ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
                <span className={`hidden text-[11px] font-normal sm:inline ${active ? 'text-blue-100' : 'text-slate-400'}`}>{hint}</span>
              </button>
            );
          })}
        </div>
        {view === 'client' && (
          <div className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-800">
            <Info className="h-4 w-4 shrink-0" />
            Rates, GST and totals are hidden here and in Client View exports.
          </div>
        )}
      </div>

      {/* 2. Summary tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Scope" value={isConsolidated ? 'All Towers' : scopeName} sub={`${isConsolidated ? towers.length : 1} of ${towers.length} towers`} Icon={Building2} />
        <Stat
          label="Material lines"
          value={rows.length}
          sub={charges.length ? `+ ${charges.length} additional charge${charges.length === 1 ? '' : 's'}` : 'After merging duplicates'}
          Icon={ListChecks}
        />
        <Stat label="Categories" value={new Set(rows.map((r) => r.system)).size} sub="In current view" Icon={Layers} />
        {view === 'internal' ? (
          <Stat label="BOQ value (incl. GST & labour)" value={`₹${(totals.final / 100000).toFixed(2)} L`} sub={formatINR(totals.final)} Icon={Calculator} />
        ) : (
          <Stat label="BOQ value" value="Hidden" sub="Pricing is not shown in Client View" Icon={Calculator} />
        )}
      </div>

      {/* 2b. Estimation status of every tower (click a tower to show only that tower) */}
      {/* <EstimationStatusBoard
        towers={towers}
        pendingTowers={estimation.pendingTowers}
        activeScope={activeScope}
        onSelect={changeScope}
        onMarkSent={openMarkSent}
        sendingId={sendingId}
      /> */}

      {/* 2c. Draft estimations of the towers in scope → Mark as sent */}
      <DraftEstimationsBar
        towers={
          // Only for one selected tower; All Towers (consolidated) shows no Mark as sent.
          isConsolidated ? [] : towers.filter((t) => t.status === 'DRAFT' && t.estimationId && t.towerId === activeScope)
        }
        onMarkSent={openMarkSent}
        sendingId={sendingId}
      />

      {/* 3. Scope + filters (shared by both views) */}
      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 md:flex-row md:flex-wrap md:items-center">
        {/* Tower filter: highlighted so it stands out from the other filters */}
        <div
          className={`flex items-center gap-2 rounded-lg border-2 px-2 py-1 transition-colors md:mr-1 ${
            isConsolidated ? 'border-blue-200 bg-blue-50/70' : 'border-blue-500 bg-blue-50 shadow-sm shadow-blue-100'
          }`}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white">
            <Building2 className="h-4 w-4" />
          </span>
          <label htmlFor="boq-scope" className="shrink-0 text-[11px] font-bold uppercase tracking-wide text-blue-700">
            Tower
          </label>
          <select
            id="boq-scope"
            value={activeScope}
            onChange={(e) => changeScope(e.target.value)}
            className="h-8 min-w-0 flex-1 cursor-pointer rounded-md border border-blue-300 bg-white px-2 text-sm font-semibold text-blue-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 md:w-56 md:flex-none"
          >
            <option value={ALL_TOWERS}>All Towers (Consolidated)</option>
            {towers.map((t) => (
              <option key={t.towerId} value={t.towerId}>
                {t.towerName}{t.status ? ` · ${statusLabel(t.status)}` : ''}
              </option>
            ))}
          </select>
          {!isConsolidated && scopeTower && <EstimationStatusPill status={scopeTower.status} size="sm" />}
          {!isConsolidated && (
            <button
              type="button"
              onClick={() => changeScope(ALL_TOWERS)}
              aria-label="Show all towers"
              title="Show all towers"
              className="shrink-0 rounded-md p-1 text-blue-600 hover:bg-blue-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="relative md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="boq-search"
            type="search"
            value={filters.search}
            onChange={setFilter('search')}
            placeholder="Search material, model or HSN"
            className={`${controlCls} w-full pl-9`}
          />
        </div>
        <select id="boq-brand" value={filters.brand} onChange={setFilter('brand')} className={controlCls} aria-label="Brand">
          <option value="">All brands</option>
          {brands.map((b) => <option key={b}>{b}</option>)}
        </select>
        <select id="boq-system" value={filters.system} onChange={setFilter('system')} className={controlCls} aria-label="Category">
          <option value="">All categories</option>
          {systems.map((s) => <option key={s}>{s}</option>)}
        </select>
        {hasFilters && (
          <>
            <button
              type="button"
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm text-blue-600 hover:bg-blue-50"
            >
              <X className="h-4 w-4" /> Clear
            </button>
            <span className="text-xs text-amber-700 md:ml-auto">
              Showing {rows.length} of {scopedRows.length} lines.
            </span>
          </>
        )}
      </div>

      {/* 4. Active view: table + its own export buttons */}
      {view === 'internal' ? <InternalView {...viewProps} /> : <ClientView {...viewProps} />}

      <MarkAsSentModal
        open={Boolean(sendModal)}
        estimation={sendModal?.estimation}
        loading={sendModal?.loading}
        loadError={sendModal?.error}
        onConfirm={confirmMarkSent}
        onClose={() => setSendModal(null)}
      />
    </div>
  );
}
