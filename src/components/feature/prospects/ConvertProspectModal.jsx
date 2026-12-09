import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { BadgeCheck, Building2, CheckCircle2, Loader2, TriangleAlert, X } from 'lucide-react';
import ClientService from '@/services/clientService';
import { showToast } from '@/store/slices/uiSlice';

const formatMoney = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Shows what converting creates (a client per legal entity, a project per tower with an
// accepted quotation, the towers that are skipped) and converts on confirm.
// Can be opened again on a partly converted prospect: towers that are already projects are
// listed as converted, and new projects go under the legal entity's existing client.
export default function ConvertProspectModal({ open, prospectId, onClose, onConverted }) {
  const dispatch = useDispatch();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [converting, setConverting] = useState(false);

  useEffect(() => {
    if (!open || !prospectId) return undefined;
    let isCurrent = true;
    setPreview(null);
    setError('');
    setLoading(true);

    ClientService.getConversionPreview(prospectId)
      .then((data) => {
        if (isCurrent) setPreview(data);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            requestError.response?.data?.message ||
              requestError.message ||
              'Unable to load the conversion preview.'
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [open, prospectId]);

  if (!open) return null;

  const handleConvert = async () => {
    setConverting(true);
    try {
      const result = await ClientService.convertProspect(prospectId);
      dispatch(showToast({ type: 'success', message: result.message || 'Prospect converted.' }));
      onConverted?.(result.data);
    } catch (requestError) {
      dispatch(
        showToast({
          type: 'error',
          message:
            requestError.response?.data?.message ||
            requestError.message ||
            'Unable to convert the prospect.',
        })
      );
    } finally {
      setConverting(false);
    }
  };

  const clients = preview?.clients || [];
  const skipped = preview?.skippedTowers || [];
  const converted = preview?.convertedTowers || [];
  const projectCount = clients.reduce((sum, client) => sum + client.projects.length, 0);
  const newClientCount = clients.filter((client) => !client.existingClientId).length;
  const isFollowUp = converted.length > 0;
  const canConvert = Boolean(preview?.canConvert);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">
              {isFollowUp ? 'Convert Remaining Towers' : 'Convert to Client'}
            </h2>
            <p className="text-xs text-slate-500">
              Each legal entity becomes a client; each tower with an accepted quotation becomes
              one of its projects.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={converting}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed"
          >
            <X size={19} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {loading && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          {preview && !canConvert && (
            preview.isConverted || (isFollowUp && skipped.length === 0) ? (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                This prospect is fully converted: every tower is a project.
              </p>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {isFollowUp
                  ? 'None of the remaining towers has an accepted quotation yet. Accept a tower’s quotation, then convert it here.'
                  : 'No tower has an accepted quotation yet. Accept at least one tower’s quotation before converting.'}
              </p>
            )
          )}

          {canConvert && (
            <p className="text-sm text-slate-600">
              This creates <strong>{plural(projectCount, 'project')}</strong>
              {newClientCount > 0 && (
                <>
                  {' '}and <strong>{plural(newClientCount, 'client')}</strong>
                </>
              )}
              {clients.length > newClientCount && ' under the existing client'}
              , starting {formatDate(preview.startDate)}.{' '}
              {skipped.length
                ? 'The remaining towers stay editable and can be converted later.'
                : 'Every tower will then be a project and the prospect becomes read-only.'}
            </p>
          )}

          {clients.map((client) => (
            <section
              key={client.prospectProjectId}
              className="overflow-hidden rounded-lg border border-slate-200"
            >
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                <Building2 size={16} className="text-blue-600" />
                <p className="text-sm font-semibold text-slate-800">{client.name}</p>
                {client.existingClientId ? (
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                    Existing client {client.existingClientCode}
                  </span>
                ) : (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    New client
                  </span>
                )}
                <span className="text-[11px] text-slate-500">
                  {[client.clientType, client.contactPerson, client.mobile, client.gstin]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-semibold">New Project</th>
                      <th className="px-4 py-2 font-semibold">Quotation</th>
                      <th className="px-4 py-2 text-right font-semibold">Contract Value</th>
                      <th className="px-4 py-2 font-semibold">Due Date</th>
                      <th className="px-4 py-2 font-semibold">Floors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {client.projects.map((project) => (
                      <tr key={project.quotationId ?? project.towerId}>
                        <td className="px-4 py-2 font-medium text-slate-800">{project.name}</td>
                        <td className="px-4 py-2 text-slate-600">{project.quotationCode}</td>
                        <td className="px-4 py-2 text-right text-slate-800">
                          {formatMoney(project.contractValue)}
                        </td>
                        <td className="px-4 py-2 text-slate-600">
                          {formatDate(project.dueDate)}
                          {project.deliveryPeriod && (
                            <span className="block text-[10px] text-slate-400">
                              {project.deliveryPeriod} delivery
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-slate-600">
                          {project.floors ?? '—'}
                          {project.floorLabels && (
                            <span className="block text-[10px] text-slate-400">{project.floorLabels}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}

          {converted.length > 0 && (
            <section className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
              <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <CheckCircle2 size={14} /> Already converted ({converted.length})
              </p>
              <ul className="space-y-0.5 text-xs text-emerald-800">
                {converted.map((tower) => (
                  <li key={tower.projectId ?? tower.towerId}>
                    {tower.legalEntity} - {tower.towerName}
                    {tower.floors ? ` (Floors ${tower.floors})` : ''}: project {tower.projectCode}
                    {tower.clientCode ? ` (client ${tower.clientCode})` : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {skipped.length > 0 && (
            <section className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-amber-800">
                <TriangleAlert size={14} /> Not converted now ({skipped.length})
              </p>
              <ul className="space-y-0.5 text-xs text-amber-800">
                {skipped.map((tower) => (
                  <li key={tower.towerId}>
                    {tower.legalEntity} - {tower.towerName}: {tower.reason}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-[11px] text-amber-700">
                Towers without a project stay editable. Once a quotation for these floors is accepted, use
                &ldquo;Convert remaining towers&rdquo; to make it a project.
              </p>
            </section>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={converting}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            {canConvert ? 'Cancel' : 'Close'}
          </button>
          <button
            type="button"
            onClick={handleConvert}
            disabled={converting || loading || !canConvert}
            className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {converting ? <Loader2 size={16} className="animate-spin" /> : <BadgeCheck size={16} />}
            {converting
              ? 'Converting…'
              : isFollowUp
                ? `Convert ${plural(projectCount, 'tower')}`
                : 'Convert'}
          </button>
        </div>
      </div>
    </div>
  );
}
