import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Eye,
  FileText,
  Loader2,
  Plus,
  Send,
  Building2,
} from 'lucide-react';

import { showToast } from '@/store/slices/uiSlice';
import { cn } from '@/utils/helpers';
import ProspectEstimationService, {
  getEstimationErrorMessage,
} from '@/services/prospectEstimationService';
import { Card, MetricCard, StatusPill } from './EstimationShared';
import EstimationDetailsView from './EstimationDetailsView';
import FloorMappingStep from './FloorMappingStep';
import MarkAsSentModal from './MarkAsSentModal';
import {
  buildEstimationFromProspect,
  buildTowerPayload,
  estimationReadiness,
  formatINR,
  isTowerComplete,
  prospectStructureKey,
  towerHasItems,
  towerFromSavedEstimation,
  towerSaveState,
} from '../../../../data/estimationData';

// Backend status (DRAFT, SENT …) → label used by StatusPill.
const STATUS_LABELS = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SUPERSEDED: 'Superseded',
};

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

const ALL = '';
const selectClass =
  'h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none disabled:opacity-50';

// estimations: latest version per tower (metrics, Create estimation); versions: every version ('all' mode).
function EstimationList({
  estimations,
  versions = [],
  mode = 'latest',
  onModeChange,
  loading,
  error,
  onRetry,
  onCreate,
  onView,
  onMarkSent,
  sendingId = null,
  remainingTowers,
  projectTowerCount = 0,
}) {
  const [towerFilter, setTowerFilter] = useState(ALL);
  // The tower filter is offered only when the prospect project has more than one tower.
  const showTowerFilter = projectTowerCount > 1;
  const [versionFilter, setVersionFilter] = useState(ALL);

  // The prospect project has no tower yet: nothing can be estimated.
  const noTowers = !loading && !error && projectTowerCount === 0;
  const allEstimated = !loading && !error && !noTowers && remainingTowers === 0;
  const count = (status) => estimations.filter((row) => row.status === status).length;
  const totalValue = estimations.reduce((sum, row) => sum + (Number(row.grandTotal) || 0), 0);

  // Rows of the selected mode, then the tower and version filters.
  const baseRows = mode === 'all' ? versions : estimations;
  const towerOptions = useMemo(() => {
    const map = new Map();
    baseRows.forEach((row) => map.set(String(row.towerId), row.tower?.towerName || `Tower ${row.towerId}`));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
  }, [baseRows]);
  const towerRows = towerFilter === ALL ? baseRows : baseRows.filter((row) => String(row.towerId) === towerFilter);
  const versionOptions = useMemo(
    () => [...new Set(towerRows.map((row) => Number(row.version)))].sort((a, b) => b - a),
    [towerRows]
  );
  const rows = useMemo(
    () =>
      (versionFilter === ALL ? towerRows : towerRows.filter((row) => String(row.version) === versionFilter))
        .slice()
        .sort(
          (a, b) =>
            String(a.tower?.towerName || '').localeCompare(String(b.tower?.towerName || ''), undefined, { numeric: true }) ||
            Number(b.version) - Number(a.version)
        ),
    [towerRows, versionFilter]
  );

  // A filter value that no longer exists (mode / tower changed) falls back to All.
  useEffect(() => {
    if (towerFilter !== ALL && !towerOptions.some(([id]) => id === towerFilter)) setTowerFilter(ALL);
  }, [towerOptions, towerFilter]);
  useEffect(() => {
    if (versionFilter !== ALL && !versionOptions.includes(Number(versionFilter))) setVersionFilter(ALL);
  }, [versionOptions, versionFilter]);

  const hasFilters = towerFilter !== ALL || versionFilter !== ALL || mode !== 'latest';
  const clearFilters = () => {
    setTowerFilter(ALL);
    setVersionFilter(ALL);
    onModeChange?.('latest');
  };

  return (
    <div className="space-y-4">
      {estimations.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCard label="Towers estimated" value={estimations.length} hint="Latest version each" icon={FileText} />
          <MetricCard label="Drafts" value={count('DRAFT')} hint="Editable" icon={ClipboardCheck} />
          <MetricCard label="Awaiting approval" value={count('SENT')} hint="Sent to the client" icon={ClipboardCheck} />
          <MetricCard label="Total value" value={formatINR(totalValue)} hint="All towers" icon={Calculator} />
        </div>
      )}

      <Card
        title="Estimations"
        subtitle="Each tower is saved to the server with its Save button in Floor mapping"
        bodyClassName={estimations.length || mode === 'all' ? 'p-0' : ''}
        action={
          noTowers ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
              <Building2 size={14} /> No towers added
            </span>
          ) : allEstimated ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 size={14} /> All towers estimated
            </span>
          ) : (
            <button
              type="button"
              onClick={onCreate}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={14} /> Create estimation
            </button>
          )
        }
      >
        {(estimations.length > 0 || mode === 'all') && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-3 py-2.5 sm:px-4">
            {/* Latest (default) / All versions */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="tablist" aria-label="Versions">
              {[
                { id: 'latest', label: 'Latest' },
                { id: 'all', label: 'All versions' },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === option.id}
                  onClick={() => onModeChange?.(option.id)}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs font-semibold transition',
                    mode === option.id ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {showTowerFilter && (
              <select
                value={towerFilter}
                onChange={(event) => {
                  setTowerFilter(event.target.value);
                  setVersionFilter(ALL);
                }}
                aria-label="Tower"
                className={selectClass}
                disabled={loading || !towerOptions.length}
              >
                <option value={ALL}>All towers</option>
                {towerOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={versionFilter}
              onChange={(event) => setVersionFilter(event.target.value)}
              aria-label="Version"
              className={selectClass}
              disabled={loading || !versionOptions.length}
            >
              <option value={ALL}>All versions</option>
              {versionOptions.map((version) => (
                <option key={version} value={String(version)}>
                  v{version}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button type="button" onClick={clearFilters} className="text-xs font-semibold text-brand-600 hover:underline">
                Reset
              </button>
            )}
            <span className="w-full text-[11px] text-slate-500 sm:ml-auto sm:w-auto">
              {loading ? 'Loading…' : `${rows.length} estimation${rows.length === 1 ? '' : 's'}`}
              {mode === 'all' ? ' · every version' : ' · latest version per tower'}
            </span>
          </div>
        )}

        {loading ? (
          <p className="py-8 text-center text-xs text-slate-500">Loading estimations…</p>
        ) : error ? (
          <div className="py-8 text-center text-xs text-red-600">
            {error}
            <button type="button" onClick={onRetry} className="ml-2 font-semibold text-brand-600 hover:underline">
              Try again
            </button>
          </div>
        ) : noTowers && !estimations.length && mode === 'latest' ? (
          <div className="py-8 text-center">
            <span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <Building2 size={18} />
            </span>
            <p className="text-sm font-semibold text-slate-800">No towers in this prospect yet</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              An estimation is made per tower. Add towers with their floors and units in{' '}
              <span className="font-semibold text-slate-700">Project Details</span> (or with Edit), then come back here to
              create the estimation.
            </p>
          </div>
        ) : !estimations.length && mode === 'latest' ? (
          <div className="py-8 text-center">
            <p className="text-sm font-semibold text-slate-800">No estimation yet</p>
            <p className="mt-1 text-xs text-slate-500">Create an estimate and add items to rooms and floors.</p>
          </div>
        ) : !rows.length ? (
          <div className="py-8 text-center">
            <p className="text-sm font-semibold text-slate-800">No estimations match these filters</p>
            <button type="button" onClick={clearFilters} className="mt-1 text-xs font-semibold text-brand-600 hover:underline">
              Reset filters
            </button>
          </div>
        ) : (
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-2.5">Estimation</th>
                  <th className="px-2 py-2.5">Tower</th>
                  <th className="px-2 py-2.5">Version</th>
                  <th className="px-2 py-2.5">Estimated value</th>
                  <th className="px-2 py-2.5">Status</th>
                  <th className="px-2 py-2.5">Created</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className={cn('hover:bg-slate-50', mode === 'all' && row.isLatest === false && 'text-slate-500')}>
                    <td className="px-4 py-3 font-semibold text-brand-600">{row.estimationCode}</td>
                    <td className="px-2 py-3 text-slate-700">{row.tower?.towerName || '—'}</td>
                    <td className="px-2 py-3 text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        v{row.version}
                        {mode === 'all' && row.isLatest !== false && (
                          <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Latest
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-2 py-3 font-medium text-slate-800">{formatINR(Number(row.grandTotal) || 0)}</td>
                    <td className="px-2 py-3">
                      <StatusPill status={STATUS_LABELS[row.status] || row.status} />
                    </td>
                    <td className="px-2 py-3 text-slate-600">{formatDate(row.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                      {/* Latest DRAFT of a tower can be marked as sent to the client (DRAFT → SENT). */}
                      {onMarkSent && row.isLatest !== false && row.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => onMarkSent(row)}
                          disabled={sendingId != null}
                          title="Mark this estimation as sent to the client"
                          className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {sendingId === row.id ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                          Mark as sent
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onView(row.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-brand-600 hover:bg-brand-50"
                      >
                        <Eye size={13} /> View
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Phones: one card per estimation */}
        {!loading && !error && rows.length > 0 && (
          <ul className="divide-y divide-slate-100 md:hidden">
            {rows.map((row) => (
              <li key={row.id} className={cn('space-y-2 px-3 py-3', mode === 'all' && row.isLatest === false && 'bg-slate-50/60')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-brand-600">{row.estimationCode}</p>
                    <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500">
                      <span className="font-medium text-slate-700">{row.tower?.towerName || '—'}</span>
                      <span>· v{row.version}</span>
                      {mode === 'all' && row.isLatest !== false && (
                        <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">Latest</span>
                      )}
                      <span>· {formatDate(row.createdAt)}</span>
                    </p>
                  </div>
                  <StatusPill status={STATUS_LABELS[row.status] || row.status} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">{formatINR(Number(row.grandTotal) || 0)}</p>
                  <div className="flex items-center gap-1.5">
                    {onMarkSent && row.isLatest !== false && row.status === 'DRAFT' && (
                          <button
                            type="button"
                            onClick={() => onMarkSent(row)}
                            disabled={sendingId != null}
                            className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {sendingId === row.id ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                            Mark as sent
                          </button>
                        )}
                    <button
                      type="button"
                      onClick={() => onView(row.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-brand-600 hover:bg-brand-50"
                    >
                      <Eye size={13} /> View
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function InternalEstimationTab({ prospect }) {
  const dispatch = useDispatch();
  const notify = (message, type = 'success') => dispatch(showToast({ type, message }));

  const structureKey = prospectStructureKey(prospect);
  const [estimation, setEstimation] = useState(() => buildEstimationFromProspect(prospect));
  const [view, setView] = useState('list');
  // Tower being saved to the backend right now (FloorMappingStep shows a spinner).
  const [savingTowerId, setSavingTowerId] = useState(null);
  // Latest estimation, read after an await so edits made during the save aren't lost.
  const estimationRef = useRef(estimation);
  estimationRef.current = estimation;

  // Saved estimations of this prospect (GET /prospectEstimation/list).
  const [savedEstimations, setSavedEstimations] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');
  const [listReload, setListReload] = useState(0);
  // Estimation being marked as sent from the list.
  const [sendingId, setSendingId] = useState(null);
  // Mark-as-sent confirmation: { row, estimation, loading, error } or null.
  const [sendModal, setSendModal] = useState(null);
  // List filter: 'latest' (default, latest version per tower) or 'all' (every version).
  // savedEstimations always holds the latest list (Create estimation relies on it);
  // allEstimations is loaded only when "All versions" is picked.
  const [listMode, setListMode] = useState('latest');
  const [allEstimations, setAllEstimations] = useState([]);
  const [allLoading, setAllLoading] = useState(false);
  const [allError, setAllError] = useState('');
  // Estimation opened with the list's View button.
  const [viewingId, setViewingId] = useState(null);
  // Towers that already had an estimation when Create estimation was clicked.
  const [completedTowers, setCompletedTowers] = useState([]);

  // New prospect (or its towers / floors / rooms changed): start again from the list.
  useEffect(() => {
    setEstimation(buildEstimationFromProspect(prospect));
    setView('list');
    // Load only when this prospect's structure changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prospect?.id, structureKey]);

  // Reload the list whenever it is shown.
  useEffect(() => {
    if (view !== 'list' || !prospect?.id) return undefined;
    let active = true;
    setListLoading(true);
    setListError('');

    ProspectEstimationService.listByProspect(prospect.id)
      .then((rows) => {
        if (active) setSavedEstimations(rows);
      })
      .catch((loadError) => {
        if (active) setListError(getEstimationErrorMessage(loadError, 'Unable to load estimations.'));
      })
      .finally(() => {
        if (active) setListLoading(false);
      });

    return () => {
      active = false;
    };
  }, [view, prospect?.id, listReload]);

  // Every version of every tower, when "All versions" is selected.
  useEffect(() => {
    if (view !== 'list' || listMode !== 'all' || !prospect?.id) return undefined;
    let active = true;
    setAllLoading(true);
    setAllError('');

    ProspectEstimationService.listByProspect(prospect.id, { latest: false })
      .then((rows) => {
        if (active) setAllEstimations(rows);
      })
      .catch((loadError) => {
        if (active) setAllError(getEstimationErrorMessage(loadError, 'Unable to load estimation versions.'));
      })
      .finally(() => {
        if (active) setAllLoading(false);
      });

    return () => {
      active = false;
    };
  }, [view, listMode, prospect?.id, listReload]);


  // Backend tower id → its saved estimation (one estimation per tower).
  const estimatedByTower = useMemo(
    () => new Map(savedEstimations.map((row) => [String(row.towerId), row])),
    [savedEstimations]
  );
  const prospectTowers = useMemo(() => buildEstimationFromProspect(prospect).towers, [prospect]);
  const remainingTowers = prospectTowers.filter(
    (tower) => tower.sourceId == null || !estimatedByTower.has(String(tower.sourceId))
  ).length;

  // Only towers without an estimation are opened; estimated ones are listed as completed.
  const createEstimation = () => {
    const fresh = buildEstimationFromProspect(prospect);
    const isEstimated = (tower) => tower.sourceId != null && estimatedByTower.has(String(tower.sourceId));
    setCompletedTowers(
      fresh.towers.filter(isEstimated).map((tower) => {
        const row = estimatedByTower.get(String(tower.sourceId));
        return {
          id: tower.id,
          name: tower.name,
          code: row.estimationCode,
          estimationId: row.id,
          version: row.version,
          status: row.status,
        };
      })
    );
    setEstimation({ ...fresh, towers: fresh.towers.filter((tower) => !isEstimated(tower)) });
    setView('workspace');
  };

  // List button: latest DRAFT → SENT (sent to the client). The list rows have no item prices,
  // so the estimation is loaded when the confirmation opens; the modal lists items without a price.
  const markAsSent = (row) => {
    setSendingId(row.id);
    setSendModal({ row, estimation: null, loading: true, error: '' });
    ProspectEstimationService.getById(row.id)
      .then((data) => {
        setSendingId(null);
        setSendModal((modal) =>
          modal?.row.id === row.id ? { ...modal, estimation: data?.estimation || data, loading: false } : modal
        );
      })
      .catch((loadError) => {
        setSendingId(null);
        setSendModal((modal) =>
          modal?.row.id === row.id
            ? { ...modal, loading: false, error: getEstimationErrorMessage(loadError, 'Unable to load the estimation.') }
            : modal
        );
      });
  };
  const closeSendModal = () => {
    setSendModal(null);
    setSendingId(null);
  };
  const confirmSend = async () => {
    const { row } = sendModal;
    await ProspectEstimationService.send(row.id);
    const name = row.tower?.towerName ? `${row.estimationCode} (${row.tower.towerName})` : row.estimationCode;
    notify(`${name} marked as sent to the client.`);
    setListReload((count) => count + 1);
  };

  if (view === 'details' && viewingId) {
    return (
      <EstimationDetailsView
        estimationId={viewingId}
        onBack={() => {
          setViewingId(null);
          setView('list');
        }}
      />
    );
  }

  if (view !== 'workspace') {
    return (
      <>
      <EstimationList
        estimations={savedEstimations}
        versions={allEstimations}
        mode={listMode}
        onModeChange={setListMode}
        loading={listLoading || (listMode === 'all' && allLoading)}
        error={listError || (listMode === 'all' ? allError : '')}
        onRetry={() => setListReload((count) => count + 1)}
        onCreate={createEstimation}
        remainingTowers={remainingTowers}
        projectTowerCount={prospectTowers.length}
        onMarkSent={markAsSent}
        sendingId={sendingId}
        onView={(id) => {
          setViewingId(id);
          setView('details');
        }}
      />
      <MarkAsSentModal
        open={Boolean(sendModal)}
        estimation={sendModal?.estimation}
        loading={sendModal?.loading}
        loadError={sendModal?.error}
        onConfirm={confirmSend}
        onOpenEstimation={() => {
          const id = sendModal.row.id;
          closeSendModal();
          setViewingId(id);
          setView('details');
        }}
        onClose={closeSendModal}
      />
      </>
    );
  }

  const readiness = estimationReadiness(estimation);
  const pendingTowers = estimation.towers.filter((tower) => !isTowerComplete(tower)).length;
  const unsavedTowers = estimation.towers.filter((tower) => {
    const state = towerSaveState(estimation, tower);
    return state === 'changed' || (state === 'unsaved' && towerHasItems(tower));
  });


  const saveTower = async (tower) => {
    const payload = buildTowerPayload(estimation, tower);
    if (!payload.prospectProjectId || !payload.towerId) {
      notify(`${tower.name} isn't saved in the prospect yet, so it can't be estimated. Save the prospect first.`, 'error');
      return;
    }
    if (!payload.rooms.length && !payload.floors.length) {
      notify(`Add items to the rooms or floors of ${tower.name} first.`, 'error');
      return;
    }

    setSavingTowerId(tower.id);
    try {
      let estimationId = estimation.estimationIds?.[tower.id];
      let saved = null; // { estimation, ... } returned by the backend
      let newVersion = false;

      if (!estimationId) {
        try {
          saved = await ProspectEstimationService.create(payload);
        } catch (createError) {
          // 409: this tower already has an estimation (e.g. saved from another browser) → update it.
          if (createError?.response?.status !== 409) throw createError;
          const latest = await ProspectEstimationService.getLatestByTower(payload.towerId);
          estimationId = latest?.estimation?.id;
          if (!estimationId) throw createError;
        }
      }

      if (!saved) {
        let result;
        if (payload.rooms.length) {
          result = await ProspectEstimationService.saveRoomItems(estimationId, payload.rooms);
          newVersion = newVersion || Boolean(result.newVersionCreated);
          estimationId = result.data?.estimation?.id ?? estimationId;
        }
        if (payload.floors.length) {
          result = await ProspectEstimationService.saveFloorItems(estimationId, payload.floors);
          newVersion = newVersion || Boolean(result.newVersionCreated);
        }
        saved = result.data;
      }

      const savedEstimation = saved?.estimation || {};
      const current = estimationRef.current;
      const next = {
        ...current,
        // What was sent, so later edits show the tower as "changed".
        savedTowers: { ...current.savedTowers, [tower.id]: JSON.stringify(payload) },
        estimationIds: { ...(current.estimationIds || {}), [tower.id]: savedEstimation.id ?? estimationId },
        estimationCodes: {
          ...(current.estimationCodes || {}),
          [tower.id]: savedEstimation.estimationCode ?? current.estimationCodes?.[tower.id],
        },
      };
      setEstimation(next);

      const code = savedEstimation.estimationCode ? ` (${savedEstimation.estimationCode})` : '';
      notify(
        newVersion
          ? `${tower.name} saved as a new version${code}, because the previous one was already sent or rejected.`
          : `${tower.name} estimation saved${code}.`
      );
    } catch (saveError) {
      console.error('Save tower estimation error:', saveError);
      notify(getEstimationErrorMessage(saveError, `Unable to save ${tower.name}.`), 'error');
    } finally {
      setSavingTowerId(null);
    }
  };

  // Copy from an already estimated tower: load its latest saved version (GET /getById) and
  // rebuild it on the prospect's tower layout. Nothing is saved; the copy only fills the screen.
  const loadCopySource = async (source) => {
    let saved;
    try {
      const data = await ProspectEstimationService.getById(source.estimationId);
      saved = data?.estimation || data;
    } catch (loadError) {
      throw new Error(getEstimationErrorMessage(loadError, `Unable to load ${source.name}.`));
    }
    const structure = buildEstimationFromProspect(prospect).towers.find(
      (tower) => tower.sourceId != null && String(tower.sourceId) === String(saved?.towerId)
    );
    if (!structure) throw new Error(`${source.name} is not part of this prospect's towers any more.`);
    const sourceTower = towerFromSavedEstimation(structure, saved);
    if (!towerHasItems(sourceTower)) throw new Error(`${source.name} has no saved items to copy.`);
    return sourceTower;
  };

  // Towers are saved one by one in Floor mapping; leaving warns about unsaved towers.
  const leaveWorkspace = () => {
    if (
      unsavedTowers.length &&
      !window.confirm(
        `${unsavedTowers.map((tower) => tower.name).join(', ')} ha${unsavedTowers.length === 1 ? 's' : 've'} unsaved items. Leave without saving?`
      )
    ) {
      return;
    }
    setView('list');
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <button
          type="button"
          onClick={leaveWorkspace}
          aria-label="Back to estimations"
          className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50"
        >
          <ArrowLeft size={16} />
        </button>
        <h2 className="text-base font-semibold text-slate-900">Create estimation</h2>

        {completedTowers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
            <span>Already estimated:</span>
            {completedTowers.map((tower) => (
              <span
                key={tower.id}
                title={tower.code ? `Estimation ${tower.code}` : undefined}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700"
              >
                <CheckCircle2 size={11} /> {tower.name} · Completed
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="min-w-0">
        {!estimation.towers.length ? (
          <Card>
            <p className="py-6 text-center text-xs text-slate-500">Every tower of this prospect already has an estimation.</p>
          </Card>
        ) : (
          <FloorMappingStep
            estimation={estimation}
            onChange={setEstimation}
            onSaveTower={saveTower}
            savingTowerId={savingTowerId}
            copySources={completedTowers}
            onLoadCopySource={loadCopySource}
          />
        )}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        {estimation.towers.length > 0 ? (
          <div className="min-w-0 text-xs">
            {!pendingTowers ? (
              <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                <CheckCircle2 size={14} /> All towers mapped · save each tower to create its estimation
              </p>
            ) : (
              <p className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                <AlertCircle size={14} />
                {pendingTowers} tower(s) still need items
              </p>
            )}
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
              {readiness.towers.map(({ tower, done, total }) => {
                const state = towerSaveState(estimation, tower);
                return (
                  <span key={tower.id} className="inline-flex items-center gap-1">
                    {done === total ? (
                      <CheckCircle2 size={12} className="text-emerald-600" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    )}
                    {tower.name} · {done}/{total} spaces
                    {state === 'saved' && <span className="text-emerald-700">· saved</span>}
                    {state === 'changed' && <span className="text-amber-700">· changed, save again</span>}
                  </span>
                );
              })}
            </div>
          </div>
        ) : (
          <span />
        )}
        <div className="flex w-full gap-2 sm:w-auto [&>button]:flex-1 [&>button]:justify-center sm:[&>button]:flex-none">
          <button
            type="button"
            onClick={leaveWorkspace}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ChevronLeft size={15} /> Back to estimations
          </button>
          <button
            type="button"
            onClick={leaveWorkspace}
            disabled={Boolean(savingTowerId)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 size={15} /> Done
          </button>
        </div>
      </div>
    </div>
  );
}