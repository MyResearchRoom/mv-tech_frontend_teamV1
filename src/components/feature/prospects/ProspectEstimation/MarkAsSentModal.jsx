import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Send, X } from 'lucide-react';

import { getEstimationErrorMessage } from '@/services/prospectEstimationService';
import { formatINR } from '../../../../data/estimationData';

const num = (value) => Number(value) || 0;
const itemName = (item) => item.name || item.masterListItem?.name || item.itemName || 'Item';

/** What still blocks sending: no items, or items without a unit price (the backend refuses both). */
export function sendReadiness(estimation) {
  const items = (estimation?.items || []).filter((item) => !item.lineType || item.lineType === 'ITEM');
  const unpriced = items.filter((item) => num(item.unitPrice) <= 0);
  return { itemCount: items.length, unpriced, ready: items.length > 0 && unpriced.length === 0 };
}

/**
 * Confirmation before an estimation is marked as sent to the client (DRAFT → SENT).
 * Used by the estimation list and by Estimation review.
 *
 *   open
 *   estimation         full estimation (GET /getById) — null while loading
 *   loading, loadError the list loads the estimation when the modal opens
 *   onConfirm()        async; throw to show the error in the modal
 *   onOpenEstimation() optional; shown when prices are missing (list only)
 *   onClose()
 */
export default function MarkAsSentModal({ open, estimation, loading = false, loadError = '', onConfirm, onOpenEstimation, onClose }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) setError('');
  }, [open]);

  if (!open) return null;

  const { itemCount, unpriced, ready } = sendReadiness(estimation);
  const canSend = Boolean(estimation) && !loading && !loadError && ready && !sending;

  const confirm = async () => {
    setSending(true);
    setError('');
    try {
      await onConfirm();
      onClose();
    } catch (sendError) {
      setError(getEstimationErrorMessage(sendError, 'Unable to mark the estimation as sent.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !sending) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="mark-sent-title" className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 id="mark-sent-title" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Send size={15} className="text-brand-600" /> Mark as sent to client
          </h2>
          <button type="button" onClick={onClose} disabled={sending} aria-label="Close" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-sm">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
              <Loader2 size={16} className="animate-spin" /> Checking the estimation…
            </div>
          ) : loadError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{loadError}</p>
          ) : estimation ? (
            <>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs">
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-slate-400">Estimation</div>
                  <div className="font-semibold text-slate-900">{estimation.estimationCode} · v{estimation.version}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-slate-400">Tower</div>
                  <div className="font-semibold text-slate-900">{estimation.tower?.towerName || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-slate-400">Items</div>
                  <div className="font-semibold text-slate-900">{itemCount}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-slate-400">Estimated value</div>
                  <div className="font-semibold text-slate-900">{formatINR(num(estimation.grandTotal))}</div>
                </div>
              </div>

              {itemCount === 0 ? (
                <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  <p>This estimation has no items. Assign items to rooms or floors before marking it as sent.</p>
                </div>
              ) : unpriced.length > 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                  <p className="flex gap-2 font-semibold">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    Unit price missing for {unpriced.length} of {itemCount} item{itemCount === 1 ? '' : 's'}. Add prices in
                    Total quantities before marking it as sent.
                  </p>
                  <ul className="mt-2 max-h-36 list-disc space-y-0.5 overflow-y-auto pl-8 text-amber-900">
                    {unpriced.map((item) => (
                      <li key={item.id || item.masterListId}>
                        {itemName(item)} <span className="text-amber-700">· qty {num(item.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="flex gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                  <p>
                    Are you sure you want to mark this estimation as sent to the client? Its status becomes <b>Sent</b>, and
                    any later edit creates a new version.
                  </p>
                </div>
              )}
            </>
          ) : null}

          {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          {estimation && !ready && onOpenEstimation ? (
            <button
              type="button"
              onClick={onOpenEstimation}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              <ExternalLink size={13} /> Open estimation
            </button>
          ) : (
            <button
              type="button"
              onClick={confirm}
              disabled={!canSend}
              title={estimation && !ready ? 'Add prices to every item first.' : undefined}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              {sending ? 'Sending…' : 'Yes, mark as sent'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
