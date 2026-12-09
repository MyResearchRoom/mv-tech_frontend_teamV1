import { useEffect, useState } from 'react';
import { Loader2, Plus, Save, X } from 'lucide-react';

import { cn } from '@/utils/helpers';
import { inputClass } from './EstimationShared';
import { formatINR } from '../../../../data/estimationData';

const num = (value) => Number(value) || 0;
const round2 = (value) => Math.round((num(value) + Number.EPSILON) * 100) / 100;

/**
 * Add / edit one additional charge (transport, testing …).
 * Used by Total quantities and by the Additional charges tab, so both behave the same.
 *
 *   open
 *   charge    null → add; { name, amount, gstRate } → edit
 *   onSave({ name, amount, gstRate })  async; throw to show the error in the modal
 *   onClose()
 *
 * GST % defaults to 0; the user can enter any rate from 0 to 100.
 */
export default function ChargeModal({ open, charge = null, onSave, onClose }) {
  const isEdit = Boolean(charge);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [gstRate, setGstRate] = useState('0');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(charge?.name || '');
    setAmount(charge && num(charge.amount) ? String(num(charge.amount)) : '');
    setGstRate(String(num(charge?.gstRate)));
    setError('');
  }, [open, charge]);

  if (!open) return null;

  const gstAmount = round2((num(amount) * num(gstRate)) / 100);
  const total = round2(num(amount) + gstAmount);

  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim()) return setError('Enter a name for the charge.');
    if (!(num(amount) > 0)) return setError('Enter an amount greater than 0.');
    const rate = gstRate === '' ? 0 : Number(gstRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return setError('GST % must be between 0 and 100.');

    setSaving(true);
    try {
      await onSave({ name: name.trim(), amount: num(amount), gstRate: round2(rate) });
      onClose();
    } catch (saveError) {
      setError(saveError?.message || 'Unable to save the charge.');
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  const field = (setter) => (event) => {
    setter(event.target.value);
    setError('');
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="charge-modal-title"
        className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 id="charge-modal-title" className="text-sm font-semibold text-slate-900">
            {isEdit ? 'Edit additional charge' : 'Add additional charge'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <label className="block text-xs font-medium text-slate-600">
            Charge name
            <input
              autoFocus
              value={name}
              onChange={field(setName)}
              placeholder="e.g. Transport"
              className={cn(inputClass, 'mt-1 w-full py-1.5 text-sm')}
            />
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
            <label className="block text-xs font-medium text-slate-600">
              Amount (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={field(setAmount)}
                placeholder="0.00"
                className={cn(inputClass, 'mt-1 w-full py-1.5 text-sm')}
              />
            </label>
            <label className="block text-xs font-medium text-slate-600">
              GST %
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={gstRate}
                onChange={field(setGstRate)}
                onBlur={() => gstRate === '' && setGstRate('0')}
                placeholder="0"
                className={cn(inputClass, 'mt-1 w-full py-1.5 text-sm')}
              />
            </label>
          </div>

          <div className="space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <div className="flex justify-between">
              <span>Amount</span>
              <span>{formatINR(num(amount))}</span>
            </div>
            <div className="flex justify-between">
              <span>GST ({num(gstRate)}%)</span>
              <span>{formatINR(gstAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1 text-xs font-semibold text-slate-900">
              <span>Total</span>
              <span>{formatINR(total)}</span>
            </div>
          </div>

          {error && <p className="text-[11px] text-red-600">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : isEdit ? <Save size={13} /> : <Plus size={13} />}
            {isEdit ? 'Save charge' : 'Add charge'}
          </button>
        </div>
      </form>
    </div>
  );
}
