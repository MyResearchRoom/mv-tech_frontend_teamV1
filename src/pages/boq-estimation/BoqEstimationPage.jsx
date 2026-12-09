import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calculator,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  Loader2,
  Lock,
  Printer,
  Search,
} from 'lucide-react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';

import useActiveCompany from '@/hooks/useActiveCompany';
import { useClientPagination } from '@/hooks/useClientPagination';
import PaginationFooter from '@/components/common/PaginationFooter';
import ProspectService from '@/services/prospectService';
import ProspectEstimationService, {
  getEstimationErrorMessage,
} from '@/services/prospectEstimationService';
import { showToast } from '@/store/slices/uiSlice';
import InternalEstimationTab from '@/components/feature/prospects/ProspectEstimation/InternalEstimationTab';
import EstimationDetailsView from '@/components/feature/prospects/ProspectEstimation/EstimationDetailsView';
import { StatusPill } from '@/components/feature/prospects/ProspectEstimation/EstimationShared';
import { getStatusStyle } from '@/components/feature/prospects/ProspectList';
import { ROUTES } from '@/constants/routePaths';
import { cn, formatDateIN, formatINR, formatQty, getApiErrorMessage } from '@/utils/helpers';

const ESTIMATION_STATUS_LABELS = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SUPERSEDED: 'Superseded',
};

const WIZARD_STEPS = [
  { num: 1, title: 'Select project', subtitle: 'Choose from the active register' },
  { num: 2, title: 'Estimations & towers', subtitle: 'View or create tower estimations' },
  { num: 3, title: 'Consolidated BOQ', subtitle: 'Item quantities & pricing' },
  { num: 4, title: 'Review & approve', subtitle: 'Pricing, GST & client share' },
];

function ConsolidatedBoqPanel({ prospect }) {
  const projectId = prospect?.project?.id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [viewMode, setViewMode] = useState('internal'); // 'internal' | 'client'
  const [towerFilter, setTowerFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [brandFilter, setBrandFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  useEffect(() => {
    if (!projectId) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    setError('');

    ProspectEstimationService.getProjectItems(projectId)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(getEstimationErrorMessage(err, 'Unable to load BOQ items.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [projectId]);

  const towersList = useMemo(() => data?.towers || [], [data]);

  const consolidated = useMemo(() => {
    const selectedTowers =
      towerFilter === 'all'
        ? towersList
        : towersList.filter((t) => String(t.tower?.id) === String(towerFilter));

    const itemMap = new Map();
    const charges = [];

    selectedTowers.forEach((entry) => {
      const towerName = entry.tower?.towerName || 'Tower';
      (entry.items || []).forEach((line) => {
        const key = line.masterListId || `name:${line.name}`;
        const existing = itemMap.get(key) || {
          key,
          masterListId: line.masterListId,
          name: line.masterListItem?.productName || line.name || 'Item',
          itemCode: line.masterListItem?.itemCode || line.itemCode || '',
          brand: line.masterListItem?.brand || line.brand || '',
          modelNumber: line.masterListItem?.modelNumber || line.modelNumber || '',
          category: line.masterListItem?.productCategory || 'Uncategorized',
          hsnCode: line.masterListItem?.hsnCode || line.hsnCode || '',
          unit: line.masterListItem?.unit || line.unit || '',
          quantity: 0,
          taxableAmount: 0,
          gstAmount: 0,
          labourAmount: 0,
          totalPrice: 0,
          gstRate: Number(line.gstRate) || 0,
          towerBreakdown: [],
        };

        const qty = Number(line.quantity) || 0;
        const taxable = Number(line.taxableAmount) || 0;
        const gst = Number(line.gstAmount) || 0;
        const labour = Number(line.labourInstallationAmount) || 0;
        const total = Number(line.totalPrice) || 0;

        existing.quantity += qty;
        existing.taxableAmount += taxable;
        existing.gstAmount += gst;
        existing.labourAmount += labour;
        existing.totalPrice += total;
        existing.towerBreakdown.push({
          towerName,
          qty,
          rate: Number(line.unitPrice) || 0,
          total,
        });
        itemMap.set(key, existing);
      });

      (entry.otherCharges || []).forEach((ch) => {
        charges.push({ ...ch, towerName });
      });
    });

    const allRows = [...itemMap.values()].sort((a, b) => a.name.localeCompare(b.name));
    const brands = [...new Set(allRows.map((r) => r.brand).filter(Boolean))].sort();
    const categories = [...new Set(allRows.map((r) => r.category).filter(Boolean))].sort();

    const q = searchTerm.trim().toLowerCase();
    const filteredRows = allRows.filter((r) => {
      if (brandFilter !== 'all' && r.brand !== brandFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.itemCode.toLowerCase().includes(q) ||
        r.brand.toLowerCase().includes(q) ||
        r.modelNumber.toLowerCase().includes(q) ||
        r.hsnCode.toLowerCase().includes(q)
      );
    });

    const materialsTotal = filteredRows.reduce((s, r) => s + r.taxableAmount, 0);
    const itemsGst = filteredRows.reduce((s, r) => s + r.gstAmount, 0);
    const labourTotal = filteredRows.reduce((s, r) => s + r.labourAmount, 0);
    const chargesTotal = charges.reduce((s, c) => s + (Number(c.totalPrice) || 0), 0);
    const chargesGst = charges.reduce((s, c) => s + (Number(c.gstAmount) || 0), 0);
    const gstTotal = itemsGst + chargesGst;
    const grandTotal = filteredRows.reduce((s, r) => s + r.totalPrice, 0) + chargesTotal;

    return {
      allRows,
      filteredRows,
      charges,
      brands,
      categories,
      materialsTotal,
      gstTotal,
      labourTotal,
      chargesTotal,
      grandTotal,
      estimatedTowersCount: selectedTowers.filter((t) => t.estimation).length,
      totalTowersCount: towersList.length,
    };
  }, [towersList, towerFilter, searchTerm, brandFilter, categoryFilter]);

  const handleExportCsv = () => {
    const isInternal = viewMode === 'internal';
    const headers = isInternal
      ? ['#', 'Material', 'Brand / Model', 'Towers', 'Qty', 'Unit', 'Rate', 'Amount', 'GST', 'Labour & Inst.', 'Final']
      : ['#', 'Material', 'Brand / Model', 'Towers', 'Qty', 'Unit'];
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = consolidated.filteredRows.map((r, i) => {
      const avgRate = r.quantity > 0 ? r.taxableAmount / r.quantity : 0;
      const base = [
        i + 1,
        r.name,
        [r.brand, r.modelNumber].filter(Boolean).join(' / '),
        r.towerBreakdown.map((tb) => `${tb.towerName}: ${formatQty(tb.qty)}`).join('; '),
        Math.round(r.quantity),
        r.unit,
      ];
      if (!isInternal) return base.map(escape).join(',');
      return [
        ...base,
        avgRate.toFixed(2),
        r.taxableAmount.toFixed(2),
        r.gstAmount.toFixed(2),
        r.labourAmount.toFixed(2),
        r.totalPrice.toFixed(2),
      ]
        .map(escape)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `boq-${prospect.prospectId || prospect.id}-${viewMode}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!projectId) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center text-xs text-slate-500">
        No project details found for this prospect yet.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
        <Loader2 size={16} className="animate-spin" /> Loading consolidated BOQ...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
        {error}
      </div>
    );
  }

  const isInternal = viewMode === 'internal';

  return (
    <div className="space-y-4">
      {/* View toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setViewMode('internal')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              isInternal ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Lock size={13} /> Internal View <span className="opacity-80">With pricing</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('client')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              !isInternal ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Eye size={13} /> Client View <span className="opacity-80">Unpriced</span>
          </button>
        </div>
      </div>

      {/* 4 KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Scope</p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            {towerFilter === 'all'
              ? 'All Towers'
              : towersList.find((t) => String(t.tower?.id) === String(towerFilter))?.tower?.towerName || 'Tower'}
          </p>
          <p className="text-[11px] text-slate-400">
            {consolidated.estimatedTowersCount} of {consolidated.totalTowersCount} tower(s) estimated
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Material lines</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
            {consolidated.filteredRows.length}
          </p>
          <p className="text-[11px] text-slate-400">
            + {consolidated.charges.length} additional charge(s)
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Categories</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
            {consolidated.categories.length}
          </p>
          <p className="text-[11px] text-slate-400">In current view</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">
            {isInternal ? 'BOQ value (incl. GST & labour)' : 'Total quantity'}
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
            {isInternal
              ? formatINR(consolidated.grandTotal)
              : formatQty(consolidated.filteredRows.reduce((s, r) => s + r.quantity, 0))}
          </p>
          <p className="text-[11px] text-slate-400">
            {isInternal ? 'Latest version per tower' : 'Units across selected scope'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <select
          value={towerFilter}
          onChange={(e) => setTowerFilter(e.target.value)}
          aria-label="Filter BOQ by tower"
          className="rounded-lg border border-brand-200 bg-blue-50/40 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-brand-500"
        >
          <option value="all">All Towers (Consolidated)</option>
          {towersList.map((t) => (
            <option key={t.tower?.id} value={t.tower?.id}>
              {t.tower?.towerName}
            </option>
          ))}
        </select>

        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search material, model or HSN"
            className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-brand-500"
          />
        </div>

        <select
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          aria-label="Filter BOQ by brand"
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
        >
          <option value="all">All brands</option>
          {consolidated.brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter BOQ by category"
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
        >
          <option value="all">All categories</option>
          {consolidated.categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Summary + Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {towerFilter === 'all'
                ? 'All Towers (Consolidated)'
                : towersList.find((t) => String(t.tower?.id) === String(towerFilter))?.tower?.towerName}{' '}
              - {isInternal ? 'Internal BOQ' : 'Client BOQ'}
            </h3>
            <p className="text-[11px] text-slate-500">
              Consolidated from latest estimation version per tower
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer size={13} /> Preview &amp; Print
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={consolidated.filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              <Download size={13} /> Download CSV
            </button>
          </div>
        </div>

        {isInternal && (
          <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-slate-50/50 p-4 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-semibold uppercase text-slate-400">Materials</p>
              <p className="mt-1 text-base font-bold tabular-nums text-slate-900">
                {formatINR(consolidated.materialsTotal)}
              </p>
              <p className="text-[10px] text-slate-400">{consolidated.filteredRows.length} lines · before GST</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-semibold uppercase text-slate-400">GST</p>
              <p className="mt-1 text-base font-bold tabular-nums text-slate-900">
                {formatINR(consolidated.gstTotal)}
              </p>
              <p className="text-[10px] text-slate-400">Materials + additional charges</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-semibold uppercase text-slate-400">Labour &amp; Installation</p>
              <p className="mt-1 text-base font-bold tabular-nums text-slate-900">
                {formatINR(consolidated.labourTotal)}
              </p>
              <p className="text-[10px] text-slate-400">No GST on labour</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-semibold uppercase text-slate-400">Additional Charges</p>
              <p className="mt-1 text-base font-bold tabular-nums text-slate-900">
                {formatINR(consolidated.chargesTotal)}
              </p>
              <p className="text-[10px] text-slate-400">{consolidated.charges.length} charge(s)</p>
            </div>
            <div className="rounded-xl bg-brand-600 p-3 text-white">
              <p className="text-[10px] font-semibold uppercase text-blue-100">Grand Total</p>
              <p className="mt-1 text-base font-bold tabular-nums">
                {formatINR(consolidated.grandTotal)}
              </p>
              <p className="text-[10px] text-blue-100">Incl. GST, labour &amp; charges</p>
            </div>
          </div>
        )}

        {consolidated.filteredRows.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-slate-500">
            No BOQ items found. Create an estimation for at least one tower to populate the BOQ.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="w-10 px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Material</th>
                  <th className="px-3 py-2.5">Brand / Model</th>
                  <th className="px-3 py-2.5">Towers</th>
                  <th className="px-3 py-2.5 text-right">Quantity</th>
                  {isInternal && (
                    <>
                      <th className="px-3 py-2.5 text-right">Rate</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                      <th className="px-3 py-2.5 text-right">GST</th>
                      <th className="px-3 py-2.5 text-right">Labour &amp; Inst.</th>
                      <th className="px-4 py-2.5 text-right">Final</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {consolidated.filteredRows.map((row, idx) => {
                  const avgRate = row.quantity > 0 ? row.taxableAmount / row.quantity : 0;
                  return (
                    <tr key={row.key} className="hover:bg-slate-50">
                      <td className="px-3 py-3 text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-800">{row.name}</p>
                        {(row.itemCode || row.hsnCode) && (
                          <p className="text-[11px] text-slate-400">
                            {[row.itemCode, row.hsnCode && `HSN ${row.hsnCode}`].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {[row.brand, row.modelNumber].filter(Boolean).join(' / ') || '—'}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {row.towerBreakdown.map((tb) => (
                            <span
                              key={tb.towerName}
                              className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                            >
                              {tb.towerName}: {formatQty(tb.qty)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-800">
                        {formatQty(row.quantity)} {row.unit}
                      </td>
                      {isInternal && (
                        <>
                          <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                            {formatINR(avgRate)}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                            {formatINR(row.taxableAmount)}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                            {formatINR(row.gstAmount)}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                            {formatINR(row.labourAmount)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                            {formatINR(row.totalPrice)}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function BoqEstimationPage() {
  const dispatch = useDispatch();
  const { activeCompany } = useActiveCompany();

  const [prospects, setProspects] = useState([]);
  const [estimations, setEstimations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [searchTerm, setSearchTerm] = useState('');
  const [listMode, setListMode] = useState('projects'); // 'projects' | 'estimations'

  // Selected project workspace state
  const [selectedProspect, setSelectedProspect] = useState(null);
  const [loadingProspect, setLoadingProspect] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState('estimation'); // 'estimation' | 'boq'
  const [directEstimationId, setDirectEstimationId] = useState(null);

  const loadData = useCallback(async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    setError('');

    try {
      const [{ prospects: prospectList }, estimationList] = await Promise.all([
        ProspectService.getAllProspects({ companyId: activeCompany.id, limit: 'all' }),
        ProspectEstimationService.listAll({ latest: true, limit: 'all' }).catch(() => []),
      ]);

      const companyProspectIds = new Set(prospectList.map((p) => String(p.id)));
      const companyEstimations = (estimationList || []).filter((e) =>
        companyProspectIds.has(String(e.prospectId))
      );

      setProspects(prospectList);
      setEstimations(companyEstimations);
    } catch (err) {
      setProspects([]);
      setEstimations([]);
      setError(getApiErrorMessage(err, 'Unable to load BOQ & estimation projects.'));
    } finally {
      setLoading(false);
    }
  }, [activeCompany?.id]);

  useEffect(() => {
    setSelectedProspect(null);
    setDirectEstimationId(null);
    loadData();
  }, [loadData, reloadKey]);

  const estimationsByProspect = useMemo(() => {
    const map = new Map();
    estimations.forEach((est) => {
      const key = String(est.prospectId);
      const list = map.get(key) || [];
      list.push(est);
      map.set(key, list);
    });
    return map;
  }, [estimations]);

  const filteredProspects = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return prospects.filter((p) => {
      if (!q) return true;
      return (
        String(p.prospectId || '').toLowerCase().includes(q) ||
        String(p.prospectName || '').toLowerCase().includes(q) ||
        String(p.projectName || '').toLowerCase().includes(q) ||
        String(p.builderProjectName || '').toLowerCase().includes(q)
      );
    });
  }, [prospects, searchTerm]);

  const filteredEstimations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return estimations.filter((e) => {
      if (!q) return true;
      return (
        String(e.estimationCode || '').toLowerCase().includes(q) ||
        String(e.tower?.towerName || '').toLowerCase().includes(q) ||
        String(e.prospectProject?.projectName || '').toLowerCase().includes(q) ||
        String(e.prospect?.companyName || '').toLowerCase().includes(q) ||
        String(e.prospect?.prospectCode || '').toLowerCase().includes(q)
      );
    });
  }, [estimations, searchTerm]);

  // 10 per page, like the Prospects list. A new search starts again from page 1.
  const prospectPages = useClientPagination(filteredProspects, { resetKey: `${searchTerm}|${reloadKey}` });
  const estimationPages = useClientPagination(filteredEstimations, { resetKey: `${searchTerm}|${reloadKey}` });

  const handleSelectProject = async (prospect, initialTab = 'estimation') => {
    try {
      setLoadingProspect(true);
      const fullProspect = await ProspectService.getProspectById(prospect.id);
      setSelectedProspect(fullProspect);
      setWorkspaceTab(initialTab);
      setDirectEstimationId(null);
    } catch (err) {
      dispatch(showToast({ type: 'error', message: getApiErrorMessage(err, 'Failed to load prospect project.') }));
    } finally {
      setLoadingProspect(false);
    }
  };

  const activeWizardStep = directEstimationId
    ? 4
    : selectedProspect
      ? workspaceTab === 'boq'
        ? 3
        : 2
      : 1;

  // Direct Estimation Details view (from "All Estimations" table)
  if (directEstimationId) {
    return (
      <section className="w-full space-y-5 pb-8">
        <EstimationDetailsView
          estimationId={directEstimationId}
          onBack={() => {
            setDirectEstimationId(null);
            setReloadKey((k) => k + 1);
          }}
        />
      </section>
    );
  }

  return (
    <section className="w-full space-y-5 pb-8">
      {/* Header matching Figma Design */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-600">
            BOQ &amp; COST ESTIMATION
          </p>
          <h1 className="mt-1 text-xl font-semibold text-slate-900 md:text-2xl">
            {selectedProspect
              ? selectedProspect.projectName || selectedProspect.prospectName
              : 'Select a project to create BOQ'}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Every BOQ starts from a project, its tower estimations, and uploaded design drawings.
          </p>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
          {prospects.length} active project{prospects.length === 1 ? '' : 's'}
        </span>
      </header>

      {/* 4-Step Progress Strip matching Figma */}
      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm lg:grid-cols-4">
        {WIZARD_STEPS.map((s) => {
          const isCurrent = activeWizardStep === s.num;
          const isDone = activeWizardStep > s.num;
          return (
            <div key={s.num} className="flex items-center gap-3">
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                  isCurrent
                    ? 'bg-brand-600 text-white'
                    : isDone
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'border border-slate-200 bg-slate-50 text-slate-500'
                )}
              >
                {s.num}
              </span>
              <div className="min-w-0">
                <p className={cn('truncate text-xs font-semibold', isCurrent ? 'text-slate-900' : 'text-slate-700')}>
                  {s.title}
                </p>
                <p className="truncate text-[11px] text-slate-400">{s.subtitle}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Prospect Workspace (Internal Estimation + BOQ tabs from Prospects) */}
      {loadingProspect ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-xs text-slate-500">
          <Loader2 size={16} className="animate-spin" /> Loading project estimation &amp; BOQ...
        </div>
      ) : selectedProspect ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedProspect(null);
                  setReloadKey((k) => k + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft size={14} /> Back to projects
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-brand-700">
                    {selectedProspect.prospectId}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {selectedProspect.prospectName}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                      getStatusStyle(selectedProspect.currentStage)
                    )}
                  >
                    {String(selectedProspect.currentStage || '').replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {selectedProspect.projectName || '—'}
                  {selectedProspect.projectLocation ? ` · ${selectedProspect.projectLocation}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('estimation')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition',
                    workspaceTab === 'estimation'
                      ? 'bg-white text-brand-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  <Calculator size={13} /> Internal Estimation
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('boq')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition',
                    workspaceTab === 'boq'
                      ? 'bg-white text-brand-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  <ClipboardList size={13} /> BOQ
                </button>
              </div>

              <Link
                to={ROUTES.PROSPECTSDETAILS.replace(':id', encodeURIComponent(selectedProspect.id))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Open Prospect <ExternalLink size={12} />
              </Link>
            </div>
          </div>

          {workspaceTab === 'estimation' ? (
            <InternalEstimationTab prospect={selectedProspect} />
          ) : (
            <ConsolidatedBoqPanel prospect={selectedProspect} />
          )}
        </div>
      ) : (
        /* Project List & All Estimations Register (Figma Image 5 + Image 2 entries) */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Active project list</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Select a project to inspect or prepare its internal estimation and consolidated BOQ.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setListMode('projects')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition',
                    listMode === 'projects'
                      ? 'bg-white text-brand-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  <Building2 size={13} /> Projects ({filteredProspects.length})
                </button>
                <button
                  type="button"
                  onClick={() => setListMode('estimations')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition',
                    listMode === 'estimations'
                      ? 'bg-white text-brand-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  <Layers size={13} /> All Estimations ({filteredEstimations.length})
                </button>
              </div>

              <div className="relative w-full sm:w-64">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search project, prospect or estimation..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs outline-none focus:border-brand-500 focus:bg-white"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="m-4 flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-14 text-xs text-slate-500">
              <Loader2 size={16} className="animate-spin" /> Loading projects &amp; estimations...
            </div>
          ) : listMode === 'projects' ? (
            filteredProspects.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <FileText size={30} className="mx-auto text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-800">No projects found</p>
                <p className="mt-1 text-xs text-slate-500">
                  Create a prospect project to start tower estimations and BOQs.
                </p>
              </div>
            ) : (
              <>
              <div className="divide-y divide-slate-100">
                {prospectPages.pageItems.map((p, pageIdx) => {
                  const idx = prospectPages.pageOffset + pageIdx;
                  const pEsts = estimationsByProspect.get(String(p.id)) || [];
                  const totalEstValue = pEsts.reduce((s, e) => s + (Number(e.grandTotal) || 0), 0);
                  const docsCount = Number(p.documentsCount || 0);
                  return (
                    <div
                      key={p.id}
                      className="flex flex-col gap-4 px-4 py-4 transition hover:bg-slate-50/70 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 font-mono text-xs font-bold text-brand-700">
                          {String(idx + 1).padStart(3, '0')}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {p.projectName || p.builderProjectName || p.prospectName}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {p.prospectId} · {p.prospectName}
                            {p.projectLocation ? ` · ${p.projectLocation}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-4 sm:gap-6 lg:w-[430px]">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            Project Stage
                          </p>
                          <span
                            className={cn(
                              'mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                              getStatusStyle(p.currentStage)
                            )}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            {String(p.currentStage || '').replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            Drawings / Est.
                          </p>
                          <p className="mt-1 text-xs font-semibold tabular-nums text-slate-800">
                            {docsCount} drw · {pEsts.length} est
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            Est. Value
                          </p>
                          <p className="mt-1 text-xs font-semibold tabular-nums text-slate-900">
                            {formatINR(totalEstValue)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectProject(p, 'estimation')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-blue-100"
                        >
                          Select project <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <PaginationFooter {...prospectPages} label="projects" className="border-t border-slate-200 px-4 py-3" />
              </>
            )
          ) : filteredEstimations.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <Calculator size={30} className="mx-auto text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">No estimations created yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Select a project in the Projects tab to create its tower estimations and BOQ.
              </p>
            </div>
          ) : (
            <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Estimation</th>
                    <th className="px-3 py-2.5">Prospect / Project</th>
                    <th className="px-3 py-2.5">Tower</th>
                    <th className="px-3 py-2.5">Version</th>
                    <th className="px-3 py-2.5">Estimated Value</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Created</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {estimationPages.pageItems.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-brand-600">{row.estimationCode}</td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-800">
                          {row.prospectProject?.projectName || row.prospect?.companyName || '—'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {row.prospect?.prospectCode} · {row.prospect?.companyName}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{row.tower?.towerName || '—'}</td>
                      <td className="px-3 py-3 font-mono text-slate-700">v{row.version}</td>
                      <td className="px-3 py-3 font-semibold tabular-nums text-slate-900">
                        {formatINR(Number(row.grandTotal) || 0)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusPill status={ESTIMATION_STATUS_LABELS[row.status] || row.status} />
                      </td>
                      <td className="px-3 py-3 text-slate-600">{formatDateIN(row.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDirectEstimationId(row.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-brand-600 hover:bg-brand-50"
                        >
                          <Eye size={13} /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationFooter {...estimationPages} label="estimations" className="border-t border-slate-200 px-4 py-3" />
            </>
          )}
        </div>
      )}
    </section>
  );
}
