import { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';

import { cn } from '@/utils/helpers';
import { Card, inputClass } from './EstimationShared';
import {
  PROJECT_COMMON_KEY,
  buildChargeRows,
  createCharge,
  formatINR,
  formatQty,
  sumRows,
} from '../../../../data/estimationData';

function AdditionalChargeRow({ charge, row, editing, onEdit, onSave, onCancel, onRemove }) {
  const [draft, setDraft] = useState(charge);
  const [error, setError] = useState('');

  useEffect(() => {
    if (editing) {
      setDraft(charge);
      setError('');
    }
  }, [editing, charge]);

  const draftRow = buildChargeRows([draft])[0];

  const save = () => {
    if (!draft.name.trim()) return setError('Enter a name for the charge.');
    if (!(Number(draft.amount) > 0)) return setError('Enter an amount greater than 0.');
    onSave({ ...draft, name: draft.name.trim(), amount: Number(draft.amount), gstRate: Number(draft.gstRate) || 0 });
  };

  if (!editing) {
    return (
      <tr className="bg-amber-50/40 hover:bg-amber-50/70">
        <td className="px-4 py-3">
          <p className="font-semibold text-slate-800">{charge.name}</p>
          <p className="text-[11px] text-amber-700">Additional charge</p>
        </td>
        <td className="px-2 py-3 text-slate-400">—</td>
        <td className="px-2 py-3 text-slate-700">{formatINR(row.totalPrice)}</td>
        <td className="px-2 py-3 text-slate-700">{formatINR(row.totalPrice)}</td>
        <td className="px-2 py-3 text-slate-700">{row.gstRate}%</td>
        <td className="px-4 py-3">
          <div className="flex items-center justify-end gap-1.5">
            <span className="font-semibold text-slate-900">{formatINR(row.finalAmount)}</span>
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${charge.name}`}
              className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              onClick={onRemove}
              aria-label={`Remove ${charge.name}`}
              className="rounded-md p-1 text-red-500 transition hover:bg-red-50"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr className="bg-blue-50/50">
      <td className="px-4 py-3">
        <input
          autoFocus
          value={draft.name}
          onChange={(event) => {
            setDraft((previous) => ({ ...previous, name: event.target.value }));
            setError('');
          }}
          placeholder="e.g. Labour charge"
          aria-label="Charge name"
          className={cn(inputClass, 'w-full')}
        />
        {error && <p className="mt-1 text-[11px] text-red-600">{error}</p>}
      </td>
      <td className="px-2 py-3 text-slate-400">—</td>
      <td className="px-2 py-3">
        <input
          type="number"
          min="0"
          step="0.01"
          value={draft.amount}
          onChange={(event) => {
            setDraft((previous) => ({ ...previous, amount: event.target.value }));
            setError('');
          }}
          placeholder="Amount"
          aria-label="Charge amount"
          className={cn(inputClass, 'w-28')}
        />
      </td>
      <td className="px-2 py-3 text-slate-700">{formatINR(draftRow.totalPrice)}</td>
      <td className="px-2 py-3">
        <input
          type="number"
          min="0"
          max="100"
          step="0.01"
          value={draft.gstRate}
          onChange={(event) => setDraft((previous) => ({ ...previous, gstRate: event.target.value }))}
          aria-label="GST percent"
          className={cn(inputClass, 'w-20')}
        />
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-1.5">
          <span className="font-semibold text-slate-900">{formatINR(draftRow.finalAmount)}</span>
          <button
            type="button"
            onClick={save}
            aria-label="Save charge"
            className="rounded-md bg-brand-600 p-1 text-white transition hover:bg-brand-700"
          >
            <Check size={13} />
          </button>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel"
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={13} />
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── Quantities: one table per tower ────────────────────────────────────────
export default function QuantitiesStep({ estimation, totals, onChange, notify }) {
  const [scope, setScope] = useState(estimation.towers[0]?.id || PROJECT_COMMON_KEY);
  const [editing, setEditing] = useState(false);
  // Id of the charge row being edited; new rows are added in edit mode.
  const [editingChargeId, setEditingChargeId] = useState(null);
  const [newChargeIds, setNewChargeIds] = useState([]);

  const selected =
    scope === PROJECT_COMMON_KEY
      ? { name: 'Project common', rows: totals.common.rows, chargeRows: totals.common.chargeRows }
      : (() => {
          const entry = totals.towers.find((t) => t.tower.id === scope) || totals.towers[0];
          return entry
            ? { name: entry.tower.name, rows: entry.rows, chargeRows: entry.chargeRows }
            : { name: '', rows: [], chargeRows: [] };
        })();

  const setRate = (itemId, value) =>
    onChange((previous) => ({
      ...previous,
      rates: { ...previous.rates, [itemId]: value === '' ? '' : Math.max(Number(value), 0) },
    }));

  const setQuantity = (itemId, value) =>
    onChange((previous) => ({
      ...previous,
      quantities: {
        ...previous.quantities,
        [scope]: {
          ...(previous.quantities?.[scope] || {}),
          [itemId]: Math.max(Number(value), 0),
        },
      },
    }));

  const updateCharges = (updater) =>
    onChange((previous) => {
      const charges = previous.additionalCharges || {};
      return { ...previous, additionalCharges: { ...charges, [scope]: updater(charges[scope] || []) } };
    });

  const addCharge = () => {
    if (editingChargeId) {
      notify('Save or cancel the open charge first.', 'error');
      return;
    }
    const charge = createCharge();
    updateCharges((list) => [...list, charge]);
    setNewChargeIds((ids) => [...ids, charge.id]);
    setEditingChargeId(charge.id);
  };

  const saveCharge = (charge) => {
    updateCharges((list) => list.map((item) => (item.id === charge.id ? charge : item)));
    setNewChargeIds((ids) => ids.filter((id) => id !== charge.id));
    setEditingChargeId(null);
    notify(`${charge.name} saved for ${selected.name}.`);
  };

  const removeCharge = (charge) => {
    updateCharges((list) => list.filter((item) => item.id !== charge.id));
    setNewChargeIds((ids) => ids.filter((id) => id !== charge.id));
    if (editingChargeId === charge.id) setEditingChargeId(null);
  };

  // Cancelling a new, never-saved charge removes it; cancelling an edit keeps the saved values.
  const cancelCharge = (charge) => {
    if (newChargeIds.includes(charge.id)) removeCharge(charge);
    else setEditingChargeId(null);
  };

  const changeScope = (next) => {
    if (editingChargeId) {
      const open = selected.chargeRows.find((row) => row.charge.id === editingChargeId);
      if (open) cancelCharge(open.charge);
    }
    setScope(next);
  };

  const rows = selected.rows;
  const chargeRows = selected.chargeRows;
  const allRows = [...rows, ...chargeRows];

  return (
    <Card
      title={`${selected.name} · quantities`}
      subtitle="Qty × Amount = Total price; Total price + GST = Final amount"
      bodyClassName="p-0"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(event) => changeScope(event.target.value)}
            aria-label="Tower"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-brand-500 focus:outline-none"
          >
            {estimation.towers.map((tower) => (
              <option key={tower.id} value={tower.id}>{tower.name}</option>
            ))}
            <option value={PROJECT_COMMON_KEY}>Project common (routes, panel)</option>
          </select>
          <button
            type="button"
            onClick={() => setEditing((value) => !value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              editing ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            )}
          >
            {editing ? <Check size={14} /> : <Pencil size={14} />}
            {editing ? 'Done' : 'Edit quantities & rates'}
          </button>
        </div>
      }
    >
      {allRows.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-sm text-slate-500">
            No items yet for {selected.name}. Add items to its rooms and floors in Floor mapping.
          </p>
          <button
            type="button"
            onClick={addCharge}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-brand-400 px-3 py-1.5 text-xs font-semibold text-brand-600 transition hover:bg-blue-50"
          >
            <Plus size={13} /> Additional charge
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-2.5">Material</th>
                <th className="px-2 py-2.5">Qty</th>
                <th className="px-2 py-2.5">Amount (per unit)</th>
                <th className="px-2 py-2.5">Total price</th>
                <th className="px-2 py-2.5">GST (%)</th>
                <th className="px-4 py-2.5 text-right">Final amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.material.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800">{row.material.productName}</p>
                    <p className="text-[11px] text-slate-400">{row.material.modelNumber} · {row.material.brand}</p>
                  </td>
                  <td className="px-2 py-3 text-slate-700">
                    {editing ? (
                      <div className="inline-flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={estimation.quantities?.[scope]?.[row.material.id] ?? row.qty}
                          onChange={(event) => {
                            if (event.target.value !== '') setQuantity(row.material.id, event.target.value);
                          }}
                          aria-label={`Quantity for ${row.material.productName}`}
                          className={cn(inputClass, 'w-24')}
                        />
                        <span className="text-[11px] text-slate-500">{row.material.unit}</span>
                      </div>
                    ) : (
                      <>{formatQty(row.qty)} {row.material.unit}</>
                    )}
                  </td>
                  <td className="px-2 py-3">
                    {editing ? (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={estimation.rates[row.material.id] ?? ''}
                        onChange={(event) => setRate(row.material.id, event.target.value)}
                        aria-label={`Amount per unit for ${row.material.productName}`}
                        className={cn(inputClass, 'w-28')}
                      />
                    ) : (
                      <span className="text-slate-700">{formatINR(row.rate)}</span>
                    )}
                  </td>
                  <td className="px-2 py-3 text-slate-700">{formatINR(row.totalPrice)}</td>
                  <td className="px-2 py-3 text-slate-700">{row.gstRate}%</td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">{formatINR(row.finalAmount)}</td>
                </tr>
              ))}

              {/* Additional charges come after all materials */}
              {chargeRows.map((row) => (
                <AdditionalChargeRow
                  key={row.charge.id}
                  charge={row.charge}
                  row={row}
                  editing={editingChargeId === row.charge.id}
                  onEdit={() => {
                    if (editingChargeId && editingChargeId !== row.charge.id) {
                      notify('Save or cancel the open charge first.', 'error');
                      return;
                    }
                    setEditingChargeId(row.charge.id);
                  }}
                  onSave={saveCharge}
                  onCancel={() => cancelCharge(row.charge)}
                  onRemove={() => removeCharge(row.charge)}
                />
              ))}

              {/* Small button just above the total row */}
              <tr>
                <td colSpan={6} className="px-4 py-2">
                  <button
                    type="button"
                    onClick={addCharge}
                    disabled={Boolean(editingChargeId)}
                    className="inline-flex items-center gap-1 rounded-md border border-dashed border-brand-400 px-2.5 py-1 text-[11px] font-semibold text-brand-600 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus size={12} /> Additional charge
                  </button>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900">
                <td className="px-4 py-3" colSpan={3}>{selected.name} total</td>
                <td className="px-2 py-3">{formatINR(sumRows(allRows, 'totalPrice'))}</td>
                <td className="px-2 py-3 text-xs font-medium text-slate-500">GST {formatINR(sumRows(allRows, 'gstAmount'))}</td>
                <td className="px-4 py-3 text-right">{formatINR(sumRows(allRows, 'finalAmount'))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {editing && rows.length > 0 && (
        <p className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500">
          An amount applies to that material in every tower of this estimation.
        </p>
      )}
    </Card>
  );
}