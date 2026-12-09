import { useState } from 'react';
import { Check, Lock, Pencil, Plus, Trash2, X } from 'lucide-react';

import { cn } from '@/utils/helpers';
import TableComponent from '@/components/common/tableComponent';
import { Card, inputClass } from './EstimationShared';
import ChargeModal from './ChargeModal';
import {
  PROJECT_COMMON_KEY,
  buildChargeRows,
  createCharge,
  formatINR,
  formatQty,
} from '../../../../data/estimationData';

const ALL_TOWERS = 'all';

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const sum = (list, key) => round2(list.reduce((total, row) => total + (Number(row[key]) || 0), 0));

// Same formula as the Quantities step:
// Total price = Qty × Amount + Qty × Labour; GST on the total price; Final = Total price + GST
// gstOnLabour = false: GST only on the material price (backend rule: labour & installation has no GST).
const withLabour = (row, labourRate, gstOnLabour = true) => {
  const qty = Number(row.qty) || 0;
  const labour = Number(labourRate) || 0;
  const labourTotal = round2(qty * labour);
  const totalPrice = round2(round2(row.totalPrice) + labourTotal);
  const gstBase = gstOnLabour ? totalPrice : round2(row.totalPrice);
  const gstAmount = round2((gstBase * (Number(row.gstRate) || 0)) / 100);
  return { ...row, labourRate: labour, labourTotal, totalPrice, gstAmount, finalAmount: round2(totalPrice + gstAmount) };
};

// "120 Nos · 350 m" — quantities are added per unit, never across units
const totalQtyByUnit = (rows) => {
  const byUnit = rows.reduce((acc, row) => {
    const unit = row.material.unit || '';
    acc[unit] = (acc[unit] || 0) + (Number(row.qty) || 0);
    return acc;
  }, {});
  return Object.entries(byUnit)
    .map(([unit, qty]) => `${formatQty(qty)}${unit ? ` ${unit}` : ''}`)
    .join(' · ');
};


export default function InternalCostingStep({
  estimation,
  totals,
  onChange,
  notify,
  gstOnLabour = true,
  chargeApi,
  chargesOnly = false,
}) {
  const [scope, setScope] = useState(ALL_TOWERS);
  const [editingChargeId, setEditingChargeId] = useState(null);
  const [chargeDraft, setChargeDraft] = useState(null);
  const [chargeError, setChargeError] = useState('');
  const [newChargeIds, setNewChargeIds] = useState([]);
  const [busyChargeId, setBusyChargeId] = useState(null);
  // Charges only (Additional charges tab): add / edit in the same modal as Total quantities.
  // null = closed; { charge: null } = add; { charge } = edit.
  const [chargeModal, setChargeModal] = useState(null);

  const canEdit = typeof onChange === 'function';
  const toast = (message, type = 'success') => notify?.(message, type);

  // All towers: project-wide rows. One towe
  // r: that tower's rows and charges.
  const selected =
    scope === ALL_TOWERS
      ? {
          name: 'Project',
          rows: totals.projectRows,
          chargeRows: totals.projectChargeRows,
        }
      : (() => {
          const entry = totals.towers.find((t) => t.tower.id === scope);
          return entry
            ? {
                name: entry.tower.name,
                rows: entry.rows,
                chargeRows: entry.chargeRows.map((row) => ({ ...row, scopeName: entry.tower.name })),
              }
            : { name: '', rows: [], chargeRows: [] };
        })();

  // Where a charge is stored: additionalCharges[towerId] or additionalCharges[PROJECT_COMMON_KEY].
  // In the All towers view, new charges go to Project common.
  const chargeScopeOf = (chargeId) => {
    const found = Object.entries(estimation.additionalCharges || {}).find(([, list]) =>
      (list || []).some((charge) => charge.id === chargeId)
    );
    return found ? found[0] : scope === ALL_TOWERS ? PROJECT_COMMON_KEY : scope;
  };

  const updateCharges = (chargeScope, updater) =>
    onChange((previous) => {
      const charges = previous.additionalCharges || {};
      return { ...previous, additionalCharges: { ...charges, [chargeScope]: updater(charges[chargeScope] || []) } };
    });

  const closeChargeEditor = () => {
    setEditingChargeId(null);
    setChargeDraft(null);
    setChargeError('');
  };

  const startEditCharge = (charge) => {
    setEditingChargeId(charge.id);
    setChargeDraft({ ...charge });
    setChargeError('');
  };

  // Modal save (charges only). Errors are re-thrown so the modal shows them.
  const saveChargeFromModal = async (values) => {
    const existing = chargeModal?.charge || null;
    if (chargeApi) {
      await chargeApi.save({ ...(existing || {}), ...values }, !existing);
      return;
    }
    if (existing) {
      updateCharges(chargeScopeOf(existing.id), (list) =>
        list.map((item) => (item.id === existing.id ? { ...item, ...values } : item))
      );
    } else {
      updateCharges(scope === ALL_TOWERS ? PROJECT_COMMON_KEY : scope, (list) => [...list, { ...createCharge(), ...values }]);
    }
    toast(`${values.name} saved.`);
  };

  const addCharge = () => {
    if (chargesOnly) {
      setChargeModal({ charge: null });
      return;
    }
    if (editingChargeId) {
      toast('Save or cancel the open charge first.', 'error');
      return;
    }
    const charge = createCharge();
    updateCharges(scope === ALL_TOWERS ? PROJECT_COMMON_KEY : scope, (list) => [...list, charge]);
    setNewChargeIds((ids) => [...ids, charge.id]);
    startEditCharge(charge);
  };

  const saveCharge = async () => {
    if (!chargeDraft.name?.trim()) return setChargeError('Enter a name for the charge.');
    if (!(Number(chargeDraft.amount) > 0)) return setChargeError('Enter an amount greater than 0.');

    const charge = {
      ...chargeDraft,
      name: chargeDraft.name.trim(),
      amount: Number(chargeDraft.amount),
      gstRate: Number(chargeDraft.gstRate) || 0,
    };

    if (chargeApi) {
      setBusyChargeId(charge.id);
      try {
        await chargeApi.save(charge, newChargeIds.includes(charge.id));
        setNewChargeIds((ids) => ids.filter((id) => id !== charge.id));
        closeChargeEditor();
      } catch (saveError) {
        setChargeError(saveError?.message || 'Unable to save the charge.');
      } finally {
        setBusyChargeId(null);
      }
      return undefined;
    }

    const chargeScope = chargeScopeOf(charge.id);
    updateCharges(chargeScope, (list) => list.map((item) => (item.id === charge.id ? charge : item)));
    setNewChargeIds((ids) => ids.filter((id) => id !== charge.id));
    closeChargeEditor();
    toast(`${charge.name} saved${chargeScope === PROJECT_COMMON_KEY ? ' as a project charge' : ` for ${selected.name}`}.`);
  };

  const removeCharge = async (charge) => {
    // Saved on the server: delete there; the parent refreshes the list.
    if (chargeApi && !newChargeIds.includes(charge.id)) {
      if (!window.confirm(`Delete ${charge.name}?`)) return;
      setBusyChargeId(charge.id);
      try {
        await chargeApi.remove(charge);
        if (editingChargeId === charge.id) closeChargeEditor();
      } catch (removeError) {
        toast(removeError?.message || 'Unable to delete the charge.', 'error');
      } finally {
        setBusyChargeId(null);
      }
      return;
    }
    updateCharges(chargeScopeOf(charge.id), (list) => list.filter((item) => item.id !== charge.id));
    setNewChargeIds((ids) => ids.filter((id) => id !== charge.id));
    if (editingChargeId === charge.id) closeChargeEditor();
  };

  // Cancelling a new, never-saved charge removes it; cancelling an edit keeps the saved values.
  const cancelCharge = (charge) => {
    if (newChargeIds.includes(charge.id)) removeCharge(charge);
    else closeChargeEditor();
  };

  const changeScope = (next) => {
    if (editingChargeId && chargeDraft) cancelCharge(chargeDraft);
    setScope(next);
  };

  const labourRates = estimation.labourRates || {};
  const materialRows = chargesOnly
    ? []
    : selected.rows.map((row) => withLabour(row, labourRates[row.material.id], gstOnLabour));

  // The charge being edited shows its draft values live.
  const chargeRows = selected.chargeRows.map((row) =>
    row.charge.id === editingChargeId && chargeDraft
      ? { ...buildChargeRows([chargeDraft])[0], charge: row.charge, scopeName: row.scopeName }
      : row
  );

  const allRows = [...materialRows, ...chargeRows];

  const tableData = [
    ...materialRows.map((row) => ({ ...row, id: `material-${row.material.id}`, kind: 'material' })),
    ...chargeRows.map((row) => ({ ...row, id: `charge-${row.charge.id}`, kind: 'charge' })),
  ];

  const isEditingCharge = (item) => item.kind === 'charge' && item.charge.id === editingChargeId;
  const chargeScopeLabel = (item) =>
    item.scopeName || (chargeScopeOf(item.charge.id) === PROJECT_COMMON_KEY ? 'Project common' : selected.name);

  const columns = [
    {
      label: 'Material',
      width: '25%',
      headerClassName: 'text-left',
      className: 'text-left',
      render: (item) => {
        if (item.kind === 'charge') {
          if (isEditingCharge(item)) {
            return (
              <div>
                <input
                  autoFocus
                  value={chargeDraft.name}
                  onChange={(event) => {
                    setChargeDraft((previous) => ({ ...previous, name: event.target.value }));
                    setChargeError('');
                  }}
                  placeholder="e.g. Transport"
                  aria-label="Charge name"
                  className={cn(inputClass, 'w-full')}
                />
                {chargeError && <p className="mt-1 text-[11px] text-red-600">{chargeError}</p>}
              </div>
            );
          }
          return (
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-800 capitalize">{item.charge.name}</p>
              {/* <p className="truncate text-[11px] text-amber-700">Additional charge · {chargeScopeLabel(item)}</p> */}
            </div>
          );
        }
        return (
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-800">{item.material.productName}</p>
            <p className="truncate text-[11px] text-slate-400">
              {[item.material.modelNumber, item.material.brand].filter(Boolean).join(' · ')}
            </p>
          </div>
        );
      },
    },
    {
      label: 'Qty',
      width: '10%',
      render: (item) =>
        item.kind === 'charge' ? (
          <span className="text-slate-400">—</span>
        ) : (
          <span className="whitespace-nowrap">
            {formatQty(item.qty)} {item.material.unit}
          </span>
        ),
    },
    {
      label: 'Amount / unit',
      width: '12%',
      render: (item) =>
        isEditingCharge(item) ? (
          <input
            type="number"
            min="0"
            step="0.01"
            value={chargeDraft.amount}
            onChange={(event) => {
              setChargeDraft((previous) => ({ ...previous, amount: event.target.value }));
              setChargeError('');
            }}
            placeholder="Amount"
            aria-label="Charge amount"
            className={cn(inputClass, 'w-full')}
          />
        ) : (
          formatINR(item.kind === 'charge' ? item.totalPrice : item.rate)
        ),
    },
    {
      label: 'Labour / unit',
      width: '10%',
      render: (item) => (item.kind === 'charge' ? <span className="text-slate-400">—</span> : formatINR(item.labourRate)),
    },
    {
      label: 'Total price',
      width: '12%',
      render: (item) => formatINR(item.totalPrice),
    },
    {
      label: 'GST',
      width: '12%',
      render: (item) =>
        isEditingCharge(item) ? (
          <div className="flex items-center justify-center gap-1">
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={chargeDraft.gstRate}
              onChange={(event) => setChargeDraft((previous) => ({ ...previous, gstRate: event.target.value }))}
              aria-label="GST percent"
              className={cn(inputClass, 'w-16')}
            />
            <span className="text-[11px] text-slate-500">%</span>
          </div>
        ) : (
          <div className="leading-tight">
            <p>{formatINR(item.gstAmount)}</p>
            <p className="text-[11px] text-slate-400">{item.gstRate}%</p>
          </div>
        ),
    },
    {
      label: 'Final amount',
      width: '12%',
      headerClassName: 'text-right',
      className: 'text-right font-semibold text-slate-900',
      render: (item) => formatINR(item.finalAmount),
    },
  ];

  // Charges only: Charge · Amount · GST (default 0 %) · Final amount.
  const CHARGE_ONLY_COLUMNS = {
    Material: { label: 'Charge', width: '38%' },
    'Amount / unit': { label: 'Amount', width: '18%' },
    GST: { label: 'GST', width: '18%' },
    'Final amount': { label: 'Final amount', width: '18%' },
  };
  const visibleColumns = chargesOnly
    ? columns
        .filter((column) => CHARGE_ONLY_COLUMNS[column.label])
        .map((column) => ({ ...column, ...CHARGE_ONLY_COLUMNS[column.label] }))
    : columns;

  // Actions column (≈7% left over): edit / remove for additional charges only.
  const renderActions = (item) => {
    if (!canEdit || item.kind !== 'charge') return null;

    if (isEditingCharge(item)) {
      return (
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={saveCharge}
            disabled={Boolean(busyChargeId)}
            aria-label="Save charge"
            className="rounded-md bg-brand-600 p-1 text-white transition hover:bg-brand-700 disabled:opacity-50"
          >
            <Check size={13} />
          </button>
          <button
            type="button"
            onClick={() => cancelCharge(item.charge)}
            disabled={Boolean(busyChargeId)}
            aria-label="Cancel"
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={13} />
          </button>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (chargesOnly) {
              setChargeModal({ charge: item.charge });
              return;
            }
            if (editingChargeId && editingChargeId !== item.charge.id) {
              toast('Save or cancel the open charge first.', 'error');
              return;
            }
            startEditCharge(item.charge);
          }}
          disabled={Boolean(busyChargeId)}
          aria-label={`Edit ${item.charge.name}`}
          className="rounded-md p-1 text-blue-600 transition hover:bg-blue-100 hover:text-blue-700"
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          onClick={() => removeCharge(item.charge)}
          disabled={Boolean(busyChargeId)}
          aria-label={`Remove ${item.charge.name}`}
          className="rounded-md p-1 text-red-500 transition hover:bg-red-50"
        >
          <Trash2 size={13} />
        </button>
      </div>
    );
  };

  const addChargeButton = canEdit && (
    <button
      type="button"
      onClick={addCharge}
      disabled={Boolean(editingChargeId) || Boolean(busyChargeId)}
      className="inline-flex items-center gap-1 rounded-md border border-dashed border-brand-400 px-2.5 py-1 text-[11px] font-semibold text-brand-600 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Plus size={12} /> Additional charge{scope === ALL_TOWERS && !chargeApi ? ' (project)' : ''}
    </button>
  );

  return (
    <div className="space-y-4">
      {/* <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <Lock size={18} className="mt-0.5 text-rose-600" />
          <div>
            <p className="text-sm font-semibold text-rose-800">Confidential internal costing</p>
            <p className="text-xs text-rose-700">Rates and margins never appear in client BOQs.</p>
          </div>
        </div>
        <span className="rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700">
          Authorised only
        </span>
      </div> */}

      <Card
        title={chargesOnly ? 'Other charges' : scope === ALL_TOWERS ? 'Project costing' : `${selected.name} costing`}
        subtitle={
          chargesOnly
            ? 'Additional charges of this estimation (transport, testing …)'
            : scope === ALL_TOWERS
              ? 'All towers, project common items and charges'
              : `Materials and additional charges of ${selected.name}`
        }
        bodyClassName="p-0"
        action={
          chargesOnly ? (addChargeButton || undefined) : (
          <select
            value={scope}
            onChange={(event) => changeScope(event.target.value)}
            aria-label="Tower"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-brand-500 focus:outline-none"
          >
            <option value={ALL_TOWERS}>All towers</option>
            {estimation.towers.map((tower) => (
              <option key={tower.id} value={tower.id}>
                {tower.name}
              </option>
            ))}
          </select>
          )
        }
      >
        {allRows.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm text-slate-500">
              {chargesOnly
                ? 'No other charges added yet.'
                : scope === ALL_TOWERS
                  ? 'No items added yet.'
                  : `No items added yet for ${selected.name}.`}
            </p>
            {addChargeButton && !chargesOnly && <div className="mt-3">{addChargeButton}</div>}
          </div>
        ) : (
          <div className="space-y-3 p-3 sm:p-4">
            <TableComponent columns={visibleColumns} data={tableData} actions={canEdit ? renderActions : undefined} actionLabel="" />

            {!chargesOnly && addChargeButton}

            {/* Totals (the shared table has no footer row) */}
            <div
              className={cn(
                'grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs',
                chargesOnly ? 'sm:grid-cols-3' : 'sm:grid-cols-5'
              )}
            >
              {!chargesOnly && (
                <>
                  <div>
                    <p className="text-slate-500">Total quantity</p>
                    <p className="mt-0.5 font-semibold text-slate-900">{totalQtyByUnit(materialRows) || '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Labour</p>
                    <p className="mt-0.5 font-semibold text-slate-900">{formatINR(sum(materialRows, 'labourTotal'))}</p>
                  </div>
                </>
              )}
              <div>
                <p className="text-slate-500">{chargesOnly ? 'Amount' : 'Total price'}</p>
                <p className="mt-0.5 font-semibold text-slate-900">{formatINR(sum(allRows, 'totalPrice'))}</p>
              </div>
              <div>
                <p className="text-slate-500">GST</p>
                <p className="mt-0.5 font-semibold text-slate-900">{formatINR(sum(allRows, 'gstAmount'))}</p>
              </div>
              <div className={cn(chargesOnly ? 'col-span-2 text-right sm:col-span-1' : 'sm:text-right')}>
                <p className="text-slate-500">{chargesOnly ? 'Charges total (incl. GST)' : `${selected.name} final amount`}</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">{formatINR(sum(allRows, 'finalAmount'))}</p>
              </div>
            </div>
          </div>
        )}
      </Card>

      {chargesOnly && (
        <ChargeModal
          open={Boolean(chargeModal)}
          charge={chargeModal?.charge || null}
          onSave={saveChargeFromModal}
          onClose={() => setChargeModal(null)}
        />
      )}
    </div>
  );
}
