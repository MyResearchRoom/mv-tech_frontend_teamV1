import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, GitBranch, Send, Trash2, X, XCircle, Ban } from 'lucide-react';

import { cn } from '@/utils/helpers';

// One confirmation modal for every quotation status action.
// kind: 'send' | 'accept' | 'reject' | 'cancel' | 'delete' | 'revise'
const CONFIG = {
  send: {
    title: 'Mark quotation as sent',
    icon: Send,
    tone: 'brand',
    confirm: 'Yes, mark as sent',
    message: (code) =>
      `Are you sure ${code} has been sent to the client? After this it can no longer be edited; you can accept, reject, cancel or revise it.`,
  },
  accept: {
    title: 'Accept quotation',
    icon: CheckCircle2,
    tone: 'emerald',
    confirm: 'Accept quotation',
    message: (code) =>
      `Mark ${code} as accepted by the client? It becomes the final version for this tower and is locked: it can't be edited or revised, and no other quotation can be made for this tower.`,
    field: 'remarks',
  },
  reject: {
    title: 'Reject quotation',
    icon: XCircle,
    tone: 'rose',
    confirm: 'Reject quotation',
    message: (code) => `Mark ${code} as rejected by the client. You can create a revision later.`,
    field: 'reason',
  },
  cancel: {
    title: 'Cancel quotation',
    icon: Ban,
    tone: 'rose',
    confirm: 'Cancel quotation',
    message: (code) => `Cancel ${code}? A new quotation or a revision can then be made for this tower.`,
    field: 'remarks',
  },
  delete: {
    title: 'Delete draft quotation',
    icon: Trash2,
    tone: 'rose',
    confirm: 'Delete',
    message: (code, quotation) =>
      `Delete ${code}? This cannot be undone.${
        Number(quotation?.revision) > 1 ? ' The revision it replaced becomes the current one again.' : ''
      }`,
  },
  revise: {
    title: 'Create revision',
    icon: GitBranch,
    tone: 'brand',
    confirm: 'Create revision',
    message: (code) =>
      `A new draft revision is created from ${code} with the same payment terms, scope and terms. You can edit it before sending.`,
    field: 'revise',
  },
};

const TONES = {
  brand: { icon: 'bg-brand-50 text-brand-600', button: 'bg-brand-600 hover:bg-brand-700' },
  emerald: { icon: 'bg-emerald-50 text-emerald-600', button: 'bg-emerald-600 hover:bg-emerald-700' },
  rose: { icon: 'bg-rose-50 text-rose-600', button: 'bg-rose-600 hover:bg-rose-700' },
};

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15';

const toISODate = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const formatINR = (value) => '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export default function QuotationActionModal({
  open,
  kind,
  quotation,
  // revise only: approved BOQs of the quotation's tower [{ id, label, amount }]
  boqOptions = [],
  boqLoading = false,
  busy = false,
  error = '',
  onConfirm,
  onClose,
}) {
  const [text, setText] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [revise, setRevise] = useState({ estimationId: '', quotationDate: '', validUntil: '' });

  useEffect(() => {
    if (!open) return undefined;
    setText('');
    setFieldError('');
    setRevise({ estimationId: '', quotationDate: toISODate(new Date()), validUntil: '' });
    const onKey = (event) => event.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // busy is read at key time only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind, onClose]);

  // Revise: default to the quotation's BOQ if it is still approved, else the newest approved one.
  useEffect(() => {
    if (!open || kind !== 'revise' || revise.estimationId || !boqOptions.length) return;
    const current = boqOptions.find((option) => option.id === quotation?.estimation?.id);
    setRevise((value) => ({ ...value, estimationId: String((current || boqOptions[0]).id) }));
  }, [open, kind, boqOptions, quotation, revise.estimationId]);

  if (!open || !CONFIG[kind]) return null;

  const config = CONFIG[kind];
  const tone = TONES[config.tone];
  const Icon = config.icon;
  const code = quotation?.quotationCode || 'this quotation';

  const submit = () => {
    if (busy) return;
    if (config.field === 'reason') {
      const reason = text.trim();
      if (!reason) return setFieldError('Enter the reason the client gave');
      if (reason.length > 500) return setFieldError('Keep the reason to 500 characters or fewer');
      return onConfirm({ reason });
    }
    if (config.field === 'remarks') return onConfirm({ remarks: text.trim() || undefined });
    if (config.field === 'revise') {
      if (!revise.estimationId) return setFieldError('Select the reference BOQ');
      if (!revise.quotationDate) return setFieldError('Select the quotation date');
      if (revise.validUntil && revise.validUntil < revise.quotationDate) {
        return setFieldError('Valid until must be on or after the quotation date');
      }
      return onConfirm({
        estimationId: Number(revise.estimationId),
        quotationDate: revise.quotationDate,
        ...(revise.validUntil ? { validUntil: revise.validUntil } : {}),
      });
    }
    return onConfirm({});
  };

  const savedBoqApproved = boqOptions.some((option) => option.id === quotation?.estimation?.id);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="quotation-action-title" className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="flex items-start gap-3 border-b border-slate-200 px-5 py-4">
          <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full', tone.icon)}>
            <Icon size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 id="quotation-action-title" className="text-base font-semibold text-slate-900">
              {config.title}
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">{config.message(code, quotation)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          {(config.field === 'reason' || config.field === 'remarks') && (
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                {config.field === 'reason' ? 'Reason for rejection' : 'Remarks'}
                {config.field === 'reason' ? <span className="text-rose-500"> *</span> : <span className="font-normal text-slate-400"> (optional)</span>}
              </span>
              <textarea
                autoFocus
                rows={3}
                value={text}
                maxLength={config.field === 'reason' ? 500 : 5000}
                onChange={(event) => {
                  setText(event.target.value);
                  setFieldError('');
                }}
                placeholder={config.field === 'reason' ? 'e.g. Price is higher than the budget' : 'Any note to keep with this change'}
                className={cn(fieldClass, 'resize-y', fieldError && 'border-rose-400')}
              />
              {config.field === 'reason' && <span className="mt-1 block text-right text-[10px] text-slate-400">{text.length}/500</span>}
            </label>
          )}

          {config.field === 'revise' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Reference BOQ <span className="text-rose-500">*</span>
                </span>
                <select
                  value={revise.estimationId}
                  disabled={boqLoading}
                  onChange={(event) => {
                    setRevise((value) => ({ ...value, estimationId: event.target.value }));
                    setFieldError('');
                  }}
                  className={cn(fieldClass, 'disabled:bg-slate-50')}
                >
                  <option value="">{boqLoading ? 'Loading approved BOQs…' : 'Select BOQ'}</option>
                  {boqOptions.map((option) => (
                    <option key={option.id} value={String(option.id)}>
                      {option.label} · {formatINR(option.amount)}
                    </option>
                  ))}
                </select>
                {!boqLoading && !savedBoqApproved && quotation?.estimation?.estimationCode && (
                  <span className="mt-1 block text-[11px] text-amber-700">
                    {quotation.estimation.estimationCode} / V{String(quotation.estimation.version ?? 1).padStart(2, '0')} is no longer approved.
                  </span>
                )}
                {!boqLoading && !boqOptions.length && (
                  <span className="mt-1 block text-[11px] text-rose-600">This tower has no approved BOQ. Approve an estimation first.</span>
                )}
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Quotation date <span className="text-rose-500">*</span>
                </span>
                <input
                  type="date"
                  value={revise.quotationDate}
                  onChange={(event) => setRevise((value) => ({ ...value, quotationDate: event.target.value }))}
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold text-slate-600">Valid until</span>
                <input
                  type="date"
                  value={revise.validUntil}
                  min={revise.quotationDate}
                  onChange={(event) => setRevise((value) => ({ ...value, validUntil: event.target.value }))}
                  className={fieldClass}
                />
                <span className="mt-1 block text-[10px] text-slate-400">Empty: same validity length as before</span>
              </label>
            </div>
          )}

          {(fieldError || error) && (
            <p className="flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
              <AlertCircle size={13} className="mt-px shrink-0" />
              {fieldError || error}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy || (config.field === 'revise' && (boqLoading || !boqOptions.length))}
            className={cn(
              'rounded-lg px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60',
              tone.button
            )}
          >
            {busy ? 'Please wait…' : config.confirm}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
