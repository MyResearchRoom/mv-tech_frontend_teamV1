import { Layers, X } from 'lucide-react';

/* Floor-wise quantity of one material in one tower: one floor per row, bottom floor first.
   floors: row.floorsByTower[towerName] (ProspectBOQTab → buildBOQ / boqData → floorsForItem). */

const qtyFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const formatQty = (n) => qtyFormatter.format(Number(n) || 0);

/**
 * Table: # | Floor | Floor type | Quantity, then the tower total.
 * When the floors add up to less than the tower quantity (items not saved floor-wise),
 * the rest is shown on a "Not linked to a floor" row so the table still adds up.
 */
export function FloorTable({ floors = [], towerQty, unit }) {
  const floorSum = floors.reduce((sum, f) => sum + f.qty, 0);
  const rest = Math.round((Number(towerQty) - floorSum) * 100) / 100;

  if (!floors.length) {
    return (
      <p className="rounded-md border border-dashed border-slate-200 bg-white px-3 py-3 text-center text-xs text-slate-500">
        No floor-wise quantities are saved for this tower.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-xs">
        <thead className="bg-slate-50">
          <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
            <th className="w-10 px-3 py-1.5 text-left font-semibold">#</th>
            <th className="px-3 py-1.5 text-left font-semibold">Floor</th>
            <th className="px-3 py-1.5 text-left font-semibold">Floor type</th>
            <th className="px-3 py-1.5 text-right font-semibold">Quantity</th>
          </tr>
        </thead>
        <tbody>
          {floors.map((f, i) => (
            <tr key={f.key} className="border-b border-slate-100 last:border-0">
              <td className="px-3 py-1.5 text-slate-400">{i + 1}</td>
              <td className="px-3 py-1.5 font-semibold text-slate-800">{f.floorLabel}</td>
              <td className="px-3 py-1.5 text-slate-500">{f.floorType ? f.floorType.replace(/_/g, ' ') : '—'}</td>
              <td className="whitespace-nowrap px-3 py-1.5 text-right text-slate-800">
                {formatQty(f.qty)} <span className="text-slate-400">{unit}</span>
              </td>
            </tr>
          ))}
          {rest > 0.005 && (
            <tr className="border-t border-slate-100 bg-amber-50/50">
              <td className="px-3 py-1.5" />
              <td colSpan={2} className="px-3 py-1.5 italic text-amber-800">
                Not linked to a floor
              </td>
              <td className="whitespace-nowrap px-3 py-1.5 text-right text-amber-800">
                {formatQty(rest)} <span className="opacity-70">{unit}</span>
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
            <td className="px-3 py-1.5" />
            <td colSpan={2} className="px-3 py-1.5">
              Tower total · {floors.length} floor{floors.length === 1 ? '' : 's'}
            </td>
            <td className="whitespace-nowrap px-3 py-1.5 text-right">
              {formatQty(towerQty)} <span className="font-normal text-slate-500">{unit}</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/**
 * Modal with the floor table of one material in one tower.
 * request: { material, unit, towerName, towerQty, floors } | null (null = closed)
 */
export function FloorBreakdownModal({ request, onClose }) {
  if (!request) return null;
  const { material, unit, towerName, towerQty, floors } = request;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="boq-floor-breakdown-title"
        className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 id="boq-floor-breakdown-title" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Layers className="h-4 w-4 shrink-0 text-blue-600" />
              {towerName} · floor-wise quantity
            </h2>
            <p className="mt-1 truncate text-xs text-slate-500" title={material}>
              {material}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <FloorTable floors={floors} towerQty={towerQty} unit={unit} />
        </div>
      </div>
    </div>
  );
}
