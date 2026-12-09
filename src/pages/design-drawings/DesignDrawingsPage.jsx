import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  Loader2,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';

import useActiveCompany from '@/hooks/useActiveCompany';
import { useClientPagination } from '@/hooks/useClientPagination';
import PaginationFooter from '@/components/common/PaginationFooter';
import ProspectService from '@/services/prospectService';
import { showToast } from '@/store/slices/uiSlice';
import ConfirmationModal from '@/components/common/ConfirmationModal';
import UploadProspectDocumentsModal from '@/models/prospect/UploadProspectDocumentsModal';
import { getStatusStyle } from '@/components/feature/prospects/ProspectList';
import { ROUTES } from '@/constants/routePaths';
import { cn, formatDateIN, getApiErrorMessage } from '@/utils/helpers';

const getDocumentContent = (document) =>
  document.document ?? document.fileData ?? document.documentData ?? document.content;

async function openDocumentContent(documentData, newWindow) {
  const content =
    getDocumentContent(documentData) ??
    documentData.url ??
    documentData.documentUrl ??
    documentData.fileUrl;

  if (content instanceof Blob) {
    newWindow.location.href = URL.createObjectURL(content);
    return;
  }

  if (typeof content !== 'string' || !content) {
    throw new Error('Document content is not available.');
  }

  if (/^(https?:|blob:)/i.test(content)) {
    newWindow.location.href = content;
    return;
  }

  const dataUrl = content.startsWith('data:')
    ? content
    : `data:${documentData.documentContentType || 'application/octet-stream'};base64,${content}`;
  const response = await fetch(dataUrl);
  if (!response.ok) {
    throw new Error('Unable to read the document content.');
  }

  const blob = await response.blob();
  newWindow.location.href = URL.createObjectURL(blob);
}

const formatTypeLabel = (doc) => {
  const mime = String(doc.documentContentType || '').toLowerCase();
  let format = doc.documentContentType || 'File';
  if (mime.includes('pdf')) format = 'PDF';
  else if (mime.includes('png')) format = 'PNG';
  else if (mime.includes('jpeg') || mime.includes('jpg')) format = 'JPG';
  else if (mime.includes('dwg') || String(doc.fileName || '').toLowerCase().endsWith('.dwg')) format = 'AutoCAD';
  else if (mime.includes('dxf') || String(doc.fileName || '').toLowerCase().endsWith('.dxf')) format = 'DXF';
  return `${doc.category || 'Drawing'} · ${format}`;
};

export default function DesignDrawingsPage() {
  const dispatch = useDispatch();
  const { activeCompany } = useActiveCompany();

  const [prospects, setProspects] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [searchTerm, setSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [prospectFilter, setProspectFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [viewingId, setViewingId] = useState(null);
  const [docToDelete, setDocToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [uploadPickerOpen, setUploadPickerOpen] = useState(false);
  const [uploadProspectId, setUploadProspectId] = useState('');
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const loadRegister = useCallback(async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    setError('');

    try {
      const { prospects: list } = await ProspectService.getAllProspects({
        companyId: activeCompany.id,
        limit: 'all',
      });
      setProspects(list);

      const prospectsWithDocs = list.filter((p) => Number(p.documentsCount ?? 1) > 0);
      const docResults = await Promise.all(
        prospectsWithDocs.map((p) =>
          ProspectService.getAllProspectDocuments({ prospectId: p.id, limit: 'all' })
            .then((res) =>
              (res.documents || []).map((doc) => ({
                ...doc,
                prospectId: p.id,
                prospectCode: p.prospectId || `PROS-${p.id}`,
                prospectName: p.prospectName || 'Unnamed Prospect',
                projectName: p.projectName || p.builderProjectName || '',
                prospectStatus: p.currentStage || 'PROSPECT_CREATED',
                isConverted:
                  String(p.currentStage || '').toUpperCase() === 'CONVERTED' || Boolean(p.convertedClientId),
              }))
            )
            .catch(() => [])
        )
      );

      const merged = docResults
        .flat()
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setRecords(merged);
    } catch (err) {
      setRecords([]);
      setError(getApiErrorMessage(err, 'Unable to load drawing & document register.'));
    } finally {
      setLoading(false);
    }
  }, [activeCompany?.id]);

  useEffect(() => {
    loadRegister();
  }, [loadRegister, reloadKey]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter((doc) => {
      if (prospectFilter !== 'all' && String(doc.prospectId) !== String(prospectFilter)) return false;
      if (categoryFilter !== 'all' && String(doc.category || 'Document') !== categoryFilter) return false;
      if (!q) return true;
      return (
        String(doc.fileName || '').toLowerCase().includes(q) ||
        String(doc.prospectCode || '').toLowerCase().includes(q) ||
        String(doc.prospectName || '').toLowerCase().includes(q) ||
        String(doc.projectName || '').toLowerCase().includes(q) ||
        String(doc.tower?.towerName || '').toLowerCase().includes(q) ||
        String(doc.uploader?.name || '').toLowerCase().includes(q)
      );
    });
  }, [records, searchTerm, prospectFilter, categoryFilter]);

  // 10 per page, like the Prospects list. New search / filter starts again from page 1.
  // KPIs and the CSV export still use every record.
  const docPages = useClientPagination(filteredRecords, {
    resetKey: `${searchTerm}|${prospectFilter}|${categoryFilter}`,
  });

  const kpis = useMemo(() => {
    const total = records.length;
    const uniqueProjects = new Set(records.map((r) => r.prospectId)).size;
    const latestRevisions = new Set(records.map((r) => `${r.prospectId}:${r.fileName}`)).size;
    const approvedCount = records.filter((r) =>
      ['BOQ_APPROVED', 'CONVERTED', 'ESTIMATION_COMPLETED'].includes(String(r.prospectStatus || '').toUpperCase())
    ).length;
    const pendingCount = Math.max(0, total - approvedCount);
    return { total, uniqueProjects, latestRevisions, approvedCount, pendingCount };
  }, [records]);

  const editableProspects = useMemo(
    () =>
      prospects.filter(
        (p) => String(p.currentStage || '').toUpperCase() !== 'CONVERTED' && !p.convertedClientId
      ),
    [prospects]
  );

  const handleView = async (doc) => {
    const newWindow = window.open('', '_blank');
    if (!newWindow) {
      dispatch(showToast({ type: 'error', message: 'Please allow pop-ups to view the document.' }));
      return;
    }
    try {
      setViewingId(doc.id);
      const docData = await ProspectService.getProspectDocumentById(doc.id);
      await openDocumentContent(docData, newWindow);
    } catch (err) {
      newWindow.close();
      dispatch(showToast({ type: 'error', message: getApiErrorMessage(err, 'Unable to open document.') }));
    } finally {
      setViewingId(null);
    }
  };

  const handleDelete = async () => {
    if (!docToDelete) return;
    try {
      setIsDeleting(true);
      const res = await ProspectService.deleteProspectDocument(docToDelete.id);
      dispatch(showToast({ type: 'success', message: res?.message || 'Document deleted successfully.' }));
      setDocToDelete(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      dispatch(showToast({ type: 'error', message: getApiErrorMessage(err, 'Unable to delete document.') }));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Document', 'Prospect Code', 'Project / Prospect', 'Tower', 'Revision', 'Category', 'Format', 'Uploaded By', 'Uploaded Date', 'Stage'];
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredRecords.map((r) =>
      [
        r.fileName,
        r.prospectCode,
        r.projectName || r.prospectName,
        r.tower?.towerName || 'Project-level',
        `R${String(r.version || 1).padStart(2, '0')}`,
        r.category || 'Drawing',
        r.documentContentType || '',
        r.uploader?.name || '',
        formatDateIN(r.createdAt),
        String(r.prospectStatus || '').replace(/_/g, ' '),
      ]
        .map(escape)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'drawing-document-register.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="w-full space-y-5 pb-8">
      {/* Header matching Figma Design */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-600">
            R&amp;D / DESIGN
          </p>
          <h1 className="mt-1 text-xl font-semibold text-slate-900 md:text-2xl">
            Drawing &amp; document register
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Revision-controlled technical records linked to prospect &amp; project IDs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setUploadProspectId(editableProspects[0]?.id ? String(editableProspects[0].id) : '');
            setUploadPickerOpen(true);
          }}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700"
        >
          <Plus size={15} />
          Upload drawing
        </button>
      </header>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-medium text-slate-500">Drawings received</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {String(kpis.total).padStart(2, '0')}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Across {kpis.uniqueProjects} prospect{kpis.uniqueProjects === 1 ? '' : 's'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-medium text-slate-500">Unique files</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {String(kpis.latestRevisions).padStart(2, '0')}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Version-tracked documents</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-medium text-slate-500">In review / estimation</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {String(kpis.pendingCount).padStart(2, '0')}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Active pre-approval</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-medium text-slate-500">Approved / completed</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {String(kpis.approvedCount).padStart(2, '0')}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Estimation ready / converted</p>
        </div>
      </div>

      {/* Register Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search drawing & document register..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 outline-none focus:border-brand-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition',
                showFilters || prospectFilter !== 'all' || categoryFilter !== 'all'
                  ? 'border-brand-200 bg-brand-50 text-brand-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              <Filter size={14} /> Filter
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download size={14} /> Export
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <select
              value={prospectFilter}
              onChange={(e) => setProspectFilter(e.target.value)}
              aria-label="Filter by prospect"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              <option value="all">All Prospects / Projects</option>
              {prospects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.prospectId} — {p.projectName || p.prospectName}
                </option>
              ))}
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              <option value="all">All Categories</option>
              <option value="Drawing">Drawing</option>
              <option value="Document">Document</option>
              <option value="Site Photo">Site Photo</option>
              <option value="Other">Other</option>
            </select>
            {(prospectFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setProspectFilter('all');
                  setCategoryFilter('all');
                }}
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        )}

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
            <Loader2 size={16} className="animate-spin" /> Loading drawings &amp; documents...
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <FileText size={32} className="mx-auto text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800">No drawings or documents found</p>
            <p className="mt-1 text-xs text-slate-500">
              Drawings and documents uploaded in Prospects appear here automatically.
            </p>
          </div>
        ) : (
          <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-3 py-3">Project / Prospect</th>
                  <th className="px-3 py-3">Revision</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3">Uploaded By</th>
                  <th className="px-3 py-3">Stage</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docPages.pageItems.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{doc.fileName || `Document #${doc.id}`}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Uploaded {formatDateIN(doc.createdAt)}
                      </p>
                    </td>
                    <td className="px-3 py-3.5">
                      <Link
                        to={ROUTES.PROSPECTSDETAILS.replace(':id', encodeURIComponent(doc.prospectId))}
                        className="font-mono text-xs font-semibold text-brand-600 hover:underline"
                      >
                        {doc.prospectCode}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {doc.projectName || doc.prospectName}
                        {doc.tower?.towerName && (
                          <span className="ml-1.5 inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                            {doc.tower.towerName}
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="px-3 py-3.5 font-mono font-semibold text-slate-700">
                      R{String(doc.version || 1).padStart(2, '0')}
                    </td>
                    <td className="px-3 py-3.5 text-slate-600">{formatTypeLabel(doc)}</td>
                    <td className="px-3 py-3.5 text-slate-700">{doc.uploader?.name || '—'}</td>
                    <td className="px-3 py-3.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold',
                          getStatusStyle(doc.prospectStatus)
                        )}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {String(doc.prospectStatus || '').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleView(doc)}
                          disabled={viewingId === doc.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                        >
                          <Eye size={13} />
                          {viewingId === doc.id ? 'Loading...' : 'View'}
                          <ExternalLink size={11} />
                        </button>
                        {!doc.isConverted && (
                          <button
                            type="button"
                            onClick={() => setDocToDelete(doc)}
                            disabled={isDeleting}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationFooter {...docPages} label="documents" className="border-t border-slate-200 px-4 py-3" />
          </>
        )}
      </div>

      {/* Prospect picker before UploadProspectDocumentsModal */}
      {uploadPickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setUploadPickerOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <UploadCloud size={18} className="text-brand-600" />
                <h2 className="text-sm font-semibold text-slate-900">Select Prospect to Upload Drawing</h2>
              </div>
              <button
                type="button"
                onClick={() => setUploadPickerOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {editableProspects.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No active (non-converted) prospects available in this company.
                </p>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Prospect / Project
                  </label>
                  <select
                    value={uploadProspectId}
                    onChange={(e) => setUploadProspectId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 outline-none focus:border-brand-500"
                  >
                    <option value="">Choose prospect...</option>
                    {editableProspects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.prospectId} — {p.projectName || p.prospectName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUploadPickerOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!uploadProspectId}
                onClick={() => {
                  setUploadPickerOpen(false);
                  setUploadModalOpen(true);
                }}
                className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      <UploadProspectDocumentsModal
        open={uploadModalOpen}
        prospectId={uploadProspectId}
        onClose={() => setUploadModalOpen(false)}
        onUploaded={() => setReloadKey((k) => k + 1)}
      />

      <ConfirmationModal
        open={Boolean(docToDelete)}
        onClose={() => !isDeleting && setDocToDelete(null)}
        onConfirm={handleDelete}
        title="Delete Document"
        message={`Are you sure you want to delete "${docToDelete?.fileName || 'this document'}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        isLoading={isDeleting}
        variant="danger"
      />
    </section>
  );
}
