import { useEffect, useMemo, useState } from 'react';
import { Copy, X } from 'lucide-react';

/**
 * Pick the floors of a tower that a unit type row (unit type + count + flat numbers +
 * extra info + rooms) is copied to. Every floor of the tower is listed except the
 * source floor. Floors with read-only units (cancelled units) can't be picked.
 *
 * props:
 *   request:   { tower, floorIndex, row } | null   (null = closed)
 *   unitTypeName, floorSummary(floor): display helpers from TowerBuildingSection
 *   onConfirm(targetFloorIndexes), onClose()
 */
export default function CopyUnitRowModal({ request, unitTypeName, floorSummary, onConfirm, onClose }) {
  const [selected, setSelected] = useState(() => new Set());

  // Opened for another row (or closed): nothing selected. Keyed on ids, because the
  // request object is rebuilt on every render of the floor editor.
  const requestKey = request ? `${request.tower.id}|${request.floorIndex}|${request.row.rowId}` : '';
  useEffect(() => {
    setSelected(new Set());
  }, [requestKey]);

  const floors = useMemo(() => {
    if (!request) return [];
    const { tower, floorIndex, row } = request;
    return (tower.floorConfig || [])
      .map((floor, index) => ({
        index,
        floor,
        disabled: Boolean(floor.preserveUnits),
        hasType: (floor.unitRows || []).some(
          (r) => r.unitTypeId && String(r.unitTypeId) === String(row.unitTypeId)
        ),
      }))
      .filter((item) => item.index !== floorIndex);
  }, [request]);

  if (!request) return null;

  const { floorIndex, row } = request;
  const selectable = floors.filter((f) => !f.disabled);
  const allSelected = selectable.length > 0 && selectable.every((f) => selected.has(f.index));

  const toggle = (index) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const selectWhere = (test) => setSelected(new Set(selectable.filter(test).map((f) => f.index)));

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-unit-row-title"
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="copy-unit-row-title" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Copy size={16} className="text-brand-600" />
              Copy unit type to other floors
            </h2>
            <p className="mt-1 text-[11px] text-slate-500">
              {Number(row.count) || 0}× {unitTypeName || 'Unit'} from Floor {floorIndex + 1} is added to the
              floors you select, with its extra info and rooms. Existing units on those floors are kept.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px]">
          <span className="font-semibold text-slate-600">
            {selected.size} of {selectable.length} floor{selectable.length === 1 ? '' : 's'} selected
          </span>
          <span className="mx-1 text-slate-300">|</span>
          <button
            type="button"
            onClick={() => (allSelected ? setSelected(new Set()) : selectWhere(() => true))}
            disabled={!selectable.length}
            className="font-semibold text-brand-600 hover:underline disabled:opacity-40"
          >
            {allSelected ? 'Clear all' : 'Select all'}
          </button>
          <button
            type="button"
            onClick={() => selectWhere((f) => f.index > floorIndex)}
            disabled={!selectable.some((f) => f.index > floorIndex)}
            className="font-semibold text-brand-600 hover:underline disabled:opacity-40"
          >
            Floors above
          </button>
          <button
            type="button"
            onClick={() => selectWhere((f) => !f.hasType)}
            disabled={!selectable.some((f) => !f.hasType)}
            className="font-semibold text-brand-600 hover:underline disabled:opacity-40"
          >
            Floors without this type
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {floors.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-slate-500">
              This tower has no other floors. Add floors first.
            </p>
          ) : (
            <ul className="space-y-1">
              {floors.map(({ index, floor, disabled, hasType }) => (
                <li key={index}>
                  <label
                    className={`flex items-center gap-3 rounded-lg px-2 py-2 text-xs ${
                      disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(index)}
                      disabled={disabled}
                      onChange={() => toggle(index)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600"
                    />
                    <span className="w-16 shrink-0 font-semibold text-slate-800">Floor {index + 1}</span>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {floor.floorType || 'TYPICAL'}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[11px] text-slate-500">
                      {floorSummary(floor) || 'No units yet'}
                    </span>
                    {disabled ? (
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Read-only units
                      </span>
                    ) : hasType ? (
                      <span
                        title="This floor already has this unit type; copying adds another row of it"
                        className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700"
                      >
                        Has this type
                      </span>
                    ) : null}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selected.size}
            onClick={() => onConfirm([...selected].sort((a, b) => a - b))}
            className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            Copy to {selected.size || ''} floor{selected.size === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}
